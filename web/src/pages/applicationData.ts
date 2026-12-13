import index from './atlas-data/index.json'
import base from './aave.json'

type Project = { name: string; parent: string | null; formal: string | null }
type Repo = {
  name: string; commit: string; status: string; owners: Record<string, string>
  libs: Record<string, string>; shard?: string
}
type Reserve = {
  roles: string[]; party: string | null; feed: string | null
  base: string; expiry: string; sy: string; yt: string
  sources: { url: string; date: string; evidence: string }[]
}
export const atlas: {
  samples: Record<string, { address: string; owner: string; repo: string; lib: string; algo: string; file: string; scope: string; deployment_build: string; execution: string }>
  projects: Record<string, Project>; repos: Record<string, Repo>
  reserves: Record<string, Reserve>; catalog: Record<string, string>
  libs: Record<string, Record<string, string>>; algorithms: Record<string, string>
} = index

export const snapshot = {
  ...base,
  markets: base.markets.map(m => ({
    ...m,
    assets: m.assets.map(a => {
      const r = m.name === 'core' ? atlas.reserves[a.address] : undefined
      return {
        ...a, asset: r?.party ? atlas.projects[r.party].name : undefined,
        role: r?.roles.join(' / '), price: r?.feed ? atlas.projects[r.feed].name : undefined,
        wrapper: r?.base || ('wrapper' in a ? a.wrapper : undefined),
      }
    }),
  })),
}
export const core = snapshot.markets.find(m => m.name === 'core')!
export const hub = 'market:aave-v3:eip155:1:core'
export const protocol = 'proj:aave-v3'
export type Kind = 'project' | 'repo' | 'library' | 'primitive'
export type Item = { key: string; title: string; kind: Kind }
export const items = new Map<string, Item>()
function add(key: string, title: string, kind: Kind) {
  items.set(key, { key, title, kind })
}
add(hub, 'Aave V3 · Core', 'project')
for (const [key, p] of Object.entries(atlas.projects)) add(key, p.name, 'project')
for (const [key, r] of Object.entries(atlas.repos)) add(key, r.name, 'repo')
for (const key of Object.keys(atlas.libs)) add(key, decodeURIComponent(key.replace(/^pkg:[^/]+\//, '')), 'library')
for (const [key, name] of Object.entries(atlas.algorithms)) add(key, name, 'primitive')

export const affiliations = new Map<string, typeof core.assets>()
for (const a of core.assets) {
  const r = atlas.reserves[a.address]
  for (const id of [r.party, r.feed]) {
    if (!id) continue
    if (!affiliations.has(id)) affiliations.set(id, [])
    affiliations.get(id)!.push(a)
  }
}
export const parties = [...affiliations.keys()].sort((a,b) =>
  affiliations.get(b)!.length - affiliations.get(a)!.length || a.localeCompare(b))
export const scopes: Record<string, [string, string]> = {
  all: ['全部作用域', 'All scopes'], confirmed_non_dev: ['明确非开发', 'Non-dev only'],
  mixed: ['混合', 'Mixed'], dev_only: ['仅开发', 'Dev only'], unknown_dev_flag: ['未知', 'Unknown'],
}
export function connections(scope: string) {
  const adj = new Map<string, string[]>()
  for (const key of items.keys()) adj.set(key, [])
  function link(a: string, b: string) {
    adj.get(a)!.push(b)
    adj.get(b)!.push(a)
  }
  for (const id of [protocol, ...parties]) link(hub, id)
  for (const [id,p] of Object.entries(atlas.projects)) if (p.parent) link(id,p.parent)
  for (const [id,r] of Object.entries(atlas.repos)) {
    for (const owner of Object.keys(r.owners)) link(owner,id)
    for (const [lib,s] of Object.entries(r.libs)) if (scope === 'all' || scope === s) link(id,lib)
  }
  for (const [lib,algos] of Object.entries(atlas.libs)) {
    if (scope !== 'all' && !adj.get(lib)!.length) continue
    for (const algo of Object.keys(algos)) link(lib,algo)
  }
  return adj
}
