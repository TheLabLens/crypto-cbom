// URL filter validation (design §8.1). The URL is the trust boundary of a static site.
export type Allowed = Record<string, ReadonlySet<string>>

const MAX = 64

/** Checks every key named in `allowed`; other keys pass through. `all` is removed silently, unknown values are reported. */
export function sanitize(query: URLSearchParams, allowed: Allowed): { clean: URLSearchParams; dropped: [string, string][] } {
  const clean = new URLSearchParams()
  const dropped: [string, string][] = []
  for (const [k, v] of query) {
    const set = allowed[k]
    if (!set) { clean.append(k, v); continue }
    if (v === 'all') continue
    if (v.length <= MAX && set.has(v)) { clean.append(k, v); continue }
    dropped.push([k, v.length > MAX ? `${v.slice(0, MAX)}…` : v])
  }
  return { clean, dropped }
}

/** True when two queries hold the same pairs in the same order. */
export const sameQuery = (a: URLSearchParams, b: URLSearchParams) => a.toString() === b.toString()
