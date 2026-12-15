// Polar ring layout. Each node sits on its ring; its angle comes from a seed (family sector) or
// the weighted circular mean of its neighbours on inner rings, and unseeded rings are then spread
// evenly round the whole circle. Overlaps are removed by relaxing angles along each ring, and
// crowded rings are split into concentric lanes. The relaxation is
// streamed frame by frame through onFrame so nodes visibly settle into place.
// Pure module without imports, so node:test can load it directly.
export interface LayoutInput {
  ring: Uint8Array        // ring index per node
  radius: Float32Array    // node radius (world units)
  sector: Float32Array    // fixed seed angle per node, NaN to derive from links
  links: Uint32Array      // flat [s, t, s, t, ...]
  radii: number[]         // ring radius per ring index
  ticks?: number
}
const TAU = Math.PI * 2
const wrap = (a: number) => ((a % TAU) + TAU) % TAU
/** Runs the layout and returns the final positions [x0, y0, x1, y1, ...]; intermediate frames go to onFrame. */
export function layoutRings(input: LayoutInput, onFrame?: (positions: Float32Array, progress: number) => void): Float32Array {
  const { ring, radius, sector, links, radii } = input
  const n = ring.length
  const rings = Math.max(...ring) + 1
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (let i = 0; i < links.length; i += 2) { adj[links[i]].push(links[i + 1]); adj[links[i + 1]].push(links[i]) }
  // 1. target angles, ring by ring from the inside out, so each ring sees the final angles of the
  // rings inside it. Nodes on rings of radius < 2 (the project root) have no direction and do not
  // take part in the circular means.
  const target = new Float64Array(n).fill(NaN)
  for (let r = 0; r < rings; r++) {
    const members = [...Array(n).keys()].filter((i) => ring[i] === r)
    const pending: number[] = []
    for (const i of members) {
      if (!Number.isNaN(sector[i])) { target[i] = sector[i]; continue }
      let sx = 0, sy = 0
      for (const j of adj[i]) if (ring[j] < r && radii[ring[j]] >= 2 && !Number.isNaN(target[j])) { const w = 1 + radius[j] * 0.05; sx += Math.cos(target[j]) * w; sy += Math.sin(target[j]) * w }
      if (Math.hypot(sx, sy) > 1e-9) target[i] = Math.atan2(sy, sx)
      else pending.push(i)
    }
    // Nodes without a directed inner neighbour are spaced evenly round the circle.
    pending.forEach((i, k) => { target[i] = (k / pending.length) * TAU })
    // Spread the unseeded nodes over the whole circle in target order: equal slots for small rings,
    // radius-weighted slots from 12 nodes on, rotated to stay as close as possible to the targets.
    if (radii[r] < 2) continue
    const ids = members.filter((i) => Number.isNaN(sector[i]))
    if (ids.length < 2) continue
    ids.sort((a, b) => wrap(target[a]) - wrap(target[b]) || a - b)
    const w = ids.length < 12 ? ids.map(() => 1) : ids.map((i) => radius[i])
    const total = w.reduce((sum, x) => sum + x, 0)
    let acc = 0
    const slot = w.map((x) => { const c = ((acc + x / 2) / total) * TAU; acc += x; return c })
    let sx = 0, sy = 0
    ids.forEach((i, k) => { const d = wrap(target[i]) - slot[k]; sx += Math.cos(d); sy += Math.sin(d) })
    const offset = Math.atan2(sy, sx)
    ids.forEach((i, k) => { target[i] = wrap(slot[k] + offset) })
  }
  // 2. lanes per ring and angular relaxation
  const angle = Float64Array.from(target, (a) => wrap(a))
  const laneR = new Float64Array(n)
  const groups: { R: number; ids: number[] }[] = []
  for (let r = 0; r < rings; r++) {
    const ids = [...Array(n).keys()].filter((i) => ring[i] === r).sort((a, b) => angle[a] - angle[b])
    if (!ids.length) continue
    const R = Math.max(radii[r], 1)
    const need = ids.reduce((s, i) => s + 2 * radius[i] + 4, 0)
    const lanes = R < 2 ? 1 : Math.max(1, Math.ceil(need / (TAU * R * 0.82)))
    const gap = Math.max(...ids.map((i) => radius[i])) * 2 + 10
    for (let l = 0; l < lanes; l++) {
      const laneIds = ids.filter((_, k) => k % lanes === l)
      const lr = R + (l - (lanes - 1) / 2) * gap
      laneIds.forEach((i) => { laneR[i] = lr })
      groups.push({ R: lr, ids: laneIds })
    }
  }
  const ticks = input.ticks ?? 140
  const out = new Float32Array(n * 2)
  const frame = (t: number) => {
    // Ease nodes outwards from the centre over the first frames for an entrance animation.
    const grow = Math.min(1, 0.25 + t / 40)
    const ease = 1 - Math.pow(1 - grow, 3)
    for (let i = 0; i < n; i++) { out[i * 2] = Math.cos(angle[i]) * laneR[i] * ease; out[i * 2 + 1] = Math.sin(angle[i]) * laneR[i] * ease }
    return out.slice()
  }
  for (let t = 0; t < ticks; t++) {
    for (const g of groups) {
      const ids = g.ids
      if (ids.length < 2 || g.R < 2) continue
      ids.sort((a, b) => angle[a] - angle[b])
      // spring back towards the target angle
      for (const i of ids) {
        let d = target[i] - angle[i]
        d = Math.atan2(Math.sin(d), Math.cos(d))
        angle[i] = wrap(angle[i] + d * 0.04)
      }
      // separate neighbours along the arc (including the wrap-around pair)
      for (let k = 0; k < ids.length; k++) {
        const a = ids[k], b = ids[(k + 1) % ids.length]
        let d = angle[b] - angle[a]
        if (k === ids.length - 1) d += TAU
        const min = (radius[a] + radius[b] + 4) / g.R
        if (d < min) {
          const push = (min - d) / 2
          angle[a] = wrap(angle[a] - push * 0.9); angle[b] = wrap(angle[b] + push * 0.9)
        }
      }
    }
    if (onFrame && t % 3 === 2 && t < ticks - 1) onFrame(frame(t), (t + 1) / ticks)
  }
  return frame(Math.max(0, ticks - 1))
}
/**
 * Atlas family sectors: width proportional to sqrt(max(1, primitive count)), laid out in input
 * order starting at -π/2. seed(f, k) is the angle of the k-th primitive of family f, spread evenly
 * over 90% of the sector.
 */
export function familySectors(counts: number[]) {
  const weight = counts.map((c) => Math.sqrt(Math.max(1, c)))
  const total = weight.reduce((s, x) => s + x, 0) || 1
  const center: number[] = [], width: number[] = []
  let acc = 0
  for (const w of weight) {
    const span = (w / total) * TAU
    center.push(acc + span / 2 - Math.PI / 2); width.push(span)
    acc += span
  }
  const seed = (f: number, k: number) => center[f] + ((k + 0.5) / Math.max(1, counts[f]) - 0.5) * width[f] * 0.9
  return { center, width, seed }
}
