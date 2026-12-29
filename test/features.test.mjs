import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parse,
  formats,
  align,
  check,
  addKey,
  deleteKey,
  renameKey,
  createTranslation,
  syncMissing,
  convert,
} from '@keytandem/core'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
const json = (data) => parse(JSON.stringify(data), 'json')
const rules = (a, b) => check([{ path: ['label'], left: a, right: b }]).map((d) => d.rule)
test('printf checks account for argument type, index, repetition and escaping', () => {
  for (const [a, b] of [
    ['%s', 'なし'],
    ['%d', '%s'],
    ['%s %d', '%d %s'],
    ['%1$s', '%2$s'],
    ['%1$s %1$s', '%s'],
    ['%%s', '%s'],
    ['{n} %d', '{n}'],
    ['%%%s', 'none'],
  ])
    assert.deepEqual(rules(a, b), ['placeholders'], a)
  for (const [a, b] of [
    ['%s %d', '%2$d %1$s'],
    ['%s %02d %1$s', '%1$s %1$s %2$d'],
    ['100% done', '100% 完了'],
    ['%%', '%'],
    ['%1$.2f', '%f'],
    ['%s {name}', '{name} %1$s'],
  ])
    assert.deepEqual(rules(a, b), [], a)
  assert.deepEqual(rules('%*s', 'test'), ['unchecked'])
})
for (const f of formats) {
  test(f + ' template, sync, create-only add, rename and delete', () => {
    const ref = json({ 'menu.open': 'Open', remaining: 'left', 空: 'x' })
    const start = convert('{"menu.open":"開く","other":"対象","空":""}', 'json', f)
    const filled = syncMissing(ref, start, f)
    assert.equal(syncMissing(ref, filled, f, 'copy'), filled)
    assert.deepEqual(
      [...parse(filled, f)],
      [
        ['menu.open', '開く'],
        ['other', '対象'],
        ['空', ''],
        ['remaining', ''],
      ],
    )
    assert.equal(parse(syncMissing(ref, start, f, 'copy'), f).get('remaining'), 'left')
    assert.deepEqual([...parse(createTranslation(ref, f), f).values()], ['', '', ''])
    assert.deepEqual(parse(createTranslation(ref, f, 'copy'), f), ref)
    assert.throws(() => addKey(filled, f, ['空'], 'overwrite'))
    let current = addKey(filled, f, ['new.key'], 'ok')
    const name = f === 'lang' ? 'a.b 値' : 'a.b = 値'
    current = renameKey(current, f, ['new.key'], name)
    assert.equal(parse(current, f).get(name), 'ok')
    assert.throws(() => renameKey(current, f, ['other'], 'remaining'))
    assert.throws(() => deleteKey(current, f, ['missing']))
    assert.deepEqual(parse(deleteKey(current, f, [name]), f), parse(filled, f))
  })
}
for (const f of ['yaml', 'json', 'toml']) {
  test(f + ' nested additions are atomic and preserve values and CRLF', () => {
    const ref = json({
      a: { old: 'X', k: 'abc', nest: { one: '1', two: false } },
      b: { list: [1, 'text'], flag: true },
      q: 'Q',
    })
    const start =
      '\ufeff' +
      convert(JSON.stringify({ a: { old: '旧' } }, null, 2), 'json', f)
        .replaceAll('\n', '\r\n')
        .trimEnd()
    const end = syncMissing(ref, start, f)
    assert.ok(end.startsWith('\ufeff'))
    assert.doesNotMatch(end, /(?<!\r)\n/)
    assert.deepEqual(
      parse(end, f),
      json({
        a: { old: '旧', k: '', nest: { one: '', two: false } },
        b: { list: [1, ''], flag: true },
        q: '',
      }),
    )
    const renamed = renameKey(end, f, ['a'], 'menu.key')
    assert.deepEqual(parse(renamed, f).get('menu.key'), parse(end, f).get('a'))
    const removed = deleteKey(renamed, f, ['menu.key', 'nest'])
    assert.deepEqual(parse(removed, f).get('menu.key'), json({ old: '旧', k: '' }))
    assert.equal(parse(deleteKey(removed, f, ['menu.key']), f).has('menu.key'), false)
  })
}
test('comments, empty parents and flat keys survive structural operations', () => {
  for (const [f, start] of [
    ['yaml', '# header\r\na:\r\n  x: old\r\n# keep\r\nb: ok\r\n'],
    ['toml', '# header\r\nb="ok" # keep\r\n[a]\r\nx="old"\r\n'],
  ]) {
    const changed = deleteKey(start, f, ['a', 'x'])
    assert.match(changed, /# header\r\n/)
    assert.match(changed, /# keep/)
    assert.deepEqual(parse(changed, f), json({ a: {}, b: 'ok' }))
  }
  assert.deepEqual(parse(deleteKey('a.x=1', 'toml', ['a', 'x']), 'toml'), json({ a: {} }))
  const prop = '# k\r\n  key : hello\\\r\n world\r\n# end'
  assert.equal(deleteKey(prop, 'properties', ['key']), '# k\r\n# end')
  assert.equal(
    renameKey(prop, 'properties', ['key'], 'new.key'),
    prop.replace('key :', 'new.key :'),
  )
  for (const field of ['first', 'second', 'last']) {
    const text = 'a: {first: one, second: two, last: three,} # keep'
    assert.match(deleteKey(text, 'yaml', ['a', field]), /# keep/)
  }
})
test('sync preserves nulls, incompatible existing branches and nested comments', () => {
  const before = 'a:\n  b: old # keep\n  c: null\nx: false\n'
  const out = syncMissing(json({ a: { b: 1, c: 2, d: 'D' }, x: { child: 3 } }), before, 'yaml')
  assert.match(out, /old # keep/)
  assert.deepEqual(parse(out, 'yaml'), json({ a: { b: 'old', c: null, d: '' }, x: false }))
  assert.throws(() => syncMissing(json({ x: 1, n: null }), '', 'toml'))
  assert.throws(() => syncMissing(json({ x: 'ok', a: { n: 'xx' } }), '', 'properties'))
})
test('CLI creates separate files and rejects a collision before writing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'keytandem-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const cli = join(process.cwd(), 'packages/cli/dist/index.js')
  const run = (code, ...args) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' })
    assert.equal(r.status, code, r.stderr)
  }
  const read = (p) => JSON.parse(readFileSync(join(dir, p), 'utf8'))
  writeFileSync(join(dir, 'en.yml'), 'k: "Hello %s"\nx: "Hi"')
  writeFileSync(join(dir, 'ja.json'), '{"k":"こんにちは"}')
  run(1, 'check', 'en.yml', 'ja.json', '--rule', 'placeholders=error')
  run(0, 'template', 'en.yml', '--output', 'new.json')
  assert.deepEqual(read('new.json'), { k: '', x: '' })
  run(0, 'sync', 'en.yml', 'ja.json', '--fill', 'copy', '--output', 'out.json')
  assert.deepEqual(read('out.json'), { k: 'こんにちは', x: 'Hi' })
  run(2, 'sync', 'en.yml', 'ja.json', '--output', 'ja.json')
  assert.deepEqual(read('ja.json'), { k: 'こんにちは' })
  run(0, 'add', 'ja.json', '--key', 'm', '--key', 'test', '--text', '値', '--output', 'a.json')
  run(0, 'rename', 'a.json', '--key', 'm', '--key', 'test', '--to', 'a.b', '--output', 'b.json')
  assert.deepEqual(read('b.json').m, { 'a.b': '値' })
  run(0, 'delete', 'b.json', '--key', 'm', '--output', 'c.json')
  assert.deepEqual(read('c.json'), read('ja.json'))
  run(2, 'rename', 'b.json', '--key', 'm', '--to', 'k', '--output', 'no.json')
  assert.equal(existsSync(join(dir, 'no.json')), false)
})
test('large flat language file sync leaves compact JSON compact, and never mutates the reference', () => {
  const source = new Map(Array.from({ length: 3000 }, (_, i) => ['key.' + i, 'message %s']))
  const out = syncMissing(source, '{"extra":"keep"}', 'json')
  assert.equal(parse(out, 'json').size, 3001)
  assert.equal(source.get('key.1'), 'message %s')
  assert.doesNotMatch(syncMissing(json({ nested: { a: 'x' } }), '{}', 'json'), /\n/)
})
