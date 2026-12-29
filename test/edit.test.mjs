import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, setValue } from '@keytandem/core'

test('no-op edits preserve the exact source including BOM, escapes and mixed line endings', () => {
  for (const [format, source] of [
    ['json', '\uFEFF{\r\n "x" : "\\u0061",\n "y": 1 }'],
    ['yaml', "\uFEFF# title\r\nx: 'a' # note\ny: 1"],
    ['toml', "\uFEFFx = 'a' # note\r\ny=2\n"],
    ['properties', '\uFEFF#title\r\nx : \\u0061\ny=2'],
  ])
    assert.equal(setValue(source, format, ['x'], 'a'), source)
})
test('JSON preserves neighboring number spellings, escapes, CRLF and tabs', () => {
  const source =
    '\uFEFF{\r\n\t"data.mode": 1.00,\r\n\t"data": {\r\n\t\t"mode": "Normal"\r\n\t}\r\n}'
  const updated = setValue(source, 'json', ['data', 'mode'], '通常')
  assert.equal(updated, source.replace('Normal', '通常'))
  assert.equal(
    setValue(updated, 'json', ['data', 'stop'], '停止'),
    updated.replace('"通常"', '"通常",\r\n\t\t"stop": "停止"'),
  )
  assert.equal(setValue('{"x":1}', 'json', ['data.mode'], false), '{"x":1,"data.mode":false}')
  assert.equal(setValue('{}', 'json', ['data', 'abc'], null), '{"data": {"abc": null}}')
})
test('YAML keeps inline and following comments, original quote style, line endings and order', () => {
  const s = "# title\r\ndata:\r\n  mode: 'Normal'  # keep\r\n\r\n# Next\nnext: 42"
  const a = setValue(s, 'yaml', ['data', 'mode'], "it's OK")
  assert.equal(a, s.replace('Normal', "it''s OK"))
  assert.equal(
    setValue(a, 'yaml', ['data', 'stop'], '停止'),
    a.replace('# keep', '# keep\r\n  stop: 停止'),
  )
  assert.equal(setValue('x: hi # abc', 'yaml', ['x'], 'true'), 'x: "true" # abc')
  assert.equal(
    setValue('x: |- # abc\n  hello\ny: 1\n', 'yaml', ['x'], 'a\nb'),
    'x: "a\\nb" # abc\ny: 1\n',
  )
})
test('YAML handles nested creation, flow mappings and document endings', () => {
  assert.equal(
    setValue('---\nx: 1\n...\n', 'yaml', ['data', 'mode'], '通常'),
    '---\nx: 1\ndata:\n  mode: 通常\n...\n',
  )
  assert.equal(setValue('d: { x: 1 } # c', 'yaml', ['d', 'z'], false), 'd: { x: 1, z: false } # c')
  assert.equal(setValue('d: {}\n', 'yaml', ['d', 'y'], 'null'), 'd: {y: "null"}\n')
  assert.equal(setValue('a: 1', 'yaml', ['b'], true), 'a: 1\nb: true')
})
test('TOML distinguishes quoted dots and nested paths and preserves table boundaries', () => {
  const s = '"a.b" = "flat"\r\n[a] # group\r\nb = \'old\' # note\r\n\r\n# Next\r\n[c]\r\nz = 12'
  const a = setValue(s, 'toml', ['a', 'b'], 'new')
  assert.equal(a, s.replace("'old'", "'new'"))
  assert.equal(setValue(s, 'toml', ['a.b'], 'n'), s.replace('flat', 'n'))
  assert.equal(
    setValue(s, 'toml', ['a', 'stop'], '停止'),
    s.replace('# note', '# note\r\nstop = "停止"'),
  )
  assert.equal(setValue(s, 'toml', ['root'], 2), s.replace('flat"', 'flat"\r\nroot = 2'))
  assert.equal(setValue('a.b=2\n', 'toml', ['a', 'c.d'], false), 'a.b=2\na."c.d" = false\n')
  assert.equal(setValue('a=2.5', 'toml', ['a'], 3), 'a=3.0')
})
test('Properties preserves separators and mixed EOLs, escapes keys and joins continued values', () => {
  const s = '! title\r\ndata.mode :  旧\\\r\n  値\nkeep=\\u6b62\r\n'
  const a = setValue(s, 'properties', ['data.mode'], '  先頭\n次')
  assert.equal(a, '! title\r\ndata.mode :  \\  先頭\\n次\nkeep=\\u6b62\r\n')
  assert.equal(setValue(s, 'properties', ['a:b c'], '012'), s + 'a\\:b\\ c=012\r\n')
  assert.equal(setValue('key', 'properties', ['key'], 'false'), 'key=false')
  assert.equal(setValue('', 'properties', ['key'], ''), 'key=')
})
test('only scalar edits that preserve existing types and structure are accepted', () => {
  for (const [format, s, path, v] of [
    ['json', '{"n":1}', ['n'], '1'],
    ['json', '{"a":null}', ['a', 'x'], 'hi'],
    ['json', '{"x":[]}', ['x'], null],
    ['json', '{}', [], true],
    ['json', '{}', ['bad'], Infinity],
    ['yaml', 'k: a\nk: b', ['k'], 'z'],
    ['yaml', 'd: [1,2]', ['d', '0'], 3],
    ['toml', 'a=1', ['b'], null],
    ['toml', 't={x=1}', ['t', 'x'], 2],
    ['properties', 'a=b', ['x', 'y'], 'z'],
    ['properties', 'a=1', ['x'], false],
  ])
    assert.throws(() => setValue(s, format, path, v), format + ' ' + path)
})
test('tricky strings survive both insertion and replacement across formats', () => {
  for (const [f, empty] of [
    ['json', '{}'],
    ['yaml', '{}'],
    ['toml', ''],
    ['properties', ''],
  ]) {
    for (const k of ['data.mode', '__proto__', 'true', '0', 'a:b', 'a b', '# a', 'key"', 'é']) {
      let current = empty
      for (const value of ['🌐', 'true', '', '012', ' 日本語\n{player}\t"\\', 'a # b', 'null']) {
        current = setValue(current, f, [k], value)
        assert.equal(parse(current, f).get(k), value, f + ' ' + k)
      }
    }
  }
})
test('appending does not accidentally extend a Properties continuation', () => {
  const result = setValue('key=value\\', 'properties', ['new'], 'value')
  assert.equal(result, 'key=value\\\n\nnew=value')
  assert.deepEqual(Object.fromEntries(parse(result, 'properties')), { key: 'value', new: 'value' })
})
test('TOML keeps the indent of neighboring fields when adding and preserves literal quotes', () => {
  assert.equal(setValue("[d]\n  x = 'a'\n", 'toml', ['d', 'y'], 2), "[d]\n  x = 'a'\n  y = 2\n")
})
test('reject lone surrogate input that would change on UTF-8 export', () => {
  assert.throws(() => setValue('', 'properties', ['k'], '\ud800'), /Unicode/)
})
