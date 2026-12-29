import { writeFileSync } from 'node:fs'
import { setValue, type Scalar } from '@keytandem/core'
import { fileFormat, readInput } from './files.js'

function parseValue(raw: string): Scalar {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Invalid JSON scalar')
  }
  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'number' ||
    typeof value === 'string'
  )
    return value
  throw new Error('Expected a JSON scalar')
}

export function set(args: string[]) {
  const [source, ...options] = args
  const path: string[] = []
  let value: Scalar | undefined
  let target: string | undefined
  for (let i = 0; i < options.length; i += 2) {
    const arg = options[i],
      raw = options[i + 1]
    if (raw === undefined) throw new Error('Missing option value')
    if (arg === '--key') path.push(raw)
    else if (arg === '--output' && target === undefined) target = raw
    else if ((arg === '--text' || arg === '--value') && value === undefined)
      value = arg === '--text' ? raw : parseValue(raw)
    else throw new Error('Unknown or duplicate set option')
  }
  if (!source || !target || !path.length || value === undefined)
    throw new Error(
      'Expected input, --key, --text or --value, and --output. See keytandem set --help',
    )
  const { format, text } = readInput(source)
  if (fileFormat(target) !== format) throw new Error('Input and output formats must match')
  const edited = setValue(text, format, path, value)
  try {
    writeFileSync(target, edited, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('Output already exists')
    throw new Error('Cannot write output')
  }
  return 0
}
