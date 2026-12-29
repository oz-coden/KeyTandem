import { carryTranslation, formatPath, parse, reviewUpdates } from '@keytandem/core'
import { fileFormat, readInput, writeNew } from './files.js'

function source(path: string) {
  const file = readInput(path)
  return parse(file.text, file.format)
}

export function updates(command: 'review' | 'carry', args: string[]) {
  const [previous, current, target, ...options] = args
  if (!previous || !current || !target)
    throw Error('Expected previous source, current source and target')
  let output: string | undefined, format: string | undefined
  const path: string[] = []
  for (let i = 0; i < options.length; i += 2) {
    const flag = options[i],
      value = options[i + 1]
    if (value === undefined) throw Error('Missing option value')
    if (
      command === 'review' &&
      flag === '--format' &&
      format === undefined &&
      (value === 'text' || value === 'json')
    )
      format = value
    else if (command === 'carry' && flag === '--key') path.push(value)
    else if (command === 'carry' && flag === '--output' && output === undefined) output = value
    else throw Error('Invalid or duplicate option for ' + command)
  }
  const before = source(previous),
    after = source(current),
    file = readInput(target)
  if (command === 'carry') {
    if (!output || !path.length) throw Error('Expected destination --key and --output')
    if (file.format !== fileFormat(output)) throw Error('Input and output formats must match')
    writeNew(output, carryTranslation(before, after, file.text, file.format, path))
    return 0
  }
  const changes = reviewUpdates(before, after, parse(file.text, file.format))
  const counts = { added: 0, changed: 0, removed: 0, needsReview: 0, renames: 0 }
  const report = changes.map(({ kind, path, needsReview, rename }) => {
    counts[kind]++
    if (needsReview) counts.needsReview++
    if (rename) counts.renames++
    return { kind, path, needsReview, renameFrom: rename?.from }
  })
  if (format === 'json') console.log(JSON.stringify({ counts, updates: report }))
  else {
    for (const item of report) {
      const suffix = item.renameFrom
        ? ' (rename from ' + formatPath(item.renameFrom) + ')'
        : item.needsReview
          ? ' (needs review)'
          : ''
      console.log(item.kind + ' ' + formatPath(item.path) + suffix)
    }
    console.log(
      counts.added +
        ' added, ' +
        counts.changed +
        ' changed, ' +
        counts.removed +
        ' removed, ' +
        counts.needsReview +
        ' need review, ' +
        counts.renames +
        ' rename suggestions',
    )
  }
  return 0
}
