// Turn atlas.json and project shards into ring graphs for GraphCanvas.
import { componentEvidence, componentLabel, EV, type EvidenceKey, type Indexed, type ProjectDetail } from '../data'
import type { Palette } from '../theme'
import type { CanvasGraph } from './GraphCanvas'
import { familySectors } from './layout'
import { SHAPE } from './renderer'

export interface Atlas { nodes: [number, string, string, number, string, string | null][]; links: number[] }
// atlas.json link kinds: 0 library->primitive, 1 project->library, 2 non-production project->library,
// 3 claim, 4 source, 5 on-chain, 6 path rule (project->primitive), 7 primitive->family, 8 remote search.
export const LINK_EV: EvidenceKey[] = ['dep', 'dep', 'depNonprod', 'claim', 'source', 'onchain', 'path', 'source', 'search']
export const NODE_TYPE = ['family', 'primitive', 'library', 'project'] as const
export type AtlasType = (typeof NODE_TYPE)[number]
type GNode = CanvasGraph['nodes'][number]

export interface AtlasGraph extends CanvasGraph {
  meta: { type: AtlasType; id: string; group: string; extra: string | null; weight: number }[]
  linkKind: number[]
  linkIndex: number[][]
}

export const ATLAS_RADII = [190, 600, 1120, 1720]

export function atlasGraph(a: Atlas, pal: Palette, ringLabels: string[], familyLabel: (id: string) => string = (id) => id): AtlasGraph {
  const families = a.nodes.filter((n) => n[0] === 0).map((n) => n[1])
  // Sector width grows with sqrt(primitive count), so small families are not left with empty arcs.
  const sectors = familySectors(families.map((f) => a.nodes.filter((n) => n[0] === 1 && n[4] === f).length))
  const famIndex = new Map(families.map((f, i) => [f, i]))
  const seen = new Map<string, number>()
  const nodes: GNode[] = a.nodes.map(([type, , label, weight, group, extra]) => {
    const w = Math.max(0, weight)
    switch (type) {
      case 0: {
        const c = pal.family(group)
        return { label: familyLabel(group), band: 0, sector: famIndex.has(group) ? sectors.center[famIndex.get(group)!] : undefined, size: 26 + Math.min(22, Math.sqrt(w) * 0.45), shape: SHAPE.ring, fill: c, rim: c, labelPriority: 3 }
      }
      case 1: {
        const k = seen.get(group) ?? 0
        seen.set(group, k + 1)
        const f = famIndex.get(group)
        const sector = f === undefined ? 0 : sectors.seed(f, k)
        return { label, band: 1, sector, size: 6 + Math.sqrt(w) * 1.7, shape: SHAPE.halo, fill: pal.family(group), rim: pal.q[extra ?? 'unknown'], labelPriority: 1.6 }
      }
      case 2:
        return { label, band: 2, size: 3 + Math.sqrt(w) * 1.9, shape: SHAPE.dot, fill: pal.family(group), rim: pal.family(group), labelPriority: 0.9 }
      default: {
        const c = pal.category(group)
        return { label, band: 3, size: 6 + Math.sqrt(w) * 2.1, shape: SHAPE.outline, fill: c, rim: c, labelPriority: 1.3 }
      }
    }
  })
  const links: CanvasGraph['links'] = []
  const linkKind: number[] = []
  const linkIndex: number[][] = a.nodes.map(() => [])
  for (let i = 0; i < a.links.length; i += 3) {
    const s = a.links[i], t = a.links[i + 1], kind = a.links[i + 2]
    const color = kind === 0 || kind === 7 ? pal.family(a.nodes[t][4]) : pal.ev[LINK_EV[kind]]
    const alpha = kind === 1 ? 0.07 : kind === 2 ? 0.035 : kind === 0 ? 0.2 : kind === 7 ? 0.4 : kind === 4 ? 0.12 : 0.32
    linkIndex[s].push(links.length); linkIndex[t].push(links.length)
    links.push({ s, t, color, alpha: pal.dark ? alpha * 0.45 : alpha * 0.55 })
    linkKind.push(kind)
  }
  return {
    nodes, links, linkKind, linkIndex,
    rings: ATLAS_RADII.map((radius, i) => ({ radius, label: ringLabels[i] })),
    meta: a.nodes.map(([type, id, , weight, group, extra]) => ({ type: NODE_TYPE[type], id, group, extra, weight })),
  }
}

