// Libraries that at least two projects of one group rely on alone (design §8.4).
import { libName, SINGLE_POINTS, type LibVersions, type SinglePoint } from '../data.ts'

/** n and projects counted within the group. */
export type SpRow = SinglePoint

/** summary.single_points is complete for groups when it was not cut, or when every cut-off library has n <= 1. */
export function summaryIsComplete(sp: SinglePoint[], limit = SINGLE_POINTS): boolean {
  return sp.length < limit || sp[sp.length - 1].n <= 1
}

const MAX_ROWS = 12

export function groupSinglePoints(projectIds: ReadonlySet<string>,
  source: { kind: 'summary'; sp: SinglePoint[] } | { kind: 'versions'; lv: LibVersions }): SpRow[] {
  const rows: SpRow[] = []
  if (source.kind === 'summary') {
    for (const s of source.sp) {
      const projects = s.projects.filter((p) => projectIds.has(p))
      if (projects.length >= 2) rows.push({ lib: s.lib, n: projects.length, projects })
    }
  } else {
    for (const [lib, users] of Object.entries(source.lv)) {
      const projects = Object.keys(users).filter((p) => users[p].alone && projectIds.has(p)).sort()
      if (projects.length >= 2) rows.push({ lib, n: projects.length, projects })
    }
  }
  return rows.sort((a, b) => b.n - a.n || libName(a.lib).localeCompare(libName(b.lib))).slice(0, MAX_ROWS)
}
