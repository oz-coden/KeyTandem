import assert from 'node:assert/strict'
import { execFileSync, fork, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import {
  configure,
  registrationStatus,
  packages,
  registry,
  repository,
  reservation,
  workflow,
} from './npm-registration.mjs'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))

export async function listPublishers(cli, cwd, name, endpoint) {
  const child = fork(cli, ['trust', 'list', name, '--json', '--registry=' + endpoint], {
    cwd,
    stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    execArgv: ['--import', new URL('./npm-publisher-output.mjs', import.meta.url).href],
  })
  const results = []
  child.on('message', (message) => results.push(message))
  const [status] = await once(child, 'close')
  assert(
    status === 0 && results.length === 1 && Array.isArray(results[0]),
    'Could not verify Trusted Publishing for ' + name + '. Complete npm authentication and rerun.',
  )
  return results[0]
}

function operator(cwd, first) {
  const cli = process.env.npm_execpath
  assert(cli && isAbsolute(cli) && /[\\/]npm-cli\.js$/.test(cli), 'Use npm run bootstrap:npm')
  assert(
    process.stdin.isTTY && process.stdout.isTTY,
    'Run from an interactive terminal for npm 2FA',
  )
  const npm = (args, interactive = false) => {
    const result = spawnSync(process.execPath, [cli, ...args, '--registry=' + registry], {
      cwd,
      encoding: 'utf8',
      stdio: interactive ? 'inherit' : ['inherit', 'pipe', 'inherit'],
    })
    if (result.error) throw result.error
    if (result.status !== 0)
      throw Error('npm ' + args.slice(0, 2).join(' ') + ' failed. Check the npm account and rerun.')
    return result.stdout?.trim()
  }
  assert.equal(
    npm(['--version']),
    '11.21.3',
    'Run npx --yes npm@11.21.3 run bootstrap:npm -- --apply',
  )
  const scope = npm(['config', 'get', '@keytandem:registry'])
  assert(scope === 'undefined' || scope === registry, 'Check the custom @keytandem registry')
  const grant = (name) => [
    'trust',
    'github',
    name,
    '--repo=' + repository,
    '--file=' + workflow,
    '--allow-publish',
    '--yes',
  ]
  const preview = JSON.parse(npm([...grant(first), '--dry-run', '--json']))
  assert(
    preview.package === first &&
      preview.file === workflow &&
      preview.repository === repository &&
      !preview.environment,
  )
  assert.deepEqual(preview.permissions, ['createPackage'])
  let account
  try {
    account = npm(['whoami'])
  } catch {
    npm(['login'], true)
    account = npm(['whoami'])
  }
  assert(account, 'Expected an authenticated npm account')
  console.log('npm account:', account)
  return {
    stages: (name) => JSON.parse(npm(['stage', 'list', name, '--json'])),
    publishers: (name) => listPublishers(cli, cwd, name, registry),
    async reserve(name) {
      const dir = join(cwd, name.split('/')[1])
      console.log('Staging', name, reservation, 'for initial setup. Do NOT approve this stage.')
      prepareStage(name, dir)
      npm(['stage', 'publish', dir, '--access=public', '--tag=bootstrap', '--ignore-scripts'], true)
      await wait(2000)
    },
    async trust(name) {
      console.log('Granting', repository, workflow, 'direct publish permission for', name)
      npm(grant(name), true)
      await wait(2000)
    },
  }
}

export function prepareStage(name, dir) {
  const pack = packages.find((item) => item.name === name)
  assert(pack)
  const root = new URL('../packages/' + name.split('/')[1] + '/', import.meta.url)
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  assert.equal(manifest.name, name)
  assert.equal(manifest.version, pack.version, 'Only for initial setup of 0.1.0')
  assert.equal(manifest.license, 'MIT')
  assert.equal(manifest.publishConfig.registry, registry)
  assert.equal(manifest.publishConfig.access, 'public')
  manifest.version = reservation
  delete manifest.scripts
  if (name === '@keytandem/cli') manifest.dependencies['@keytandem/core'] = reservation
  mkdirSync(dir)
  for (const file of ['dist', 'README.md', 'LICENSE'])
    cpSync(new URL(file, root), join(dir, file), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
}

async function main(args) {
  assert(
    !args.length || (args.length === 1 && args[0] === '--apply'),
    'Use npm run bootstrap:npm [-- --apply]',
  )
  const entries = []
  for (const pack of packages) {
    const manifest = read('../packages/' + pack.name.split('/')[1] + '/package.json')
    assert.equal(manifest.version, pack.version, 'Only for initial setup of 0.1.0')
    const response = await fetch(registry + pack.name.replace('/', '%2f'), {
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    assert(
      response.ok || response.status === 404,
      'Registry check failed for ' + pack.name + ' HTTP ' + response.status,
    )
    const status = registrationStatus(pack, response.ok ? await response.json() : null)
    entries.push({ ...pack, status })
    console.log(pack.name, status)
  }
  console.log(repository, workflow)
  if (!args.length) return console.log('Preview only. No login or publisher changes.')
  const cwd = mkdtempSync(join(tmpdir(), 'keytandem-npm-'))
  try {
    execFileSync(process.execPath, [join(import.meta.dirname, 'distribute.mjs')], {
      stdio: 'inherit',
    })
    await configure(entries, operator(cwd, entries[0].name))
    console.log('Publishers verified. Do NOT approve the bootstrap stages.')
    console.log(
      'Publish GitHub Release v0.1.0 within 2 days. After verification reject only the bootstrap stages.',
    )
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv.slice(2))