/** A node, its direct neighbours, and one further hop towards the centre (project -> library -> primitive -> family). */
export function neighbourhood(g: AtlasGraph, i: number, visible: (li: number) => boolean) {
  const nodes = new Set([i]), links: number[] = []
  const other = (li: number, n: number) => (g.links[li].s === n ? g.links[li].t : g.links[li].s)
  for (const li of g.linkIndex[i]) if (visible(li)) { links.push(li); nodes.add(other(li, i)) }
  for (const n of [...nodes]) {
    if (n === i || g.nodes[n].band >= g.nodes[i].band) continue
    for (const li of g.linkIndex[n]) {
      const o = other(li, n)
      if (visible(li) && g.nodes[o].band < g.nodes[n].band) { links.push(li); nodes.add(o) }
    }
  }
  return { nodes, links }
}

export interface ProjectRef { type: 'project' | 'repo' | 'target' | 'component' | 'primitive' | 'family'; id: string; data?: unknown }

/** Radial topology of one project: project in the centre, then sources, components, primitives, families. */
export function projectGraph(idx: Indexed, d: ProjectDetail, pal: Palette, labels: string[], nonprod: boolean): CanvasGraph & { refs: ProjectRef[] } {
  const nodes: GNode[] = [], links: CanvasGraph['links'] = [], refs: ProjectRef[] = []
  const at = new Map<string, number>()
  const add = (key: string, n: GNode, ref: ProjectRef) => {
    const hit = at.get(key)
    if (hit !== undefined) return hit
    at.set(key, nodes.length); nodes.push(n); refs.push(ref)
    return nodes.length - 1
  }
  const link = (s: number, t: number, ev: EvidenceKey, alpha: number) => links.push({ s, t, color: pal.ev[ev], alpha })
  const cat = pal.category(d.project.category)
  const root = add('p', { label: d.project.name, band: 0, size: 34, shape: SHAPE.outline, fill: cat, rim: cat, labelPriority: 4 }, { type: 'project', id: d.project.project_id })
  for (const r of d.repos) {
    const i = add(`r:${r.id}`, { label: r.url.replace('https://github.com/', ''), band: 1, size: 10, shape: SHAPE.outline, fill: pal.text3, rim: pal.text2, labelPriority: 2.4 }, { type: 'repo', id: r.id, data: r })
    link(root, i, 'path', 0.6)
  }
  for (const o of d.onchain) {
    const i = add(`t:${o.target_id}`, { label: o.target_id.split('/')[1], band: 1, size: 10, shape: SHAPE.outline, fill: pal.ev.onchain, rim: pal.ev.onchain, labelPriority: 2.4 }, { type: 'target', id: o.target_id, data: o })
    link(root, i, 'onchain', 0.6)
  }
  const used = new Set<string>()
  const prim = (a: string) => {
    const al = idx.algoById.get(a)!
    return add(`a:${a}`, { label: al.name, band: 3, size: 9 + Math.min(8, Math.sqrt(al.projects)), shape: SHAPE.halo, fill: pal.family(al.family), rim: pal.q[al.quantum], labelPriority: 2 }, { type: 'primitive', id: a })
  }
  for (const c of d.components) {
    if (c.kind === 'library' && !c.production && !nonprod) continue
    const ev = componentEvidence(c)
    const ci = add(`k:${c.kind}:${c.id}`, { label: componentLabel(c).name, band: 2, size: 4 + Math.sqrt(c.algos.length) * 2.4, shape: SHAPE.dot, fill: pal.ev[ev], rim: pal.ev[ev], labelPriority: 1 }, { type: 'component', id: c.id, data: c })
    const sources = c.kind === 'onchain' ? c.targets.map((t) => `t:${t}`) : c.repos.map((r) => `r:${r}`)
    for (const s of sources) if (at.has(s)) link(at.get(s)!, ci, ev, 0.3)
    for (const a of c.algos) if (idx.algoById.has(a)) { used.add(a); link(ci, prim(a), ev, 0.35) }
  }
  for (const [a, m] of Object.entries(d.primitives)) {
    if (used.has(a) || !idx.algoById.has(a) || !(m & (EV.claim | EV.source | EV.onchain | EV.path | EV.dep | EV.search))) continue
    used.add(a)
    link(root, prim(a), m & EV.claim ? 'claim' : 'source', 0.5)
  }
  for (const a of used) {
    const al = idx.algoById.get(a)!
    const c = pal.family(al.family)
    link(at.get(`a:${a}`)!, add(`f:${al.family}`, { label: al.family, band: 4, size: 22, shape: SHAPE.ring, fill: c, rim: c, labelPriority: 3 }, { type: 'family', id: al.family }), 'source', 0.4)
  }
  return { nodes, links, refs, rings: [0, 260, 560, 880, 1140].map((radius, i) => ({ radius, label: labels[i] })) }
}
