// Ring coverage tests for layoutRings (design §3.4, AC-1/AC-2). Run with `npm run test:unit`.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import zlib from 'node:zlib'
import { familySectors, layoutRings, type LayoutInput } from './layout.ts'
const TAU = Math.PI * 2, DEG = 180 / Math.PI
interface Fixture { ring: number[]; radius: number[]; sector: (number | null)[]; links: number[]; radii: number[]; ticks?: number }
const toInput = (f: Fixture): LayoutInput => ({
  ring: Uint8Array.from(f.ring),
  radius: Float32Array.from(f.radius),
  sector: Float32Array.from(f.sector, (x) => (x === null ? NaN : x)),
  links: Uint32Array.from(f.links),
  radii: f.radii,
  ticks: f.ticks,
})
const fixture = (name: string): LayoutInput => {
  const raw = fs.readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url))
  return toInput(JSON.parse((name.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8')))
}
/** Synthetic project graph: root, then one ring per entry of sizes; ring r+1 nodes link to ring r nodes. */
function synthetic(sizes: number[], radius: (ring: number, k: number) => number = () => 9): LayoutInput {
  const ring = [0], rad = [34], links: number[] = []
  let prev = [0]
  sizes.forEach((m, r) => {
    const cur: number[] = []
    for (let k = 0; k < m; k++) {
      const i = ring.length
      ring.push(r + 1); rad.push(radius(r + 1, k)); cur.push(i)
      links.push(prev[k % prev.length], i)
      if (prev.length > 1) links.push(prev[(k * 7 + 3) % prev.length], i)
    }
    prev = cur
  })
  return toInput({ ring, radius: rad, sector: ring.map(() => null), links, radii: [0, 260, 560, 880, 1140].slice(0, sizes.length + 1) })
}
/** AC-1 rules; returns the list of violations so a failure shows every ring at once. */
function coverage(inp: LayoutInput, pos: Float32Array, kind: 'project' | 'atlas'): string[] {
  const fails: string[] = []
  if (!pos.every(Number.isFinite)) fails.push('non-finite output')
  const rings = Math.max(...inp.ring) + 1
  for (let r = 0; r < rings; r++) {
    if (inp.radii[r] < 2) continue
    const ids = [...inp.ring.keys()].filter((i) => inp.ring[i] === r)
    const n = ids.length
    if (n < 2) continue
    const seeded = ids.every((i) => !Number.isNaN(inp.sector[i]))
    const ang = ids.map((i) => ((Math.atan2(pos[i * 2 + 1], pos[i * 2]) % TAU) + TAU) % TAU).sort((a, b) => a - b)
    let gap = 0
    for (let k = 0; k < n; k++) gap = Math.max(gap, (ang[(k + 1) % n] - ang[k] + TAU) % TAU)
    const bins = new Array(12).fill(0)
    for (const a of ang) bins[Math.floor((a / TAU) * 12) % 12]++
    let bound: number
    if (kind === 'atlas') bound = !seeded ? 30 : r === 0 ? 60 : 45
    else bound = n >= 12 ? 60 : 360 / n + 11.5
    if (gap * DEG > bound + 1e-9) fails.push(`ring${r} n=${n} max gap ${(gap * DEG).toFixed(1)}° > ${bound.toFixed(1)}° bins=[${bins}]`)
    const min = !seeded && n >= 24 ? (0.4 * n) / 12 : kind === 'atlas' && seeded && r === 1 ? (0.3 * n) / 12 : null
    if (min !== null && Math.min(...bins) < min) fails.push(`ring${r} n=${n} sparsest 30° bin ${Math.min(...bins)} < ${min.toFixed(1)} bins=[${bins}]`)
  }
  return fails
}
const cases: [string, () => LayoutInput, 'project' | 'atlas'][] = [
  ['ethereum project graph', () => fixture('ethereum-input.json'), 'project'],
  ['four-meme project graph', () => fixture('four-meme-input.json'), 'project'],
  ['atlas', () => fixture('atlas-input.json.gz'), 'atlas'],
  ['synthetic root→4→30→15→5', () => synthetic([4, 30, 15, 5]), 'project'],
  ['three-node ring sized 9/17/17', () => synthetic([3], (_, k) => [9, 17, 17][k]), 'project'],
  ['two-node ring', () => synthetic([2]), 'project'],
  ['mixed-size five-node ring', () => synthetic([5], (_, k) => [12, 9, 17, 9, 9][k]), 'project'],
]
for (const [name, make, kind] of cases) {
  test(`${name}: every ring is covered`, () => {
    const inp = make()
    assert.deepEqual(coverage(inp, layoutRings(inp), kind), [])
  })
  test(`${name}: two runs are bit-identical`, () => {
    const inp = make()
    assert.deepEqual(layoutRings(inp), layoutRings(inp))
  })
}
test('onFrame receives finite intermediate frames with rising progress', () => {
  const inp = synthetic([4, 30])
  const seen: number[] = []
  layoutRings(inp, (p, progress) => { assert.ok(p.every(Number.isFinite)); seen.push(progress) })
  assert.ok(seen.length > 0)
  assert.ok(seen.every((p, i) => p > 0 && p < 1 && (i === 0 || p > seen[i - 1])))
})
test('familySectors: widths follow sqrt(count), cover the circle and start at -π/2', () => {
  const s = familySectors([36, 2, 0, 9])
  assert.ok(Math.abs(s.width.reduce((a, b) => a + b, 0) - TAU) < 1e-9)
  assert.ok(Math.abs(s.width[0] / s.width[3] - 2) < 1e-9)
  assert.ok(Math.abs(s.width[1] / s.width[2] - Math.SQRT2) < 1e-9)
  assert.ok(Math.abs(s.center[0] - s.width[0] / 2 + Math.PI / 2) < 1e-9)
  const seeds = Array.from({ length: 9 }, (_, k) => s.seed(3, k))
  assert.ok(Math.abs(seeds[4] - s.center[3]) < 1e-9)
  assert.ok(Math.abs(seeds[8] - seeds[0] - (8 / 9) * s.width[3] * 0.9) < 1e-9)
})
