// URL filter validation (design §8.1). The URL is the trust boundary of a static site.
export type Allowed = Record<string, ReadonlySet<string>>

/** Longest accepted value (library ids reach 124 characters); dropped values are shown up to SHOWN characters. */
const MAX_VALUE = 128
const SHOWN = 64

/** Checks every key named in `allowed`; other keys pass through. `all` is removed silently, unknown values are reported. */
export function sanitize(query: URLSearchParams, allowed: Allowed): { clean: URLSearchParams; dropped: [string, string][] } {
  const clean = new URLSearchParams()
  const dropped: [string, string][] = []
  for (const [k, v] of query) {
    const set = allowed[k]
    if (!set) { clean.append(k, v); continue }
    if (v === 'all') continue
    if (v.length <= MAX_VALUE && set.has(v)) { clean.append(k, v); continue }
    dropped.push([k, v.length > SHOWN ? `${v.slice(0, SHOWN)}…` : v])
  }
  return { clean, dropped }
}

/** True when two queries hold the same pairs in the same order. */
export const sameQuery = (a: URLSearchParams, b: URLSearchParams) => a.toString() === b.toString()
