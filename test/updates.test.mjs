import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reviewUpdates, carryTranslation, parse, convert, formats } from '@keytandem/core'

const data = (object) => parse(JSON.stringify(object), 'json')
test('a changed source calls for review only when a target is present and not empty', () => {
  const before = data({
    delay: '5s',
    blank: 'a',
    missing: 'a',
    unchanged: 1,
    deleted: 'old',
    type: 'old',
    list: [1, 2],
  })
  const current = data({
    delay: '10s',
    blank: 'b',
    missing: 'b',
    unchanged: 1,
    added: 'new',
    type: { a: 1 },
    list: [2, 1],
  })
  const target = data({
    delay: '5秒',
    blank: '',
    unchanged: 2,
    type: false,
    list: [1, 2],
    other: 'other',
  })
  const report = reviewUpdates(before, current, target)
  assert.deepEqual(
    report.filter((c) => c.needsReview).map((c) => c.path),
    [['delay'], ['type'], ['list']],
  )
  assert.deepEqual(
    report.map((c) => c.kind),
    ['changed', 'changed', 'changed', 'changed', 'changed', 'removed', 'added'],
  )
  assert.equal(report[0].previous, '5s')
  assert.equal(report[0].current, '10s')
  assert.equal(report[0].target, '5秒')
  assert.deepEqual(reviewUpdates(current, current, target), [])
})
for (const format of formats)
  test(format + ' carry handles a literal dot, preserves layout and refuses reapplication', () => {
    const before = data({ 'a.old': 'Stop' }),
      after = data({ 'a.next': 'Stop' })
    const text =
      '\ufeff' + convert('{"a.old":"停止","extra":"x"}', 'json', format).replaceAll('\n', '\r\n')
    const suggestion = reviewUpdates(before, after, parse(text, format)).find((c) => c.rename)
    assert.deepEqual(suggestion.rename, { from: ['a.old'], translation: '停止' })
    const output = carryTranslation(before, after, text, format, ['a.next'])
    assert.equal(output, text.replace('a.old', 'a.next'))
    assert.throws(() => carryTranslation(before, after, output, format, ['a.next']), /ambiguous/)
  })
test('no suggestion on duplicates, moves, changes or occupied destinations', () => {
  for (const [a, b, t] of [
    [{ a: 'OK', c: 'OK' }, { b: 'OK' }, { a: '訳' }],
    [{ a: 'OK' }, { b: 'OK', c: 'OK' }, { a: '訳' }],
    [{ a: 'OK', c: 'OK' }, { b: 'OK', c: 'OK' }, { a: '訳' }],
    [{ a: 'OK' }, { a: 'OK', b: 'OK' }, { a: '訳' }],
    [{ a: 'OK' }, { b: 'Ok' }, { a: '訳' }],
    [{ a: 'OK' }, { child: { b: 'OK' } }, { a: '訳' }],
    [{ a: 'OK' }, { b: 'OK' }, { a: '訳', b: '' }],
    [{ a: 'OK' }, { b: 'OK' }, { a: '訳', b: null }],
    [{ a: 'OK' }, { b: 'OK' }, { a: ' ' }],
    [{ a: '' }, { b: '' }, { a: '訳' }],
    [{ a: 1 }, { b: 1 }, { a: '訳' }],
  ])
    assert.equal(
      reviewUpdates(data(a), data(b), data(t)).some((c) => c.rename),
      false,
    )
})
test('sibling scope and nested translation edits preserve comments and structural paths', () => {
  const before = data({ x: { a: 'OK' }, z: 'OK' }),
    after = data({ x: { b: 'OK' }, z: 'OK' })
  const input = 'x:\n  a: はい # keep\n'
  assert.equal(
    carryTranslation(before, after, input, 'yaml', ['x', 'b']),
    'x:\n  "b": はい # keep\n',
  )
  assert.throws(() => carryTranslation(before, after, input, 'yaml', ['x.b']))
})
test('CLI review omits source and translation values, carry writes one new file', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kt-updates-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  const files = ['old.json', 'new.yml', 'target.toml'].map((n) => join(dir, n)),
    out = join(dir, 'out.toml')
  writeFileSync(files[0], '{"delay":"secret1","menu":{"old":"Stop"}}')
  writeFileSync(files[1], 'delay: secret2\nmenu:\n  stop: Stop\n')
  const original = 'delay="秘密"\n[menu]\nold="停止" # keep\n'
  writeFileSync(files[2], original)
  function run(code, command, ...args) {
    const r = spawnSync(
      process.execPath,
      ['packages/cli/dist/index.js', command, ...files, ...args],
      { encoding: 'utf8' },
    )
    assert.equal(r.status, code, r.stderr)
    return r.stdout
  }
  const json = run(0, 'review', '--format', 'json')
  assert.doesNotMatch(json, /secret|秘密|停止|Stop/)
  const { counts, updates } = JSON.parse(json)
  assert.deepEqual(counts, { added: 1, removed: 1, changed: 1, needsReview: 1, renames: 1 })
  assert.deepEqual(updates.find((c) => c.renameFrom).renameFrom, ['menu', 'old'])
  assert.match(run(0, 'review'), /changed delay \(needs review\)/)
  run(2, 'review', '--format', 'yaml')
  run(2, 'carry', '--key', 'delay', '--output', out)
  assert.ok(!existsSync(out))
  const opts = ['--key', 'menu', '--key', 'stop', '--output', out]
  run(0, 'carry', ...opts)
  run(2, 'carry', ...opts)
  assert.equal(readFileSync(out, 'utf8'), original.replace('old=', 'stop='))
  assert.equal(readFileSync(files[2], 'utf8'), original)
})
