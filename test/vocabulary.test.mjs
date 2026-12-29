import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import {
  openDocument,
  parse,
  setValue,
  check,
  align,
  Glossary,
  TranslationMemory,
  presets,
  inspectRow,
} from '@keytandem/core'

for (const [format, initial] of [
  ['json', '\ufeff{\r\n  "nested": {"x":"one","y":"2"},\r\n  "nested.x" : "last"\r\n}\r\n'],
  ['json', '{"a":"1","b":"2","end":false}'],
  ['json', '{\n}'],
  ['lang', '\ufeffa=\r\n# =Hi\r\nb=123\r\n'],
  ['lang', 'a=b'],
  ['lang', '\ufeff'],
  ['properties', 'x=abc\n'],
  ['toml', 'x="abc"'],
  ['yaml', 'x: test\n'],
])
  test('session matches verified writes: ' + format + ' ' + initial.length, () => {
    const doc = openDocument(initial, format)
    let expected = initial
    const paths = [['a'], ['b'], ['nested.x'], ['d'], ['e']]
    if (initial.includes('"nested"')) paths.push(['nested', 'x'], ['nested', 'y'], ['nested', 'z'])
    for (let i = 0; i < 42; i++) {
      const path = paths[(i * 3) % paths.length]
      const v = ['a=b', '', '🍵', 'a"b\\c', ' '.repeat(i), format === 'json' ? 'a\nb' : '\t'][i % 6]
      expected = setValue(expected, format, path, v)
      doc.set(path, v)
      assert.equal(doc.text, expected)
      assert.deepEqual(doc.data, parse(expected, format))
    }
    assert.throws(() => doc.set(['a'], '\uD800'))
    if (format === 'lang') assert.throws(() => doc.set(['a'], 'a\nb'))
    assert.equal(doc.text, expected)
  })
test('suggestions aggregate per other key, with reference reversal and variant invalidation', () => {
  const a = parse(
    '{"a":"Iron","b":"Iron","c":"Iron","d":"Iron","e":"Iron","f":"iron","g":"Iron"}',
    'json',
  )
  const b = parse('{"a":"甲","b":"乙","c":"甲","e":"　","f":"ABC","g":42}', 'json')
  for (const side of ['left', 'right']) {
    const rows = side === 'left' ? align(a, b) : align(b, a)
    const get = (k) => rows.find((r) => r.path[0] === k)
    const mem = new TranslationMemory(rows, side)
    assert.deepEqual(mem.suggestions(get('d')), [
      { text: '甲', count: 2, path: ['a'] },
      { text: '乙', count: 1, path: ['b'] },
    ])
    assert.equal(mem.suggestions(get('a'), (r) => r.path[0] !== 'b').length, 0)
    assert.deepEqual(
      check(rows, presets.translation, side)
        .filter((d) => d.rule === 'inconsistent')
        .map((d) => d.path[0]),
      ['a', 'b', 'c'],
    )
    assert.equal(
      check(rows, presets.config, side).some((d) => d.rule === 'inconsistent'),
      false,
    )
    get('b')[side === 'left' ? 'right' : 'left'] = '甲'
    mem.refresh(get('b'))
    assert.equal(mem.inconsistent(get('a')), false)
  }
})
test('glossary uses case-sensitive longest phrases, ASCII boundaries and literal punctuation', () => {
  const glossary = new Glossary([
    ['Iron', '鉄'],
    ['Iron Ingot', '鉄インゴット'],
    ['C++', 'シープラプラ'],
    ['鉄', 'iron'],
  ])
  assert.deepEqual(
    glossary.matches('Ironwood iron Iron Ingot C++ Iron Ingot').map((t) => t.source),
    ['Iron Ingot', 'C++'],
  )
  assert.equal(glossary.missing('鉄製', 'ironic').length, 1)
  assert.equal(glossary.missing('鉄製', 'ironic iron').length, 0)
  const rows = [{ path: ['x'], left: 'My Iron Ingot', right: '鉄の延べ棒' }]
  assert.deepEqual(check(rows, presets.translation, 'left', glossary), [
    { path: ['x'], rule: 'glossary', level: 'warn' },
  ])
  assert.equal(
    inspectRow(rows[0], presets.config, 'left', undefined, glossary).missingTerms[0].target,
    '鉄インゴット',
  )
  assert.throws(
    () =>
      new Glossary([
        ['a', '1'],
        ['a', '2'],
      ]),
  )
  assert.throws(() => new Glossary([['a', '　']]))
  assert.throws(() => Glossary.from(parse('{"a":{"b":"c"}}', 'json')))
})
test('CLI checks glossary and inconsistency without exposing translations', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'terms-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const files = ['a=Silver\nb=Silver', 'a=銀\nb=secret', 'Silver=銀'].map((text, i) => {
    const p = join(dir, i + '.lang')
    writeFileSync(p, text)
    return p
  })
  const result = spawnSync(
    process.execPath,
    [
      'packages/cli/dist/index.js',
      'check',
      files[0],
      files[1],
      '--glossary',
      files[2],
      '--rule',
      'glossary=error',
      '--format',
      'json',
    ],
    { encoding: 'utf8' },
  )
  assert.equal(result.status, 1, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).counts, { warn: 2, error: 1, info: 0 })
  assert.doesNotMatch(result.stdout, /secret|Silver|銀/)
})

test('invalid path and failed fallback cannot mutate a session or its index', () => {
  const doc = openDocument('{"j":{"x":"one","n":2}}', 'json')
  for (const path of [[1], 'bad', [], ['j', 'x', 'k'], ['j', 'n']])
    assert.throws(() => doc.set(path, 'bad'))
  assert.deepEqual(doc.data, parse(doc.text, 'json'))
  doc.set(['j', 'x'], 'existing')
  doc.set(['j', 'new'], 'added')
  doc.set(['j', 'n'], 42)
  assert.deepEqual(doc.data, parse(doc.text, 'json'))
  assert.equal(doc.data.get('j').get('x'), 'existing')
  const config = openDocument('[a]\nx = 2', 'toml')
  assert.throws(() => config.set(['a', 'missing', 'k'], null))
  assert.deepEqual(config.data, parse(config.text, 'toml'))
})
