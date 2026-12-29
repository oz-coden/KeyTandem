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
import { release, status } from '../scripts/npm-release.mjs'

const entries = packages.map((p) => ({ ...p, status: 'missing' }))
const pending = (name) => ({ packageName: name, version: reservation, tag: 'bootstrap' })
const trusted = { type: 'github', repository, file: workflow, permissions: ['createPackage'] }
const placeholder = (name) => ({
  name,
  versions: { '0.0.0-stage': {} },
  'dist-tags': { latest: '0.0.0-stage' },
})
test('the first setup stages complete packages at a distinct version', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'test bootstrap-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const { name, version } of entries) {
    const stage = join(dir, name.split('/')[1])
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
  await assert.rejects(
    release(packs, read, send, () => {}),
    /interrupted/,
  )
  broken = false
  await release(packs, read, send, () => {})
  await release(packs, read, send, () => {})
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
