import type { Indexed } from '../data.ts'
import { topSinglePoints } from '../lib/rollups.ts'
import type { Atlas, AtlasGraph } from './atlas.ts'
import { labelWidth } from './labels.ts'

const landmarks = ['ethereum', 'solana', 'bitcoin', 'arbitrum', 'base', 'metamask', 'ledger', 'uniswap-v3',
  'aave-v3', 'axelar', 'layerzero-v2', 'risc-zero', 'arkworks', 'sui', 'scroll']

/** Filter before constructing any renderer objects. Keep true production edges, including direct project evidence. */
export function featuredAtlas(atlas: Atlas, idx: Indexed, compact: boolean) {
  const { nodes, links } = atlas
  const edges: number[][] = []
  const outgoing = nodes.map(() => [] as number[])
  for (let j = 0; j < links.length; j += 3) {
    const s = links[j], t = links[j + 1], k = links[j + 2]
    if (k === 2 || outgoing[s].includes(t)) continue
    outgoing[s].push(t)
    edges.push([s, t, k])
  }
  const ranked = (band: number) => nodes.map((_, i) => i).filter(i => nodes[i][0] === band)
    .sort((a, b) => nodes[b][3] - nodes[a][3] || nodes[a][1].localeCompare(nodes[b][1]))
  const families = ranked(0).slice(0, compact ? 4 : 6)
  const primitives = ranked(1).filter(i => outgoing[i].some(f => families.includes(f)))
  const selected = new Set<number>()
  for (const f of families) {
    const first = primitives.find(i => outgoing[i].includes(f))
    if (first !== undefined) selected.add(first)
  }
  const libraries = new Map(ranked(2).map(i => [nodes[i][1], i]))
  const sp = topSinglePoints(idx, idx.summary.single_points.length).flatMap(row => {
    const i = libraries.get(row.lib)
    if (i === undefined) return []
    const primitive = primitives.find(p => outgoing[i].includes(p))
    return primitive === undefined ? [] : [{ ...row, i, primitive }]
  }).slice(0, compact ? 6 : 12)
  for (const row of sp) selected.add(row.primitive)
  for (const p of primitives) {
    if (selected.size >= (compact ? 9 : 16)) break
    selected.add(p)
  }
  for (const row of sp) selected.add(row.i)
  const candidates = ranked(3).filter(i => outgoing[i].some(t => selected.has(t)))
  const projects = new Set<number>()
  // Give each featured library a real single-point user where available, then fill across sectors.
  for (const row of sp) {
    const user = candidates.find(i => row.projects.includes(nodes[i][1]) && outgoing[i].includes(row.i))
    if (user !== undefined) projects.add(user)
  }
  for (const id of landmarks) {
    const i = candidates.find(i => nodes[i][1] === id)
    if (i !== undefined) projects.add(i)
  }
  const projectLimit = compact ? 11 : 20
  const ids = [...families, ...selected, ...[...new Set([...projects, ...candidates])].slice(0, projectLimit)]
  const remap = new Map(ids.map((id, i) => [id, i]))
  const subset: Atlas = {
    nodes: ids.map(i => nodes[i]),
    links: edges.flatMap(([s, t, k]) => remap.has(s) && remap.has(t) ? [remap.get(s)!, remap.get(t)!, k] : []),
  }
  return subset
}

// Follow each direction separately. Crossing a shared dependency must not pick up unrelated siblings.
export function trace(g: Pick<AtlasGraph, 'links' | 'linkIndex'>, starts: number[]) {
  const nodes = new Set(starts), links = new Set<number>()
  for (const side of ['s', 't'] as const) {
    const queue = new Set(starts)
    for (const i of queue) for (const li of g.linkIndex[i]) {
      const edge = g.links[li]
      if (edge[side] !== i) continue
      const next = side === 's' ? edge.t : edge.s
      queue.add(next)
      nodes.add(next)
      links.add(li)
    }
  }
  return { nodes, links: [...links] }
}

export const orbits = [0.23, 0.51, 0.76, 1]

/** Place each layer near its dependencies, then spread it evenly along its orbit. */
export function orbitLayout(g: AtlasGraph, width: number, height: number) {
  const compact = width < 650
  const rx = width / 2 - (compact ? 23 : 78), ry = height / 2 - (compact ? 18 : 26)
  const positions = new Float32Array(g.nodes.length * 2)
  const angles = new Map<number, number>()
  const points = g.nodes.map(({ label, band, size }) => ({
    x: 0, y: 0, size, band, label: band === 2 ? label.split('/').pop()! : label, show: false, above: false,
  }))
  const names = points.map(p => p.label)
  points.forEach((p, i) => {
    if (p.band === 2 && names.indexOf(p.label) !== names.lastIndexOf(p.label)) {
      p.label = g.nodes[i].label.split('/').slice(-2).join('/')
    }
  })
  orbits.forEach((scale, band) => {
    const layer = points.flatMap((point, i) => point.band === band ? [i] : [])
    const parent = (i: number) => {
      const targets = g.linkIndex[i].map(li => g.links[li].t).filter(t => angles.has(t))
      return angles.get(targets[0]) ?? 0
    }
    layer.sort((a, b) => parent(a) - parent(b))
    layer.forEach((i, j) => {
      const angle = (j + (band % 2 ? 0.5 : 0)) / layer.length * Math.PI * 2
      angles.set(i, angle)
      const x = Math.cos(angle) * rx * scale, y = Math.sin(angle) * ry * scale
      positions[2 * i] = x
      positions[2 * i + 1] = -y
      points[i].x = x + width / 2
      points[i].y = y + height / 2
    })
  })
  // A label must clear every hit target as well as previously placed text.
  const boxes = points.map(({ x, y, size }) => [x - size - 3, y - size - 3, x + size + 3, y + size + 3])
  for (const p of points) {
    const half = labelWidth(p.label) / 2 + 5
    if (p.x < half || p.x + half > width) continue
    for (const top of [p.y + p.size + 4, p.y - p.size - 20]) {
      if (top < 0 || top + 16 > height) continue
      if (boxes.some(([l, t, r, b]) => p.x + half > l && p.x - half < r && top < b && top + 18 > t)) continue
      p.show = true
      p.above = top < p.y
      boxes.push([p.x - half, top, p.x + half, top + 18])
      break
    }
  }
  return { positions, points, rx, ry }
}
