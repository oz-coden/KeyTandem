import { writeFileSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import type { Format } from '@keytandem/core'

export function fileFormat(path: string): Format {
  const extension = extname(path).toLowerCase().slice(1)
  if (extension === 'yml') return 'yaml'
  if (
    extension === 'yaml' ||
    extension === 'json' ||
    extension === 'toml' ||
    extension === 'properties'
  )
    return extension
  throw new Error(JSON.stringify(path) + ': unsupported file extension')
}

export function readInput(path: string) {
  const format = fileFormat(path)
  try {
    // Pass the BOM through to Core so a newly saved file retains it.
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      readFileSync(path),
    )
    return { format, text }
  } catch {
    throw new Error(JSON.stringify(path) + ': cannot read UTF-8 input')
  }
}

export function writeNew(target: string, edited: string) {
  try {
    writeFileSync(target, edited, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('Output already exists')
    throw new Error('Cannot write output')
  }
}
