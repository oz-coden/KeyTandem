import { createHash } from 'node:crypto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareStage } from '../scripts/bootstrap-npm.mjs'
import {
  configure,
  registrationStatus,
  repository,
  workflow,
  reservation,
  packages,
} from '../scripts/npm-registration.mjs'
import { downloadable, preflight, release, status } from '../scripts/npm-release.mjs'

const entries = packages.map((p) => ({ ...p, status: 'missing' }))
const pending = (name) => ({ packageName: name, version: reservation, tag: 'bootstrap' })
const trusted = { type: 'github', repository, file: workflow, permissions: ['createPackage'] }
const placeholder = (name) => ({
  name,
  versions: { '0.0.0-stage': {} },
  'dist-tags': { latest: '0.0.0-stage' },
})
test('only initial builds can be staged at the distinct bootstrap version', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'test bootstrap-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const { name, version } of entries) {
    const key = name.split('/')[1]
    const stage = join(dir, key)
    const manifest = JSON.parse(readFileSync(join('packages', key, 'package.json')))
    if (manifest.version !== version) {
      assert.throws(() => prepareStage(name, stage), /Only for initial setup/)
      assert(!existsSync(stage))
      continue
    }
    prepareStage(name, stage)
    const pkg = JSON.parse(readFileSync(join(stage, 'package.json')))
    assert.equal(pkg.name, name)
    assert.equal(pkg.version, reservation)
    assert.notEqual(pkg.version, version)
    assert.equal(pkg.scripts, undefined)
    assert.ok(existsSync(join(stage, 'dist/index.js')))
    assert.ok(existsSync(join(stage, 'LICENSE')))
    if (pkg.bin) assert.equal(pkg.dependencies[entries[0].name], reservation)
  }
})
test('bootstrap is resumable and never grants permissions to a different publisher', async () => {
  const staged = new Map(),
    grants = new Map(),
    writes = []
  const cli = {
    stages: (n) => staged.get(n) ?? [],
    publishers: (n) => grants.get(n) ?? [],
    reserve: (n) => {
      writes.push(n)
      staged.set(n, [pending(n)])
    },
    trust: (n) => {
      writes.push(n)
      grants.set(n, [trusted])
    },
  }
  await configure(entries, cli)
  assert.deepEqual(
    writes,
    [...entries, ...entries].map((e) => e.name),
  )
  writes.length = 0
  const resumed = entries.map((e) => ({ ...e, status: registrationStatus(e, placeholder(e.name)) }))
  await configure(resumed, cli)
  grants.set(entries[1].name, [{ ...trusted, repository: 'other/repository' }])
  await assert.rejects(configure(resumed, cli), /existing trusted publisher/)
  staged.set(entries[1].name, [{ ...pending(entries[1].name), version: '0.1.0' }])
  await assert.rejects(configure(resumed, cli), /Conflicting stage/)
  assert.deepEqual(writes, [])
})

const available = { checkArchive: async () => true }
const packs = packages.map((p) => ({ ...p, integrity: 'test-' + p.name }))
const live = (p) => ({
  name: p.name,
  versions: { [p.version]: { dist: { integrity: p.integrity } } },
  'dist-tags': { latest: p.version },
})
test('Core is verified before CLI, and a retry only sends missing packages', async () => {
  const writes = [],
    published = new Map()
  const read = (n) => published.get(n) ?? placeholder(n)
  let broken = true
  const send = (p) => {
    writes.push(p.name)
    if (p === packs[1] && broken) throw Error('interrupted')
    published.set(p.name, live(p))
  }
  await assert.rejects(release(packs, read, send, available), /interrupted/)
  broken = false
  await release(packs, read, send, available)
  await release(packs, read, send, available)
  assert.deepEqual(writes, [packs[0].name, packs[1].name, packs[1].name])
})
test('conflicting integrity, missing setup and older releases fail closed', async () => {
  const [core, cli] = packs
  const writes = []
  const read = (n) => (n === cli.name ? live({ ...cli, integrity: 'unexpected' }) : placeholder(n))
  await assert.rejects(
    release(packs, read, (p) => writes.push(p)),
    /archive differs/,
  )
  assert.deepEqual(writes, [])
  assert.throws(() => status(core, null))
  assert.throws(() => status(core, live({ ...core, version: '0.2.0' })), /backwards/)
  assert.throws(() => registrationStatus(core, live(core)))
  assert.equal(status({ ...core, version: '0.2.0' }, live(core)), 'publish')
})

