// Dependency structure of deps.json (v6 design-1 §4.1): who uses a library and how, the lockfile chains
// that bring it in (exact per repository), and the projects that rely on it alone. Pure, unit tested.
import { shortName } from './catalog.ts'

/** 0 direct, 1 bundled (submodule or vendored), 2 transitive, 3 depth unknown (unresolved). */
export type Kind = 0 | 1 | 2 | 3
export const KINDS = ['direct', 'bundled', 'transitive', 'unknown'] as const
export interface Deps {
  version: 1; projects: string[]; repos: string[]; repo_project: number[]; pkgs: string[]
  uses: [number, number, Kind][]
  edges: [number, number, number[]][]
  alone: [number, number, string | null, string | null, string | null, number][]
}
export interface AloneRow { lib: number; project: number; algo: string | null; cls: string | null; zone: string | null; delta: number }
export interface Link { pkg: number; repos: number[] }
export interface DepIndex {
  d: Deps; pkgId: Map<string, number>; projId: Map<string, number>
  /** lib → project → kind */
  users: Map<number, Map<number, Kind>>
  /** child → parents, parent → children; repos are the repositories whose lockfile has the edge */
  parents: Map<number, Link[]>
  children: Map<number, Link[]>
  /** child → projects in which some parent of it is known */
  reached: Map<number, Set<number>>
  alone: Map<number, AloneRow[]>
  aloneByProject: Map<number, AloneRow[]>
  /** rows dropped for out-of-range indices (a stale cache) */
  skipped: number
}

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]) }

export function indexDeps(d: Deps): DepIndex {
  if (d.version !== 1) throw new Error('deps.json: unsupported version')
  const nP = d.pkgs.length, nJ = d.projects.length, nR = d.repos.length
  const okPkg = (i: number) => Number.isInteger(i) && i >= 0 && i < nP
  const okProj = (i: number) => Number.isInteger(i) && i >= 0 && i < nJ
  const okRepo = (i: number) => Number.isInteger(i) && i >= 0 && i < nR && okProj(d.repo_project[i])
  let skipped = 0
  const users = new Map<number, Map<number, Kind>>()
  for (const [l, p, k] of d.uses) {
    if (!okPkg(l) || !okProj(p) || ![0, 1, 2, 3].includes(k)) { skipped++; continue }
    let m = users.get(l)
    if (!m) users.set(l, m = new Map())
    const prev = m.get(p)
    m.set(p, prev == null ? k : Math.min(prev, k) as Kind)
  }
  const parents = new Map<number, Link[]>(), children = new Map<number, Link[]>(), reached = new Map<number, Set<number>>()
  for (const [a, b, rs] of d.edges) {
    const repos = (rs ?? []).filter(okRepo)
    if (!okPkg(a) || !okPkg(b) || !repos.length) { skipped++; continue }
    push(parents, b, { pkg: a, repos })
    push(children, a, { pkg: b, repos })
    let s = reached.get(b)
    if (!s) reached.set(b, s = new Set())
    for (const r of repos) s.add(d.repo_project[r])
  }
  const alone = new Map<number, AloneRow[]>(), aloneByProject = new Map<number, AloneRow[]>()
  for (const [lib, project, algo, cls, zone, delta] of d.alone) {
    if (!okPkg(lib) || !okProj(project)) { skipped++; continue }
    const row = { lib, project, algo, cls, zone, delta }
    push(alone, lib, row)
    push(aloneByProject, project, row)
  }
  return {
    d, pkgId: new Map(d.pkgs.map((p, i) => [p, i])), projId: new Map(d.projects.map((p, i) => [p, i])),
    users, parents, children, reached, alone, aloneByProject, skipped,
  }
}

