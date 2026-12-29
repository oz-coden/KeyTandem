import {
  checkedScalar,
  setValue,
  addKey,
  deleteKey,
  renameKey,
  parse,
  syncMissing,
  createTranslation,
  type Scalar,
  type Fill,
} from '@keytandem/core'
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

export function edit(command: 'add' | 'set' | 'delete' | 'rename', args: string[]) {
  const [source, ...options] = args
  const path: string[] = []
  let value: Scalar | undefined, target: string | undefined, name: string | undefined
  for (let i = 0; i < options.length; i += 2) {
    const arg = options[i],
      raw = options[i + 1]
    if (raw === undefined) throw Error('Missing option value')
    if (arg === '--key') path.push(raw)
    else if (arg === '--output' && target === undefined) target = raw
    else if (command === 'rename' && arg === '--to' && name === undefined) name = raw
    else if (
      (command === 'add' || command === 'set') &&
      (arg === '--text' || arg === '--value') &&
      value === undefined
    )
      value = arg === '--text' ? raw : parseValue(raw)
    else throw Error('Unknown or duplicate edit option')
  }
  if (!source || !target || !path.length)
    throw Error('Expected input, --key and --output. See keytandem --help')
  const { format, text } = readInput(source)
  if (fileFormat(target) !== format) throw Error('Input and output formats must match')
  let output: string
  if (command === 'delete') output = deleteKey(text, format, path)
  else if (command === 'rename') {
    if (name === undefined) throw Error('Expected --to NAME')
    output = renameKey(text, format, path, name)
  } else {
    if (value === undefined) throw Error('Expected --text STRING or --value JSON')
    output = (command === 'add' ? addKey : setValue)(text, format, path, value)
  }
  writeNew(target, output)
  return 0
}

export function fill(command: 'sync' | 'template', args: string[]) {
  const [reference, other] = args
  const options = args.slice(command === 'sync' ? 2 : 1)
  let target: string | undefined, mode: Fill | undefined
  for (let i = 0; i < options.length; i += 2) {
    const arg = options[i],
      raw = options[i + 1]
    if (raw === undefined) throw Error('Missing option value')
    if (arg === '--output' && target === undefined) target = raw
    else if (arg === '--fill' && mode === undefined && (raw === 'empty' || raw === 'copy'))
      mode = raw
    else throw Error('Expected --output FILE and optional --fill empty|copy')
  }
  if (!reference || !target) throw Error('Expected reference and --output')
  const from = readInput(reference)
  const data = parse(from.text, from.format)
  const format = fileFormat(target)
  if (command === 'template') writeNew(target, createTranslation(data, format, mode))
  else {
    if (!other) throw Error('Expected a translation file')
    const input = readInput(other)
    if (input.format !== format) throw Error('Input and output formats must match')
    writeNew(target, syncMissing(data, input.text, format, mode))
  }
  return 0
}
