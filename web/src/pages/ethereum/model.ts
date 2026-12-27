// Shared state of the Ethereum section (v6 design-2 §5.4).
import type { Indexed, Library } from '../../data'
import {
  groupOf, groupStats, projectConcerns, type EthConcern, type EthGroup, type EthPost, type Ethereum, type GroupStat,
} from '../../lib/ethereum'

export interface Model {
  idx: Indexed
  eth: Ethereum
  libById: Map<string, Library>
  group: Map<string, EthGroup>
  groupOf: Map<string, string>
  concern: Map<string, EthConcern>
  post: Map<string, EthPost>
  /** project -> section concerns touching it */
  touched: Map<string, string[]>
  stats: Map<string, GroupStat>
}

export function buildModel(idx: Indexed, eth: Ethereum, libs: Library[]): Model {
  if (eth.version !== 1) throw new Error('ethereum.json: unsupported version')
  return {
    idx, eth, libById: new Map(libs.map(l => [l.id, l])),
    group: new Map(eth.groups.map(g => [g.id, g])), groupOf: groupOf(eth),
    concern: new Map(eth.concerns.map(c => [c.id, c])), post: new Map(eth.posts.map(p => [p.id, p])),
    touched: projectConcerns(eth), stats: new Map(groupStats(eth, idx).map(s => [s.id, s])),
  }
}

/** Ids in ethereum.json that summary.json does not know (stale cache across files). */
export function missingProjects(m: Model) {
  const ids = new Set<string>()
  for (const g of m.eth.groups) for (const [p] of g.members) if (!m.idx.projectById.has(p)) ids.add(p)
  return ids.size
}
