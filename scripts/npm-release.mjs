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
  // A cache can expose the new tag before the matching version record.
  if (!existing && latest === pack.version) return 'pending'
  if (existing) {
    assert.equal(
      existing.dist.integrity,
      pack.integrity,
      'Published archive differs for ' + pack.name,
    )
    if (latest === pack.version) return 'verified'
    if (latest === undefined || (latest === '0.0.0-stage' && pack.version === '0.1.0'))
      return 'pending'
  }
  assert.match(latest, /^\d+\.\d+\.\d+$/)
  const previous = latest.split('.').map(Number)
  const diff = pack.version
    .split('.')
    .map((v, i) => Number(v) - previous[i])
    .find((x) => x !== 0)
  assert(diff > 0, 'Refusing to move latest backwards')
  return existing ? 'pending' : 'publish'
}

// Registry metadata, latest and the downloadable tarball can propagate separately.
const timeoutMs = 10 * 60_000
const intervalMs = 20_000
const requestOptions = () => ({
  cache: 'no-store',
  redirect: 'error',
  signal: AbortSignal.timeout(20_000),
})

function transient(response) {
  return [404, 408, 429].includes(response.status) || response.status >= 500
}

async function metadata(name) {
  const response = await fetch(registry + name.replace('/', '%2f'), requestOptions())
  if (transient(response)) return null
  assert(response.ok, 'Cannot read ' + name + ' HTTP ' + response.status)
  return response.json()
}

export async function downloadable(pack, dist, request = fetch) {
  const url = new URL(dist.tarball)
  assert.equal(url.origin, new URL(registry).origin, 'Unexpected npm tarball origin')
  const response = await request(url, requestOptions())
  if (transient(response)) return false
  assert(response.ok, 'Cannot download ' + pack.name + ' HTTP ' + response.status)
  const hash = createHash('sha512')
  for await (const chunk of response.body) hash.update(chunk)
  assert.equal(
    'sha512-' + hash.digest('base64'),
    pack.integrity,
    'Tarball differs for ' + pack.name,
  )
  return true
}

async function confirm(pack, read, { delay = wait, now = Date.now, checkArchive = downloadable }) {
  const deadline = now() + timeoutMs
  let pending = 'metadata'
  for (;;) {
    try {
      const data = await read(pack.name)
      if (data) {
        const state = status(pack, data)
        if (state === 'verified') {
          if (await checkArchive(pack, data.versions[pack.version].dist)) return
          pending = 'tarball'
        } else pending = data.versions?.[pack.version] ? 'latest' : 'version'
      }
    } catch (error) {
      // Retry transport failures only. Bad metadata and integrity errors are terminal.
      if (error.name !== 'TimeoutError' && !(error instanceof TypeError && error.cause?.code))
        throw error
      pending = 'registry connection'
    }
    const remaining = deadline - now()
    if (remaining <= 0)
      throw Error(
        'Timed out after 10 minutes waiting for ' +
          pack.name +
          '@' +
          pack.version +
          ' (' +
          pending +
          '). Check npm and rerun the failed job.',
      )
    console.log(
      'Waiting for npm',
      pack.name,
      pack.version,
      pending,
      Math.ceil(remaining / 1000),
      'seconds left',
    )
    await delay(Math.min(remaining, intervalMs))
  }
}

export async function release(packs, read, publish, options = {}) {
  // Validate every package before sending any. Never repeat writes during propagation.
  const initial = new Map()
  for (const pack of packs) initial.set(pack, status(pack, await read(pack.name)))
  for (const pack of packs) {
    if (initial.get(pack) === 'publish' && status(pack, await read(pack.name)) === 'publish') {
      await publish(pack)
    }
    await confirm(pack, read, options)
    console.log('Verified', pack.name, pack.version, pack.integrity)
  }
}

export async function preflight(packs, read, dryRun) {
  for (const pack of packs) {
    if (status(pack, await read(pack.name)) === 'publish') await dryRun(pack)
  }
}

function runPublish(pack, flag) {
  execFileSync(
    'npm',
    ['publish', pack.file, '--registry=' + registry, '--access=public', '--ignore-scripts', flag],
    { stdio: 'inherit' },
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, tag] = process.argv.slice(2)
  const packs = plan(tag)
  if (mode === 'check') {
    for (const pack of packs) console.log(pack.name, pack.version, pack.integrity)
  } else if (mode === 'preflight') {
    await preflight(packs, metadata, (pack) => runPublish(pack, '--dry-run'))
  } else {
    assert.equal(mode, 'publish')
    assert.equal(process.env.GITHUB_REPOSITORY, repository)
    assert.equal(process.env.GITHUB_EVENT_NAME, 'release')
    assert.equal(process.env.GITHUB_REF, 'refs/tags/' + tag)
    assert(process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
    await release(packs, metadata, (pack) => runPublish(pack, '--provenance'))
  }
}
