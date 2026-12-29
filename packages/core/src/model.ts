export type Scalar = string | boolean | number | null
export type Value = Scalar | Mapping | Value[]
export type Mapping = Map<string, Value>

export function scalar(value: unknown): Scalar {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    (!Number.isInteger(value) || Number.isSafeInteger(value))
  )
    return value
  throw new Error('Unsupported scalar or unsafe number')
}

export function put(map: Mapping, key: string, value: Value, location: string) {
  if (map.has(key)) throw new Error('Duplicate key at ' + location)
  map.set(key, value)
}

export function kind(value: Value) {
  if (value === null) return 'null'
  if (value instanceof Map) return 'mapping'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

export function equal(a: Value, b: Value): boolean {
  if (a instanceof Map && b instanceof Map) {
    return a.size === b.size && [...a].every(([k, v]) => b.has(k) && equal(v, b.get(k)!))
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => equal(v, b[i]!))
  }
  return a === b
}
