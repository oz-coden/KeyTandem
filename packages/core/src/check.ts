import { equal, kind, type Mapping, type Value } from './model.js'

export const presets = {
  translation: {
    missing: 'error',
    extra: 'info',
    type: 'warn',
    changed: 'off',
    empty: 'warn',
    identical: 'off',
    placeholders: 'warn',
  },
  config: {
    missing: 'error',
    extra: 'info',
    type: 'warn',
    changed: 'info',
    empty: 'off',
    identical: 'off',
    placeholders: 'off',
  },
} as const
export type Preset = keyof typeof presets
export type Rule = keyof typeof presets.translation
export const levels = ['error', 'warn', 'info', 'off'] as const
export type Level = (typeof levels)[number]
export type Rules = Record<Rule, Level>
export interface Diagnostic {
  path: string[]
  rule: Rule | 'unchecked'
  level: Exclude<Level, 'off'>
}
export interface Row {
  path: string[]
  left: Value | undefined
  right: Value | undefined
}

// Group common siblings first. Reversing the reference must not move rows.
export function align(left: Mapping, right: Mapping): Row[] {
  const rows: Row[] = []
  function walk(a: Mapping, b: Mapping, path: string[]) {
    const common: string[] = [],
      single: string[] = []
    for (const k of a.keys()) (b.has(k) ? common : single).push(k)
    for (const k of b.keys()) if (!a.has(k)) single.push(k)
    for (const key of common.concat(single)) {
      const x = a.get(key),
        y = b.get(key),
        next = [...path, key]
      if (
        (x instanceof Map || y instanceof Map) &&
        (x === undefined || x instanceof Map) &&
        (y === undefined || y instanceof Map)
      ) {
        if (x?.size || y?.size) {
          walk(x ?? new Map(), y ?? new Map(), next)
          continue
        }
      }
      rows.push({ path: next, left: x, right: y })
    }
  }
  walk(left, right, [])
  return rows
}

function tokens(text: string): string | null {
  const pattern = /\{[a-zA-Z_][a-zA-Z_0-9]*\}/g
  if (text.includes('${') || /[{}]/.test(text.replace(pattern, ''))) return null
  return (text.match(pattern) ?? []).sort().join('|')
}

export function check(
  rows: readonly Row[],
  rules: Rules = presets.translation,
  reference: 'left' | 'right' = 'left',
): Diagnostic[] {
  const result: Diagnostic[] = []
  for (const row of rows) {
    const a = row[reference],
      b = row[reference === 'left' ? 'right' : 'left']
    function report(rule: Rule) {
      const level = rules[rule]
      if (level !== 'off') result.push({ path: row.path, rule, level })
    }
    if (a === undefined) report('extra')
    else if (b === undefined) report('missing')
    else if (kind(a) !== kind(b)) report('type')
    else {
      if (rules.changed !== 'off' && !equal(a, b)) report('changed')
      if (typeof a !== 'string' || typeof b !== 'string') continue
      if (b === '') {
        report('empty')
        continue
      }
      if (a === b) report('identical')
      if (rules.placeholders === 'off') continue
      const x = tokens(a),
        y = tokens(b)
      if (x === null || y === null)
        result.push({ path: row.path, rule: 'unchecked', level: 'info' })
      else if (x !== y) report('placeholders')
    }
  }
  return result
}
