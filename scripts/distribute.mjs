// Rebuild from sources for both root builds and direct workspace packs.
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const target = process.argv[2] ?? 'cli'
if (!['core', 'cli'].includes(target)) throw Error('Unknown package')
const packages = target === 'core' ? ['core'] : ['core', 'cli']
for (const name of packages) {
  // Incremental builds can otherwise include files deleted since the previous pack.
  rmSync(resolve(root, 'packages', name, 'dist'), { recursive: true, force: true })
}
execFileSync(
  process.execPath,
  ['node_modules/typescript/bin/tsc', '-b', 'packages/' + target, '--force'],
  { cwd: root, stdio: 'inherit' },
)
if (target === 'cli') {
  const dist = resolve(root, 'packages/cli/dist')
  chmodSync(resolve(dist, 'index.js'), 0o755)
  cpSync(resolve(root, 'examples'), resolve(dist, 'examples'), { recursive: true })
}
