import { libName, type Algorithm, type Library, type LibVersions, type SinglePoint } from '../data.ts'

export const tracks = ['L1', 'L2', 'Wallet', 'Bridge', 'DeFi', 'ZK', 'Privacy', 'Other'] as const
export function trackFor(category: string) {
  return tracks.find(track => track === category) ?? 'Other'
}

// The summary is capped at 50. The version index also includes single points with no version.
export function singlePointIndex(summary: SinglePoint[], versions?: LibVersions) {
  const index = new Map(summary.map(s => [s.lib, new Set(s.projects)]))
  for (const [lib, users] of Object.entries(versions ?? {})) {
    for (const [project, entry] of Object.entries(users)) {
      if (!entry.alone) continue
      if (!index.has(lib)) index.set(lib, new Set())
      index.get(lib)!.add(project)
    }
  }
  return index
}

export function shortName(id: string) {
  const path = libName(id)
  const parts = path.split('/')
  return parts.slice(/^v\d+$/.test(parts.at(-1)!) ? -2 : -1).join('/') || path
}

export function libraryMatches(l: Library, needle: string, algorithms: Map<string, Algorithm>) {
  return !needle || [l.id, l.name, libName(l.id), ...l.algos, ...l.algos.map(id => algorithms.get(id)?.name ?? '')]
    .some(value => value.toLowerCase().includes(needle))
}

export function isWatched(a: Algorithm) {
  return a.ai_math_status === 'parameter_sensitive' || a.ai_math_status === 'exploratory_watch'
}

export function familyDistribution(algos: Algorithm[]) {
  const groups = new Map<string, { family: string; total: number; counts: Record<Algorithm['quantum'], number> }>()
  for (const a of algos) {
    const group = groups.get(a.family) ?? { family: a.family, total: 0,
      counts: { vulnerable_shor: 0, vulnerable_grover: 0, quantum_safe: 0, unknown: 0 } }
    group.total++
    group.counts[a.quantum]++
    groups.set(a.family, group)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
}
