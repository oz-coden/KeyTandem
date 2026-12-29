#!/usr/bin/env node
import { readInput, fileFormat, writeNew } from './files.js'
import { set } from './set.js'
import {
  convert,
  align,
  check,
  levels,
  parse,
  presets,
  type Level,
  type Preset,
  type Rule,
  type Rules,
} from '@keytandem/core'

const help = `Usage: keytandem check <reference> <target> [options]
       keytandem convert <file> <new-file>
       keytandem set <file> --key NAME [--key CHILD ...] (--text STRING | --value JSON) --output NEW_FILE

set creates a new file in the same format. Each --key is one path segment.
check options:
  --preset translation|config    Default: translation
  --rule ID=LEVEL                Repeat to override rules
  --format text|json             Default: text
  --                             Treat remaining arguments as paths
Rules: ${Object.keys(presets.translation).join(', ')}
Levels: ${levels.join(', ')}
Exit: 0 no errors, 1 failed checks, 2 invalid input or operation failed`

function options(args: string[]) {
  let preset: Preset = 'translation'
  let format = 'text'
  const overrides: Partial<Rules> = {}
  const paths: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (arg === '--') {
      paths.push(...args.slice(i + 1))
      break
    }
    if (!arg.startsWith('-')) {
      paths.push(arg)
      continue
    }
    const value = args[++i]
    if (!value) throw new Error('Missing option value or unknown option')
    switch (arg) {
      case '--format':
        if (value !== 'json' && value !== 'text') throw new Error('Unknown output format')
        format = value
        break
      case '--preset':
        if (!Object.hasOwn(presets, value)) throw new Error('Unknown preset')
        preset = value as Preset
        break
      case '--rule': {
        const [key, level, rest] = value.split('=')
        if (
          !key ||
          rest !== undefined ||
          !Object.hasOwn(presets.translation, key) ||
          !levels.includes(level as Level)
        )
          throw new Error('Expected a known rule and level: --rule ID=LEVEL')
        overrides[key as Rule] = level as Level
        break
      }
      default:
        throw new Error('Unknown option')
    }
  }
  if (paths.length !== 2) throw new Error('Expected two input files')
  return { paths, format, rules: { ...presets[preset], ...overrides } }
}

function load(path: string) {
  const { text, format } = readInput(path)
  try {
    return parse(text, format)
  } catch (error) {
    throw new Error(
      JSON.stringify(path) + ': ' + (error instanceof Error ? error.message : 'invalid input'),
    )
  }
}

function display(path: string[]) {
  return path
    .map((key, i) =>
      /^[A-Za-z_][A-Za-z_0-9-]*$/.test(key)
        ? (i ? '.' : '') + key
        : '[' + JSON.stringify(key) + ']',
    )
    .join('')
}
function main(args: string[]) {
  if (
    args[0] === '--help' ||
    args[0] === '-h' ||
    ((args[0] === 'convert' || args[0] === 'set' || args[0] === 'check') && args[1] === '--help')
  ) {
    console.log(help)
    return 0
  }
  if (args[0] === 'convert') {
    if (args.length !== 3) throw new Error('Expected input and output file names')
    const { text, format } = readInput(args[1]!)
    const target = fileFormat(args[2]!)
    if (target !== format)
      console.error(
        'Conversion regenerates layout and drops comments. The input file is unchanged.',
      )
    writeNew(args[2]!, convert(text, format, target))
    return 0
  }
  if (args[0] === 'set') return set(args.slice(1))
  if (args[0] !== 'check') throw new Error('Expected check, set or convert. See keytandem --help')
  const { paths, format, rules } = options(args.slice(1))
  const diagnostics = check(align(load(paths[0]!), load(paths[1]!)), rules)
  const counts = { error: 0, warn: 0, info: 0 }
  for (const d of diagnostics) counts[d.level]++
  if (format === 'json') console.log(JSON.stringify({ counts, diagnostics }))
  else {
    for (const d of diagnostics) console.log(d.level, d.rule, display(d.path))
    console.log(counts.error + ' error, ' + counts.warn + ' warn, ' + counts.info + ' info')
  }
  return counts.error ? 1 : 0
}

try {
  process.exitCode = main(process.argv.slice(2))
} catch (error) {
  console.error('keytandem: ' + (error instanceof Error ? error.message : 'cannot check'))
  process.exitCode = 2
}