test('dry runs skip versions already published on npm', async () => {
  const [core, cli] = packs
  const checked = []
  await preflight(
    packs,
    (name) => (name === core.name ? live(core) : placeholder(cli.name)),
    (pack) => checked.push(pack.name),
  )
  assert.deepEqual(checked, [cli.name])
  await assert.rejects(
    preflight(
      [core],
      () => live({ ...core, integrity: 'conflict' }),
      () => assert.fail(),
    ),
    /archive differs/,
  )
})

function clock() {
  let time = 0
  return {
    now: () => time,
    delay: (ms) => {
      time += ms
    },
  }
}

test('waits for metadata, latest and bytes for each package without repeating npm publish', async () => {
  const timer = clock()
  const writes = new Map()
  const read = (name) => {
    const pack = packs.find((p) => p.name === name)
    if (!writes.has(name)) return placeholder(name)
    const elapsed = timer.now() - writes.get(name)
    if (elapsed < 20000) return null
    if (elapsed < 160000) return placeholder(name)
    const info = live(pack)
    if (elapsed < 260000) info['dist-tags'].latest = '0.0.0-stage'
    return info
  }
  await release(
    packs,
    read,
    (p) => {
      assert(!writes.has(p.name))
      writes.set(p.name, timer.now())
    },
    { ...timer, checkArchive: (p) => timer.now() - writes.get(p.name) >= 580000 },
  )
  assert.deepEqual([...writes.values()], [0, 580000])
  assert.equal(timer.now(), 1160000)
})

test('a lagging tag on a retry never triggers a second publish', async () => {
  const [pack] = packs
  const timer = clock()
  await release(
    [pack],
    () => {
      const info = live(pack)
      if (!timer.now()) delete info['dist-tags'].latest
      return info
    },
    () => assert.fail(),
    { ...timer, ...available },
  )
  assert.equal(timer.now(), 20000)
})

test('a tag visible before the version record cannot trigger a duplicate publish', async () => {
  const pack = { ...packs[0], version: '0.2.0' }
  const timer = clock()
  await release(
    [pack],
    () => {
      const info = live(pack)
      if (!timer.now()) delete info.versions[pack.version]
      return info
    },
    () => assert.fail(),
    { ...timer, ...available },
  )
  assert.equal(timer.now(), 20000)
})

test('the ten-minute deadline blocks downstream publication on missing tarballs', async () => {
  const timer = clock()
  const writes = []
  await assert.rejects(
    release(
      packs,
      (name) => (writes.some((p) => p.name === name) ? live(packs[0]) : placeholder(name)),
      (pack) => writes.push(pack),
      { ...timer, checkArchive: () => false },
    ),
    /Timed out.*@keytandem\/core.*tarball/,
  )
  assert.equal(timer.now(), 600000)
  assert.deepEqual(writes, [packs[0]])
})

test('only an intact tarball from the npm registry counts as downloadable', async () => {
  const pack = {
    ...packs[0],
    integrity: 'sha512-' + createHash('sha512').update('intact').digest('base64'),
  }
  const dist = { tarball: 'https://registry.npmjs.org/@keytandem/core/-/core-0.1.0.tgz' }
  for (const code of [404, 429, 503]) {
    assert.equal(await downloadable(pack, dist, () => new Response(null, { status: code })), false)
  }
  await assert.rejects(
    downloadable(pack, { tarball: 'https://example.org/a.tgz' }, () => assert.fail()),
    /origin/,
  )
  await assert.rejects(
    downloadable(pack, dist, () => new Response('modified')),
    /Tarball differs/,
  )
  assert.ok(await downloadable(pack, dist, () => new Response('intact')))
})
