import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  check,
  parse,
  convert,
  formats,
  presets,
  replaceValues,
  translationProgress,
  translationState,
  reviewUpdates,
  formatForName,
  syncMissing,
  setValue,
} from '@keytandem/core'
const rules = (left, right, preset) =>
  check([{ path: ['a'], left, right }], preset).map((x) => x.rule)
test('whitespace, formatting and line break diagnostics are independent of translation variables', () => {
  for (const text of ['', '　', '\t\n']) assert.deepEqual(rules('hi %s', text), ['empty'])
  assert.deepEqual(rules('§a10 seconds\n%s§r', '5秒 %1$s'), [
    'numbers',
    'formatCodes',
    'lineBreaks',
  ])
  assert.deepEqual(rules('§2%1$s: 1,000.00\n20', '§2２０\r\n1000 %s'), [])
  assert.deepEqual(rules('§2OK', '§3OK'), ['formatCodes'])
  assert.deepEqual(rules('%1$s x %2$02d', '%2$d %1$s'), [])
  assert.deepEqual(rules('100% done', '完了'), ['numbers'])
  assert.deepEqual(rules('§a10\n', '5', presets.config), ['changed'])
  assert.deepEqual(rules('10, 10', '10'), ['numbers'])
  assert.deepEqual(rules('1.25', '1.20'), ['numbers'])
  assert.deepEqual(rules('-5', '5'), ['numbers'])
  assert.equal(
    reviewUpdates(parse('a=old', 'lang'), parse('a=new', 'lang'), parse('a=　', 'lang'))[0]
      .needsReview,
    false,
  )
})
test('progress partitions source strings only', () => {
  const cases = [
    ['a', 'x', false],
    ['a', 'x', true],
    ['b', undefined, false],
    ['c', '　', true],
    [42, 1337, true],
    [undefined, 'x', false],
    ['d', false, false],
  ]
  assert.deepEqual(translationProgress(cases.map((row) => translationState(...row))), {
    total: 5,
    translated: 1,
    untranslated: 2,
    review: 2,
  })
})
test('lang preserves literal backslashes, equals, BOM, CRLF and flat names', () => {
  const text = '\ufeff# keep\r\nmenu.ok= !\\n\\u005a\\=value # raw \r\n'
  assert.equal(formatForName('en_US.LANG'), 'lang')
  assert.deepEqual(JSON.parse(convert(text, 'lang', 'json')), {
    'menu.ok': ' !\\n\\u005a\\=value # raw ',
  })
  assert.equal(
    syncMissing(parse('b=C:\\path', 'lang'), text, 'lang', 'copy'),
    text + 'b=C:\\path\r\n',
  )
  assert.equal(setValue(text, 'lang', ['menu.ok'], 'a=b'), '\ufeff# keep\r\nmenu.ok=a=b\r\n')
  for (const x of ['a=1\na=2', 'bad', ' =x']) assert.throws(() => parse(x, 'lang'))
  for (const x of [{ 'a=b': 'x' }, { a: 1 }, { a: { b: 'x' } }, { a: 'one\ntwo' }])
    assert.throws(() => convert(JSON.stringify(x), 'json', 'lang'))
})
for (const f of formats)
  test('verified plain and regex replacement in ' + f, () => {
    const input =
      '\ufeff' +
      convert('{"foo":"foo11 foo12","foo.b":"foo13","k":"same"}', 'json', f).replaceAll(
        '\n',
        '\r\n',
      )
    const plain = replaceValues(input, f, 'foo', '$1')
    assert.equal(parse(plain.text, f).get('foo'), '$111 $112')
    const result = replaceValues(input, f, 'foo(\\d+)', 'bar$1', true)
    assert.equal(result.changes.length, 2)
    assert.equal(result.text, input.replaceAll(/foo(?=\d)/g, 'bar'))
    assert.equal(replaceValues(input, f, 'missing', '').text, input)
    assert.throws(() => replaceValues(input, f, '', 'bad'))
    assert.throws(() => replaceValues(input, f, '[', 'bad', true))
  })
test('replacement skips arrays and comments, preserves YAML block comments and fails atomically', () => {
  const input = '# old\nx:\n  a: | # old\n    old\n  b: [old]\n'
  const next = replaceValues(input, 'yaml', 'old', 'new')
  assert.match(next.text, /# old\nx:\n  a: "new\\n" # old\n  b: \[old\]/)
  assert.deepEqual(next.changes[0].path, ['x', 'a'])
  assert.throws(() => replaceValues('a="old"\nb={c="old"}', 'toml', 'old', 'new'))
  assert.throws(() => replaceValues('a=old', 'lang', 'old', 'x\ny'))
  assert.equal(
    replaceValues('a=old\\\n old\n# old', 'properties', 'old', 'new').text,
    'a=newnew\n# old',
  )
})
test('CLI replace previews paths only, refuses overwrite and supports regex', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kt-replace-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const input = join(dir, 'ja.lang'),
    out = join(dir, 'out.lang')
  writeFileSync(input, 'message=Secret 10')
  const run = (...args) =>
    spawnSync(
      process.execPath,
      [
        'packages/cli/dist/index.js',
        'replace',
        input,
        '--find',
        '(Secret) 10',
        '--with',
        '$1 20',
        '--regex',
        ...args,
      ],
      { encoding: 'utf8' },
    )
  const preview = run()
  assert.equal(preview.status, 0)
  assert.match(preview.stdout, /message/)
  assert.doesNotMatch(preview.stdout, /Secret/)
  assert.ok(!existsSync(out))
  assert.equal(run('--output', out).status, 0)
  assert.equal(readFileSync(out, 'utf8'), 'message=Secret 20')
  assert.equal(run('--output', out).status, 2)
  assert.equal(readFileSync(input, 'utf8'), 'message=Secret 10')
})