/** Ecosystem of a PURL: 'cargo', 'npm', 'golang', … */
export function pkgEco(purl: string): string {
  return purl.match(/^pkg:([^/]+)\//)?.[1] ?? 'other'
}

/** Display name: no pkg:<type>/ prefix, no ?qualifiers, percent-decoded; Go modules by their last path part. */
export function pkgName(purl: string): string {
  const bare = purl.split('?')[0]
  if (pkgEco(bare) === 'golang') return shortName(bare)
  const path = bare.replace(/^pkg:[^/]+\//, '')
  try { return decodeURIComponent(path) } catch { return path }
}

/** pkgName for each id, widened to the purl path (host dropped for Go) where two ids share a name. */
export function pkgLabels(ids: string[]): Map<string, string> {
  const count = new Map<string, number>()
  for (const id of ids) count.set(pkgName(id), (count.get(pkgName(id)) ?? 0) + 1)
  return new Map(ids.map(id => {
    if (count.get(pkgName(id))! < 2) return [id, pkgName(id)]
    const path = id.split('?')[0].replace(/^pkg:[^/]+\//, '').replace(/^github\.com\//, '')
    try { return [id, decodeURIComponent(path)] } catch { return [id, path] }
  }))
}

const projectsOf = (ix: DepIndex, repos: number[]) => new Set(repos.map(r => ix.d.repo_project[r]))
const byName = (ix: DepIndex) => (a: { pkg: number; projects: number }, b: { pkg: number; projects: number }) =>
  b.projects - a.projects || pkgName(ix.d.pkgs[a.pkg]).localeCompare(pkgName(ix.d.pkgs[b.pkg]))

/** Distinct projects per neighbour package, for parents or children of `pkg`. */
function neighbours(ix: DepIndex, links: Link[] | undefined) {
  const m = new Map<number, Set<number>>()
  for (const { pkg, repos } of links ?? []) {
    const s = m.get(pkg) ?? new Set<number>()
    for (const p of projectsOf(ix, repos)) s.add(p)
    m.set(pkg, s)
  }
  return [...m].map(([pkg, s]) => ({ pkg, projects: s.size }))
}

/** Everything the blast-radius view of one library needs. */
export function blast(ix: DepIndex, lib: number, isCrypto: (id: string) => boolean) {
  const byKind: [number, number, number, number] = [0, 0, 0, 0]
  const aloneRows = ix.alone.get(lib) ?? []
  const users = [...(ix.users.get(lib) ?? [])].map(([project, kind]) => {
    byKind[kind]++
    return { project, kind, alone: aloneRows.filter(a => a.project === project) }
  })
  const via = neighbours(ix, ix.parents.get(lib)).map(v => ({ ...v, crypto: isCrypto(ix.d.pkgs[v.pkg]) })).sort(byName(ix))
  const upstream = neighbours(ix, ix.children.get(lib)).filter(v => isCrypto(ix.d.pkgs[v.pkg])).sort(byName(ix))
  return { users, byKind, via, upstream }
}

/** Chains entry package → … → lib inside single repositories of `project` (never stitched across repos).
 * Breadth first by chain length, so the first path is a shortest one. A branch that reaches `maxDepth` is
 * dropped on its own (its siblings keep going); only the visit budget stops the whole search. Either cap
 * sets `truncated`, meaning longer chains may exist beyond the ones returned. */
export function chainsTo(ix: DepIndex, lib: number, project: number, opt: { maxDepth?: number; maxPaths?: number; budget?: number } = {}) {
  const { maxDepth = 6, maxPaths = 5, budget = 2000 } = opt
  const found = new Map<string, number[]>()
  let visits = 0, truncated = false
  const repos = new Set<number>()
  for (const { repos: rs } of ix.parents.get(lib) ?? []) for (const r of rs) if (ix.d.repo_project[r] === project) repos.add(r)
  // level k holds partial chains of k edges, stored lib first
  let level = [...repos].sort((a, b) => a - b).map(repo => ({ repo, path: [lib] }))
  search: for (let depth = 0; level.length; depth++) {
    const next: typeof level = []
    for (const { repo, path } of level) {
      if (++visits > budget) { truncated = true; break search }
      const up = (ix.parents.get(path[path.length - 1]) ?? []).filter(p => p.repos.includes(repo) && !path.includes(p.pkg))
      if (!up.length) {
        if (path.length > 1) { const c = [...path].reverse(); found.set(c.join(','), c) }
        continue
      }
      if (depth >= maxDepth) { truncated = true; continue }
      for (const { pkg } of up) next.push({ repo, path: [...path, pkg] })
    }
    level = next
  }
  const names = (p: number[]) => p.map(i => pkgName(ix.d.pkgs[i])).join(' ')
  const paths = [...found.values()].sort((a, b) => a.length - b.length || names(a).localeCompare(names(b)))
  return { paths: paths.slice(0, maxPaths), total: paths.length, truncated }
}
/** Immediate parents of crypto libraries, ranked by the projects they reach. */
export function carriers(ix: DepIndex, isCrypto: (id: string) => boolean) {
  const out: { pkg: number; crypto: boolean; projects: number; libs: { pkg: number; projects: number }[] }[] = []
  for (const [pkg, links] of ix.children) {
    const all = new Set<number>()
    for (const { repos } of links) for (const p of projectsOf(ix, repos)) all.add(p)
    const libs = neighbours(ix, links).filter(v => isCrypto(ix.d.pkgs[v.pkg])).sort(byName(ix))
    out.push({ pkg, crypto: isCrypto(ix.d.pkgs[pkg]), projects: all.size, libs })
  }
  return out.sort(byName(ix))
}

/** True when some lockfile of `project` records who pulls `lib` in. */
export const hasParent = (ix: DepIndex, lib: number, project: number) => !!ix.reached.get(lib)?.has(project)

/** Production pairs whose parent package is known, overall and per ecosystem. */
export function coverage(ix: DepIndex) {
  const eco = new Map<string, { eco: string; pairs: number; withParent: number }>()
  let pairs = 0, withParent = 0
  for (const [lib, ps] of ix.users) {
    const e = pkgEco(ix.d.pkgs[lib])
    const row = eco.get(e) ?? { eco: e, pairs: 0, withParent: 0 }
    for (const p of ps.keys()) {
      const known = hasParent(ix, lib, p)
      pairs++; row.pairs++
      if (known) { withParent++; row.withParent++ }
    }
    eco.set(e, row)
  }
  return { pairs, withParent, byEco: [...eco.values()].sort((a, b) => b.pairs - a.pairs || a.eco.localeCompare(b.eco)) }
}

/** Summary line of the single-points tab (v6 design-3 §7.3.3): distinct (library, project) pairs relied on alone,
 * split by how the project uses the library, and the libraries relied on alone by at least half their users. */
export function aloneSummary(ix: DepIndex) {
  const byKind: [number, number, number, number] = [0, 0, 0, 0]
  let pairs = 0, half = 0
  for (const [lib, rows] of ix.alone) {
    const projects = new Set(rows.map(r => r.project))
    pairs += projects.size
    const users = ix.users.get(lib)
    for (const p of projects) { const k = users?.get(p); if (k != null) byKind[k]++ }
    if (users?.size && projects.size / users.size >= 0.5) half++
  }
  return { pairs, byKind, libs: ix.alone.size, projects: ix.aloneByProject.size, half }
}
