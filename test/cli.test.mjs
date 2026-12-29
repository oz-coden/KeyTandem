import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const run = (...args) =>
  spawnSync(process.execPath, ['packages/cli/dist/index.js', 'check', ...args], {
    encoding: 'utf8',
  })
function pair(t, left, right) {
  const dir = mkdtempSync(join(tmpdir(), 'keytandem-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const paths = [join(dir, 'en.json'), join(dir, '日本語.yml')]
  writeFileSync(paths[0], left)
  writeFileSync(paths[1], right)
  return paths
}
test('examples produce path arrays and a failing exit code for missing keys', () => {
  const r = run('examples/en_us.yml', 'examples/ja_jp.yml', '--format', 'json')
  assert.equal(r.status, 1)
  assert.equal(r.stderr, '')
  const { counts, diagnostics } = JSON.parse(r.stdout)
  assert.deepEqual(counts, { error: 1, warn: 1, info: 1 })
  assert.deepEqual(
    diagnostics.map((d) => d.path),
    [
      ['data', 'stop'],
      ['data', 'reload'],
      ['messages', 'welcome'],
    ],
  )
})
test('options override presets independently of argument order, without exposing values', (t) => {
  const files = pair(t, '{"data.mode":"secret {user}"}', 'data.mode: secret2')
  const initial = run(...files)
  assert.equal(initial.status, 0)
  assert.match(initial.stdout, /warn placeholders \["data\.mode"\]/)
  assert.equal(run(...files, '--rule', 'placeholders=error', '--preset', 'translation').status, 1)
  const json = run(...files, '--preset', 'config', '--rule', 'changed=error', '--format', 'json')
  assert.equal(json.status, 1)
  assert.doesNotMatch(initial.stdout + initial.stderr + json.stdout + json.stderr, /secret/)
  assert.equal(readFileSync(files[1], 'utf8'), 'data.mode: secret2')
})
test('invalid inputs report locations on stderr and cannot be masked by rules', (t) => {
  const files = pair(t, '{}', 'key: secret\nkey: different')
  const r = run(...files, '--format', 'json', '--rule', 'missing=off')
  assert.equal(r.status, 2)
  assert.equal(r.stdout, '')
  assert.match(r.stderr, /日本語.yml.*2:1/)
  assert.doesNotMatch(r.stderr, /secret|different/)
  writeFileSync(files[1], Buffer.from([0xff]))
  assert.equal(run(...files).status, 2)
})
test('argument and file errors exit with 2', () => {
  for (const args of [
    [],
    ['--preset', 'constructor'],
    ['--rule', 'extra=fatal'],
    ['--rule', '__proto__=info'],
    ['--format', 'yaml'],
    ['--invalid', 'ok'],
  ]) {
    assert.equal(
      run('examples/en_us.yml', ...(args.length ? ['examples/ja_jp.yml'] : []), ...args).status,
      2,
    )
  }
  assert.equal(run('examples/en_us.yml', 'not-a-file.yaml').status, 2)
})
