/// <reference lib="webworker" />
// Polar ring layout. Each node sits on its ring; its angle comes from a seed (family sector) or
// the weighted circular mean of its neighbours on inner rings. Overlaps are removed by relaxing
// angles along each ring, and crowded rings are split into concentric lanes. The relaxation is
// streamed frame by frame so nodes visibly settle into place.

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

self.onmessage = (e: MessageEvent<LayoutInput>) => {
  const { ring, radius, sector, links, radii } = e.data
  const n = ring.length
  const rings = Math.max(...ring) + 1
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (let i = 0; i < links.length; i += 2) { adj[links[i]].push(links[i + 1]); adj[links[i + 1]].push(links[i]) }

  // 1. target angles, inside out
  const target = new Float64Array(n).fill(NaN)
  for (let r = 0; r < rings; r++) {
    const members = [...Array(n).keys()].filter((i) => ring[i] === r)
    members.forEach((i, k) => {
      if (!Number.isNaN(sector[i])) { target[i] = sector[i]; return }
      let sx = 0, sy = 0
      for (const j of adj[i]) if (ring[j] < r && !Number.isNaN(target[j])) { const w = 1 + radius[j] * 0.05; sx += Math.cos(target[j]) * w; sy += Math.sin(target[j]) * w }
      if (!sx && !sy) for (const j of adj[i]) if (ring[j] > r) { /* outer-only nodes are placed in a second pass */ }
      target[i] = sx || sy ? Math.atan2(sy, sx) : (k / Math.max(1, members.length)) * TAU
    })
  }
  // Nodes whose only neighbours are outside them take the mean of those.
  for (let i = 0; i < n; i++) {
    if (!Number.isNaN(sector[i])) continue
    if (adj[i].some((j) => ring[j] < ring[i])) continue
    let sx = 0, sy = 0
    for (const j of adj[i]) { sx += Math.cos(target[j]); sy += Math.sin(target[j]) }
    if (sx || sy) target[i] = Math.atan2(sy, sx)
  }

  // Spread each ring over the whole circle while keeping neighbour order, so dense sectors open up.
  for (let r = 0; r < rings; r++) {
    const ids = [...Array(n).keys()].filter((i) => ring[i] === r && Number.isNaN(sector[i]))
    if (ids.length < 8) continue
    ids.sort((a, b) => wrap(target[a]) - wrap(target[b]))
    let sx = 0, sy = 0
    ids.forEach((i, k) => { const d = wrap(target[i]) - (k + 0.5) / ids.length * TAU; sx += Math.cos(d); sy += Math.sin(d) })
    const offset = Math.atan2(sy, sx)
    ids.forEach((i, k) => {
      const eq = (k + 0.5) / ids.length * TAU + offset
      let d = eq - target[i]
      d = Math.atan2(Math.sin(d), Math.cos(d))
      target[i] = target[i] + d * 0.7
    })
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
  const ticks = e.data.ticks ?? 140
  const out = new Float32Array(n * 2)
  const emit = (t: number, done: boolean) => {
    // Ease nodes outwards from the centre over the first frames for an entrance animation.
    const grow = Math.min(1, 0.25 + t / 40)
    const ease = 1 - Math.pow(1 - grow, 3)
    for (let i = 0; i < n; i++) { out[i * 2] = Math.cos(angle[i]) * laneR[i] * ease; out[i * 2 + 1] = Math.sin(angle[i]) * laneR[i] * ease }
    const copy = out.slice()
    ;(self as unknown as Worker).postMessage({ positions: copy, done, progress: (t + 1) / ticks }, [copy.buffer])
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
    if (t % 3 === 2 || t === ticks - 1) emit(t, t === ticks - 1)
  }
}
