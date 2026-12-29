import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, convert } from '@keytandem/core'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const formats = ['json', 'yaml', 'toml', 'properties']
function roundtrip(data, from, to) {
  const original = convert(JSON.stringify(data), 'json', from)
  const other = convert(original, from, to)
  const restored = convert(other, to, from)
  assert.deepEqual(parse(other, to), parse(original, from))
  assert.deepEqual(parse(restored, from), parse(original, from))
}
for (const from of formats)
  for (const to of formats)
    if (from !== to) {
      test('translations ' + from + ' to ' + to + ' and back', () =>
        roundtrip(
          {
            'data.mode': 'true',
            空: '',
            number: '012',
            line: '\r\n"\t',
            msg: 'こんにちは {player}!',
            'a=b c': ' \\u0000',
            '["nested"]': 'str',
            ['__proto__']: 'prototype',
          },
          from,
          to,
        ),
      )
      if (![from, to].includes('properties'))
        test('structured ' + from + ' to ' + to + ' and back', () =>
          roundtrip(
            {
              'data.mode': 'flat',
              data: { mode: 'nested', empty: {}, count: 12, ok: false },
              items: [{ foo: 1 }, [], [true, 3.5]],
              'odd key': { '#': '🌐' },
            },
            from,
            to,
          ),
        )
    }
test('same-format conversion verifies input and keeps original bytes', () => {
  const input = '\ufeff# note\r\nx: 1.00\r\n'
  assert.equal(convert(input, 'yaml', 'yaml'), input)
  assert.throws(() => convert('a: 1\na: 2', 'yaml', 'yaml'))
})
test('unsupported conversions show a structural path but no value', () => {
  assert.throws(() => convert('{"items":[{"a.b":null}]}', 'json', 'toml'), /\["items",0,"a.b"\]/)
  for (const v of [true, 1, null, { a: 'secret' }, ['secret']]) {
    assert.throws(
      () => convert(JSON.stringify({ k: v }), 'json', 'properties'),
      (e) => e.message.includes('["k"]') && !e.message.includes('secret'),
    )
  }
})
test('reject rounded or underflowed numbers on input', () => {
  for (const v of ['1e-9000', '0.10000000000000001', '123456789.123456789']) {
    for (const [f, s] of [
      ['json', '{"k":' + v + '}'],
      ['yaml', 'k: ' + v],
      ['toml', 'k=' + v],
    ])
      assert.throws(() => parse(s, f), /precision/, s)
  }
  assert.equal(parse('a: 1.0000', 'yaml').get('a'), 1)
  assert.equal(parse('x=0xCA_FE', 'toml').get('x'), 51966)
  assert.equal(parse('x = 1_000.125', 'toml').get('x'), 1000.125)
  assert.equal(parse('a: .5', 'yaml').get('a'), 0.5)
  assert.equal(parse('{"x":1e-7}', 'json').get('x'), 1e-7)
})
test('negative zero survives numeric conversions', () => {
  assert.equal(parse('n=-0', 'toml').get('n'), -0)
  const y = convert('{"n":-0}', 'json', 'yaml')
  assert.equal(parse(convert(y, 'yaml', 'toml'), 'toml').get('n'), -0)
})
test('CLI converts to a new file and refuses overwrites, including its input', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kt-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const src = join(dir, 'source.yml'),
    out = join(dir, 'out.toml')
  const run = (dest) =>
    spawnSync(process.execPath, ['packages/cli/dist/index.js', 'convert', src, dest], {
      encoding: 'utf8',
    })
  writeFileSync(src, 'x: null')
  assert.equal(run(out).status, 2)
  assert.equal(existsSync(out), false)
  const original = 'x: 0.1 # secret'
  writeFileSync(src, original)
  const r = run(out)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stderr, /comments/)
  assert.doesNotMatch(r.stderr, /secret/)
  assert.equal(run(src).status, 2)
  assert.equal(run(out).status, 2)
  assert.equal(readFileSync(src, 'utf8'), original)
  assert.equal(parse(readFileSync(out, 'utf8'), 'toml').get('x'), 0.1)
})
