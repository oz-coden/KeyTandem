import { checkedScalar, setValue, type Scalar } from '@keytandem/core'
import { writeNew, fileFormat, readInput } from './files.js'

function parseValue(raw: string): Scalar {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new Error('Invalid JSON scalar')
  }
  return checkedScalar(value, raw.trim())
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
  writeNew(target, edited)
  return 0
}
