// Test real tarballs outside the workspace so symlinks cannot mask missing dependencies.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { buildSync } from 'esbuild'

const npm = process.env.npm_execpath
assert.ok(npm, 'Run with npm run test:package')
const temp = mkdtempSync(join(tmpdir(), 'keytandem consumer-'))
function run(cwd, ...args) {
  return execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }).trim()
}
function install(archive, overrides = {}) {
  const dir = join(temp, archive.name.split('/')[1])
  mkdirSync(dir)
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      private: true,
      type: 'module',
      dependencies: { [archive.name]: 'file:../' + archive.filename },
      overrides,
    }),
  )
  run(
    dir,
    npm,
    'install',
    '--prefer-offline',
    '--ignore-scripts',
    '--no-fund',
    '--no-audit',
    '--omit=dev',
  )
  const lib = join(dir, 'node_modules', archive.name)
  const pkg = JSON.parse(readFileSync(join(lib, 'package.json'), 'utf8'))
  assert.equal(pkg.name, archive.name)
  assert.equal(pkg.version, archive.version)
  assert.ok(!pkg.private)
  assert.equal(pkg.license, 'MIT')
  assert.equal(readFileSync(join(lib, 'LICENSE'), 'utf8'), readFileSync('LICENSE', 'utf8'))
  assert.equal(pkg.publishConfig.registry, 'https://registry.npmjs.org/')
  assert.equal(pkg.publishConfig.access, 'public')
  assert.ok(existsSync(join(lib, 'README.md')))
  return { dir, lib, pkg }
}
try {
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).private, true)
  const packs = JSON.parse(
    run('.', npm, 'pack', '--workspaces', '--json', '--ignore-scripts', '--pack-destination', temp),
  )
  assert.deepEqual(packs.map((p) => p.name).sort(), ['@keytandem/cli', '@keytandem/core'])
  const core = packs.find((p) => p.name === '@keytandem/core')
  const cli = packs.find((p) => p.name === '@keytandem/cli')
  for (const pack of packs) {
    for (const { path } of pack.files) {
      if (/^(?:package\.json|README\.md|LICENSE(?:\.md)?)$/.test(path)) continue
      assert.match(
        path,
        pack === core ? /^dist\/.+\.(?:js|d\.ts)$/ : /^dist\/(?:[^/]+\.js|examples\/.+\.yml)$/,
      )
    }
  }
  const { dir, pkg } = install(core)
  assert.ok(!pkg.bin && !pkg.dependencies[cli.name])
  assert.ok(!existsSync(join(dir, 'node_modules', cli.name)))
  const example = `import { parse, align, check } from '@keytandem/core'
const rows = align(parse('{"key":"Hi"}', 'json'), parse('key=こんにちは', 'lang'))
if (check(rows).length || rows[0]?.right !== 'こんにちは') throw Error('unexpected result')
`
  writeFileSync(join(dir, 'app.js'), example)
  writeFileSync(join(dir, 'app.ts'), example)
  run(dir, 'app.js')
  run(
    dir,
    resolve('node_modules/typescript/bin/tsc'),
    '--strict',
    '--noEmit',
    '--module',
    'NodeNext',
    '--target',
    'ES2022',
    'app.ts',
  )
  buildSync({
    absWorkingDir: dir,
    entryPoints: ['app.js'],
    platform: 'browser',
    bundle: true,
    write: false,
  })
  console.log('Verified', core.filename, 'in isolation: ESM, TypeScript and browser')

  // Substitute the unpublished Core archive for the registry copy, without adding a direct dependency.
  const app = install(cli, { [core.name]: 'file:../' + core.filename })
  assert.deepEqual(app.pkg.dependencies, { [core.name]: core.version })
  const bin = join(app.lib, app.pkg.bin.keytandem)
  assert.match(readFileSync(bin, 'utf8'), /^#!\/usr\/bin\/env node\n/)
  writeFileSync(join(app.dir, 'en.json'), '{"key":"Hi"}')
  writeFileSync(join(app.dir, 'ja.lang'), 'key=こんにちは')
  const output = run(
    app.dir,
    npm,
    'exec',
    '--offline',
    '--',
    'keytandem',
    'check',
    'en.json',
    'ja.lang',
    '--format',
    'json',
  )
  assert.deepEqual(JSON.parse(output).diagnostics, [])
  const sample = join(app.lib, 'dist', 'examples')
  const failed = spawnSync(
    process.execPath,
    [bin, 'check', join(sample, 'en_us.yml'), join(sample, 'ja_jp.yml'), '--format', 'json'],
    { cwd: app.dir, encoding: 'utf8' },
  )
  assert.equal(failed.status, 1, failed.stderr)
  assert.deepEqual(
    JSON.parse(failed.stdout)
      .diagnostics.map((d) => d.rule)
      .sort(),
    ['extra', 'missing', 'placeholders'],
  )
  console.log('Verified', cli.filename, 'with transitive Core, local bin and bundled examples')
  if (process.argv[2] === '--save') {
    mkdirSync('candidate', { recursive: true })
    for (const { filename } of packs)
      copyFileSync(join(temp, filename), join('candidate', filename))
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
