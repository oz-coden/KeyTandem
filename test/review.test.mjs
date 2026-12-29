import test from 'node:test'
import assert from 'node:assert/strict'
import * as kt from '@keytandem/core'

test('YAML sets must not silently become maps of null values', () => {
  for (const input of ['!!set {one, two}', 'options: !!set {red, green}', 'x: [!!set {a}]']) {
    assert.throws(() => kt.convert(input, 'yaml', 'json'), /Unsupported YAML/)
  }
  const allowed = '!!map {numbers: !!seq [1, 2], literal: !!str true}'
  assert.deepEqual(JSON.parse(kt.convert(allowed, 'yaml', 'json')), {
    numbers: [1, 2],
    literal: 'true',
  })
})

test('unpaired surrogates in escaped keys and values are rejected at input', () => {
  for (const [format, text] of [
    ['json', '{"\\ud800":"ok"}'],
    ['json', '{"deep":[{"key":"\\udc00"}]}'],
    ['yaml', '"\\uD800": abc'],
    ['yaml', 'key: "\\uDC00"'],
    ['properties', 'key=\\ud800'],
    ['properties', '\\udc00=hello'],
  ])
    assert.throws(() => kt.parse(text, format), /Unicode/, format)
  assert.equal(kt.parse('{"emoji":"\\ud83d\\ude03"}', 'json').get('emoji'), '😃')
})

test('Properties encodes a leading byte-order mark that belongs to the key', () => {
  const key = '\ufeffid'
  const props = kt.convert(JSON.stringify({ [key]: 'value' }), 'json', 'properties')
  assert.equal(kt.parse(props, 'properties').get(key), 'value')
  assert.equal(kt.parse(kt.setValue('', 'properties', [key], 'abc'), 'properties').get(key), 'abc')
})

test('file extensions and readable structural paths are shared by clients', () => {
  assert.equal(kt.formatForName('lang.Ja.YML'), 'yaml')
  assert.equal(kt.formatForName('a.PROPERTIES'), 'properties')
  for (const name of ['json', 'a.', '.yaml', 'file.txt', 'constructor', 'a.constructor']) {
    assert.equal(kt.formatForName(name), undefined)
  }
  assert.equal(kt.formatPath(['日本語', 'a.b', '0', 'last']), '日本語["a.b"]["0"].last')
  assert.equal(kt.formatPath(['x\ny']), '["x\\ny"]')
})
test('one evaluation retains disabled filters and matches CLI diagnostics in either direction', () => {
  const rows = kt.align(
    kt.parse('{"x":"{name}","y":"{a}","z":"{{text}}"}', 'json'),
    kt.parse('{"x":"hi","z":"other"}', 'json'),
  )
  for (const reference of ['left', 'right']) {
    for (const rules of [kt.presets.translation, kt.presets.config]) {
      const results = rows.map((row) => kt.inspectRow(row, rules, reference))
      assert.deepEqual(
        results.flatMap((r) => r.findings),
        kt.check(rows, rules, reference),
      )
      assert.deepEqual(results[0].matches, ['changed', 'placeholders'])
      assert.deepEqual(results[2].matches, [reference === 'left' ? 'missing' : 'extra'])
      assert.deepEqual(results[1].matches, ['changed'])
    }
  }
})
