// Version strings of a library per project (v6 design-3 §7.3.2): major versions and the highest version, by the
// same rules as cbom/articles.py (shared fixture tests/fixtures/version-majors.json). Pure, unit tested.

/** First run of digits of a version string, without leading zeros; null when it has no digits. */
export function major(v: string): string | null {
  const m = /\d+/.exec(v)
  return m ? String(parseInt(m[0], 10)) : null
}

/** Distinct majors of a project's version strings, sorted numerically. */
export function majors(versions: string[]): string[] {
  const out = new Set<string>()
  for (const v of versions) { const m = major(v); if (m != null) out.add(m) }
  return [...out].sort((a, b) => Number(a) - Number(b))
}

const key = (v: string) => (v.match(/\d+/g) ?? []).map(Number)
function compare(a: number[], b: number[]) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]
  return a.length - b.length
}

/** Highest version by the tuple of all digit runs, without leading non-digits; null when none has digits. */
export function maxVersion(versions: string[]): string | null {
  let best: string | null = null
  for (const v of versions) {
    if (!/\d/.test(v)) continue
    if (best == null || compare(key(v), key(best)) > 0) best = v
  }
  return best == null ? null : best.replace(/^\D+/, '')
}
