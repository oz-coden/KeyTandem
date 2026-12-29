// The public package has one ESM library. Its executable imports that same library.
import assert from 'node:assert/strict'
import { chmod, copyFile, mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { build } from 'esbuild'

const manifest = async (file) => JSON.parse(await readFile(file, 'utf8'))
const root = await manifest('package.json')
const core = await manifest('packages/core/package.json')
const cli = await manifest('packages/cli/package.json')
assert.ok(core.private && cli.private, 'Only the root package is distributed')
const { [core.name]: internal, ...other } = cli.dependencies
assert.equal(internal, core.version)
assert.deepEqual(
  root.dependencies,
  { ...core.dependencies, ...other },
  'Update runtime dependencies',
)

await rm('dist', { recursive: true, force: true })
// Use the current sources as an allowlist. Incremental tsc may leave obsolete output behind.
for (const file of await readdir('packages/core/src', { recursive: true })) {
  if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue
  await mkdir(join('dist', dirname(file)), { recursive: true })
  for (const ext of ['.js', '.d.ts']) {
    const name = file.slice(0, -3) + ext
    await copyFile(join('packages/core/dist', name), join('dist', name))
  }
}
const output = root.bin.keytandem
await build({
  entryPoints: ['packages/cli/dist/index.js'],
  outfile: output,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  alias: { [core.name]: root.name },
  external: [root.name, ...Object.keys(root.dependencies)],
})
await chmod(output, 0o755)
