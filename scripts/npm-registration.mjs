import assert from 'node:assert/strict'

export const registry = 'https://registry.npmjs.org/'
export const repository = 'oz-coden/KeyTandem'
export const workflow = 'npm-publish.yml'
export const reservation = '0.1.0-bootstrap.0'
const placeholder = '0.0.0-stage'

export const packages = ['@keytandem/core', '@keytandem/cli'].map((name) => ({
  name,
  version: '0.1.0',
}))
export function isPlaceholder(name, data) {
  return (
    data?.name === name &&
    Object.keys(data.versions ?? {}).length === 1 &&
    Object.hasOwn(data.versions, placeholder) &&
    Object.values(data['dist-tags'] ?? {}).every((version) => version === placeholder)
  )
}

export function registrationStatus(pack, data) {
  if (data === null) return 'missing'
  if (isPlaceholder(pack.name, data)) return 'reserved'
  throw Error(
    'Already published or unexpected npm metadata for ' + pack.name + '. No changes made.',
  )
}
function pending(name, stages) {
  assert(Array.isArray(stages) && stages.length <= 1, 'Check pending stages for ' + name)
  if (!stages.length) return false
  const stage = stages[0]
  assert(
    stage?.packageName === name && stage.version === reservation && stage.tag === 'bootstrap',
    'Conflicting stage for ' + name,
  )
  return true
}

function trusted(name, records) {
  assert(Array.isArray(records))
  if (!records.length) return false
  const entry = records[0]
  assert(
    records.length === 1 &&
      entry?.type === 'github' &&
      entry.repository === repository &&
      entry.file === workflow &&
      !entry.environment &&
      Array.isArray(entry.permissions) &&
      entry.permissions.includes('createPackage') &&
      entry.permissions.every((p) => p === 'createPackage' || p === 'createStagedPackage'),
    'Review the existing trusted publisher for ' + name + '. No permissions were replaced.',
  )
  return true
}

// A failed request can have taken effect. Never retry a write automatically.
export async function configure(entries, cli) {
  const reserve = [],
    setup = []
  for (const { name, status } of entries) {
    assert(['missing', 'reserved'].includes(status))
    const staged = pending(name, await cli.stages(name))
    if (status === 'missing' && !staged) reserve.push(name)
    else {
      assert(staged, 'Cannot verify a pending bootstrap for ' + name)
      if (trusted(name, await cli.publishers(name))) continue
    }
    setup.push(name)
  }
  for (const name of reserve) {
    await cli.reserve(name)
  }
  for (const name of setup) {
    assert(
      pending(name, await cli.stages(name)),
      'Reservation not visible. Rerun to verify ' + name,
    )
    if (!trusted(name, await cli.publishers(name))) {
      await cli.trust(name)
      assert(
        trusted(name, await cli.publishers(name)),
        'Publisher not visible. Rerun to verify ' + name,
      )
    }
  }
}
