import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { isPlaceholder, registry, repository } from './npm-registration.mjs'

export function plan(tag) {
  const result = ['core', 'cli'].map((key) => {
    const pkg = JSON.parse(readFileSync('packages/' + key + '/package.json', 'utf8'))
    assert.equal(pkg.name, '@keytandem/' + key)
    assert.equal(pkg.publishConfig.registry, registry)
    assert.equal(pkg.publishConfig.access, 'public')
    assert.equal(pkg.repository.url, 'git+https://github.com/' + repository + '.git')
    assert.equal(pkg.license, 'MIT')
    assert(!pkg.private)
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/)
    const file = './candidate/keytandem-' + key + '-' + pkg.version + '.tgz'
    const integrity = 'sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64')
    return { ...pkg, file, integrity }
  })
  const [core, cli] = result
  assert.equal(tag, 'v' + cli.version)
  assert.equal(cli.dependencies[core.name], core.version)
  return result
}

export function status(pack, data) {
  assert.equal(data?.name, pack.name, 'Incorrect package or missing initial setup for ' + pack.name)
  if (pack.version === '0.1.0' && isPlaceholder(pack.name, data)) return 'publish'
  const existing = data.versions?.[pack.version]
  const latest = data['dist-tags']?.latest
  if (existing) {
    assert.equal(
      existing.dist.integrity,
      pack.integrity,
      'Published archive differs for ' + pack.name,
    )
    assert.equal(latest, pack.version, 'Unexpected latest for ' + pack.name)
    return 'verified'
  }
  assert.match(latest, /^\d+\.\d+\.\d+$/)
  const previous = latest.split('.').map(Number)
  const diff = pack.version
    .split('.')
    .map((v, i) => Number(v) - previous[i])
    .find((x) => x !== 0)
  assert(diff > 0, 'Refusing to move latest backwards')
  return 'publish'
}

async function metadata(name) {
  const response = await fetch(registry + name.replace('/', '%2f'), {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  assert(response.ok, 'Check npm bootstrap for ' + name + ' HTTP ' + response.status)
  return response.json()
}

export async function release(packs, read, publish, delay = wait) {
  // Validate both packages before making the first write. A rerun skips verified archives.
  for (const pack of packs) status(pack, await read(pack.name))
  for (const pack of packs) {
    if (status(pack, await read(pack.name)) === 'publish') {
      await publish(pack)
      for (let i = 0; i < 18; i++) {
        await delay(5000)
        const data = await read(pack.name)
        if (data.versions?.[pack.version] && data['dist-tags']?.latest === pack.version) break
      }
    }
    assert.equal(status(pack, await read(pack.name)), 'verified')
    console.log('Verified', pack.name, pack.version, pack.integrity)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, tag] = process.argv.slice(2)
  const packs = plan(tag)
  if (mode === 'check') {
    for (const pack of packs) console.log(pack.name, pack.version, pack.integrity)
  } else {
    assert.equal(mode, 'publish')
    assert.equal(process.env.GITHUB_REPOSITORY, repository)
    assert.equal(process.env.GITHUB_EVENT_NAME, 'release')
    assert.equal(process.env.GITHUB_REF, 'refs/tags/' + tag)
    assert(process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
    await release(packs, metadata, (pack) =>
      execFileSync(
        'npm',
        [
          'publish',
          pack.file,
          '--registry=' + registry,
          '--access=public',
          '--ignore-scripts',
          '--provenance',
        ],
        { stdio: 'inherit' },
      ),
    )
  }
}
