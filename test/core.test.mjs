import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { runInNewContext } from 'node:vm'
import { parse, check, align, presets } from '@keytandem/core'

const json = (obj) => parse(JSON.stringify(obj), 'json')
const compare = (a, b, rules) => check(align(json(a), json(b)), rules)
const values = (a, b, rules) => compare({ k: a }, { k: b }, rules).map((d) => d.rule)

test('common siblings first, including when keys look like numbers', () => {
  const rows = align(
    parse('{"x":{"stop":"stop","2":2,"1":1},"after":{}}', 'json'),
    parse('x: {"1": 1, reload: R, "2": 2}\nafter: {}', 'yaml'),
  )
  assert.deepEqual(
    rows.map((x) => x.path),
    [['x', '2'], ['x', '1'], ['x', 'stop'], ['x', 'reload'], ['after']],
  )
  assert.deepEqual(
    check(rows).map((d) => d.rule),
    ['missing', 'extra'],
  )
  assert.deepEqual(
    check(rows, presets.translation, 'right').map((d) => d.rule),
    ['extra', 'missing'],
  )
})
test('flat and nested keys, even with magic names, remain distinct', () => {
  const a = parse('"data.mode"="a"\ndata.mode="b"\n__proto__.x=2', 'toml')
  const b = parse('{"data.mode":"a","data":{"mode":"b"},"__proto__":{"x":2}}', 'json')
  assert.deepEqual(check(align(a, b), presets.config), [])
  assert.deepEqual(
    align(a, b).map((x) => x.path),
    [['data.mode'], ['data', 'mode'], ['__proto__', 'x']],
  )
  assert.deepEqual(
    check(align(parse('[data]\nmode="b"', 'toml'), json({ data: { mode: 'b' } })), presets.config),
    [],
  )
})
test('properties decode escapes, continuation lines and preserve strings', () => {
  const p = parse(
    'data.mode=通常\r\nflag:true\ncount=012\nkey\\ name=\\u505C\\u6B62\nmsg=hi\\\n there\nempty=',
    'properties',
  )
  assert.deepEqual(Object.fromEntries(p), {
    'data.mode': '通常',
    flag: 'true',
    count: '012',
    'key name': '停止',
    msg: 'hithere',
    empty: '',
  })
})
test('missing leaves, null, false, zero and empty values', () => {
  for (const x of [null, false, 0, '', {}, []]) assert.deepEqual(values(x, undefined), ['missing'])
  assert.deepEqual(values('hi', ''), ['empty'])
  assert.deepEqual(values(false, 0), ['type'])
  assert.deepEqual(values({ nested: 1 }, null), ['type'])
  assert.deepEqual(values(null, null), [])
  assert.deepEqual(
    compare({ x: { y: 1, z: 2 } }, {}).map((d) => d.path),
    [
      ['x', 'y'],
      ['x', 'z'],
    ],
  )
})
test('matching translation is optional, config compares ordered arrays and unordered maps', () => {
  assert.deepEqual(values('ok', 'ok'), [])
  assert.deepEqual(values('ok', 'ok', { ...presets.translation, identical: 'info' }), ['identical'])
  assert.deepEqual(values('ok', 'OK'), [])
  assert.deepEqual(values([{ a: 1, b: 2 }], [{ b: 2, a: 1 }], presets.config), [])
  assert.deepEqual(values([1, 2], [2, 1], presets.config), ['changed'])
  assert.deepEqual(values('a', 'b', presets.config), ['changed'])
})
test('placeholder names, multiplicity, unsupported grammar and precedence', () => {
  assert.deepEqual(values('{a} {b}', '{b} {a}'), [])
  for (const [a, b] of [
    ['{a}{a}', '{a}'],
    ['{a}', '{A}'],
    ['{name}', 'なし'],
    ['hi', '{x}'],
  ])
    assert.deepEqual(values(a, b), ['placeholders'])
  for (const x of ['{{a}}', '${x}', '{x, plural, other {abc}}'])
    assert.deepEqual(values(x, 'hi'), ['unchecked'])
  assert.deepEqual(values('{a}', ''), ['empty'])
  assert.deepEqual(values('{a}', null), ['type'])
  assert.deepEqual(values('{a}', 'no', { ...presets.translation, placeholders: 'off' }), [])
})
test('invalid or unsupported inputs fail without emitting source text', () => {
  for (const [format, input] of [
    ['json', '{"k":1,"k":2}'],
    ['json', '{"k":1,}'],
    ['json', '{/* secret */}'],
    ['json', '{"k":9007199254740993}'],
    ['json', '[]'],
    ['yaml', 'a: 1\na: 2'],
    ['yaml', 'a: &a secret\nb: *a'],
    ['yaml', 'a: !secret x'],
    ['yaml', 'a: secret\n---\nb: 2'],
    ['yaml', '42: value'],
    ['toml', 'a=1\na=2'],
    ['toml', '[[a]]\nb="secret"'],
    ['toml', 't=1999-01-01'],
    ['properties', 'a=1\n\\u0061=secret'],
    ['properties', 'a=\\uZZZZ'],
  ])
    assert.throws(
      () => parse(input, format),
      (e) => !e.message.includes('secret'),
      format + ' ' + input,
    )
})
test('the browser bundle runs without Node globals, using all adapters', () => {
  const source = buildSync({
    entryPoints: ['packages/core/dist/index.js'],
    platform: 'browser',
    bundle: true,
    write: false,
    globalName: 'KT',
  }).outputFiles[0].text
  const api = runInNewContext(source + '; KT', { TextDecoder, TextEncoder, URL })
  for (const [format, text] of [
    ['json', '{"data.mode":"true"}'],
    ['toml', '"data.mode"="true"'],
    ['yaml', 'data.mode: "true"'],
    ['properties', 'data.mode=true'],
    ['lang', 'data.mode=true'],
  ]) {
    const rows = api.align(api.parse(text, format), api.parse('data.mode=true', 'properties'))
    assert.equal(api.check(rows, api.presets.config).length, 0)
  }
})
