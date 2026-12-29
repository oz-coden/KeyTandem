// Install the real tarball outside the workspace so symlinks cannot mask missing dependencies.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { buildSync } from 'esbuild'

const npm = process.env.npm_execpath
assert.ok(npm, 'Run with npm run test:package')
const temp = mkdtempSync(join(tmpdir(), 'keytandem consumer-'))
function run(cwd, ...args) {
  return execFileSync(process.execPath, args, { cwd, encoding: 'utf8' }).trim()
}
try {
  const [archive] = JSON.parse(
    run('.', npm, 'pack', '--json', '--ignore-scripts', '--pack-destination', temp),
  )
  assert.equal(archive.name, 'keytandem')
  for (const { path } of archive.files) {
    assert.match(
      path,
      /^(?:package\.json|README\.md|LICENSE(?:\.md)?|dist\/.+\.(?:js|d\.ts)|examples\/.+\.yml)$/,
    )
  }
  writeFileSync(join(temp, 'package.json'), '{"private":true,"type":"module"}')
  run(
    temp,
    npm,
    'install',
    '--prefer-offline',
    '--ignore-scripts',
    '--no-fund',
    '--no-audit',
    '--omit=dev',
    './' + archive.filename,
  )
  const lib = join(temp, 'node_modules', 'keytandem')
  const pkg = JSON.parse(readFileSync(join(lib, 'package.json'), 'utf8'))
  assert.equal(pkg.version, archive.version)
  assert.ok(!Object.keys(pkg.dependencies).some((name) => name.startsWith('@keytandem/')))
  assert.match(readFileSync(join(lib, pkg.bin.keytandem), 'utf8'), /^#!\/usr\/bin\/env node\n/)
  const example = `import { parse, align, check } from 'keytandem'
const rows = align(parse('{"key":"Hi"}', 'json'), parse('key=こんにちは', 'lang'))
if (check(rows).length || rows[0]?.right !== 'こんにちは') throw Error('unexpected result')
`
  writeFileSync(join(temp, 'app.js'), example)
  writeFileSync(join(temp, 'app.ts'), example)
  run(temp, 'app.js')
  run(
    temp,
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
    absWorkingDir: temp,
    entryPoints: ['app.js'],
    platform: 'browser',
    bundle: true,
    write: false,
  })
  writeFileSync(join(temp, 'en.json'), '{"key":"Hi"}')
  writeFileSync(join(temp, 'ja.lang'), 'key=こんにちは')
  const output = run(
    temp,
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
  console.log(
    'Verified ' + archive.filename + ' in a clean consumer: ESM, TypeScript, browser and CLI',
  )
} finally {
  rmSync(temp, { recursive: true, force: true })
}
