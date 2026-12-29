import { formatPath, replaceValues } from '@keytandem/core'
import { fileFormat, readInput, writeNew } from './files.js'

export function replace(args: string[]) {
  const [source, ...options] = args
  let find: string | undefined,
    replacement: string | undefined,
    output: string | undefined,
    regex = false
  for (let i = 0; i < options.length; i++) {
    const key = options[i]
    if (key === '--regex' && !regex) {
      regex = true
      continue
    }
    const value = options[++i]
    if (value === undefined) throw Error('Missing option value')
    if (key === '--find' && find === undefined) find = value
    else if (key === '--with' && replacement === undefined) replacement = value
    else if (key === '--output' && output === undefined) output = value
    else throw Error('Unknown or duplicate option')
  }
  if (!source || !find || replacement === undefined) throw Error('Expected file, --find and --with')
  const file = readInput(source)
  if (output !== undefined && fileFormat(output) !== file.format)
    throw Error('Input and output formats must match')
  const result = replaceValues(file.text, file.format, find, replacement, regex)
  if (output) writeNew(output, result.text)
  for (const change of result.changes) console.log(formatPath(change.path))
  console.log(result.changes.length + ' keys ' + (output ? 'written' : 'in preview'))
  return 0
}
