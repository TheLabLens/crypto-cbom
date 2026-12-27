// Shared state of the exchanges & custody section (v6 design-4 §8.3).
import type { Indexed, Library } from '../../data'
import { checkCex, memberRows, type Cex, type MemberRow } from '../../lib/cex'

export interface Model {
  idx: Indexed
  d: Cex
  rows: MemberRow[]
  row: Map<string, MemberRow>
  /** libs.json by id; empty when it failed to load (names fall back to pkgName). */
  libs: Map<string, Library>
}

export function buildModel(idx: Indexed, raw: unknown, libs: Library[] | null): Model {
  const d = checkCex(raw)
  const rows = memberRows(d, idx)
  return { idx, d, rows, row: new Map(rows.map(r => [r.m.id, r])), libs: new Map((libs ?? []).map(l => [l.id, l])) }
}

/** https://github.com/\<owner\>/\<repo\> of a repository id <project>/<owner>/<repo>. */
export const repoUrl = (id: string) => `https://github.com/${id.split('/').slice(1).join('/')}`
/** <owner>/<repo> of a repository id. */
export const repoName = (id: string) => id.split('/').slice(1).join('/')
