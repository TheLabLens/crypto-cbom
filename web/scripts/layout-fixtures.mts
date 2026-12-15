// Writes the layout inputs used by src/graph/layout.test.ts from the exported site data.
// Run from web/ after `cbom export site`:
//   node --experimental-strip-types scripts/layout-fixtures.mts
// The ring assignment, node sizes and seeds mirror atlasGraph and projectGraph in src/graph/atlas.ts
// (non-production dependencies hidden, as on first page load). NaN sectors are stored as null.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { familySectors } from '../src/graph/layout.ts'
const DATA = path.resolve(import.meta.dirname, '../public/data')
const OUT = path.resolve(import.meta.dirname, '../src/graph/__fixtures__')
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'))
interface Fixture { ring: number[]; radius: number[]; sector: (number | null)[]; links: number[]; radii: number[]; ticks?: number }
const round = (x: number) => Math.fround(x)
function atlas(): Fixture {
  const a = read('atlas.json') as { nodes: [number, string, string, number, string, string | null][]; links: number[] }
  const families = a.nodes.filter((n) => n[0] === 0).map((n) => n[1])
  const counts = families.map((f) => a.nodes.filter((n) => n[0] === 1 && n[4] === f).length)
  const sectors = familySectors(counts)
  const fam = new Map(families.map((f, i) => [f, i]))
  const seen = new Map<string, number>()
  const fx: Fixture = { ring: [], radius: [], sector: [], links: [], radii: [190, 600, 1120, 1720] }
  for (const [type, , , weight, group] of a.nodes) {
    const w = Math.max(0, weight), f = fam.get(group)
    fx.ring.push(type)
    fx.radius.push(round(type === 0 ? 26 + Math.min(22, Math.sqrt(w) * 0.45) : type === 1 ? 6 + Math.sqrt(w) * 1.7 : type === 2 ? 3 + Math.sqrt(w) * 1.9 : 6 + Math.sqrt(w) * 2.1))
    if (type === 0) fx.sector.push(f === undefined ? null : round(sectors.center[f]))
    else if (type === 1) {
      const k = seen.get(group) ?? 0
      seen.set(group, k + 1)
      fx.sector.push(f === undefined ? round(0) : round(sectors.seed(f, k)))
    } else fx.sector.push(null)
  }
  for (let i = 0; i < a.links.length; i += 3) fx.links.push(a.links[i], a.links[i + 1])
  return fx
}
const EV = { claim: 1, dep: 2, depNonprod: 4, path: 8, source: 16, onchain: 32, search: 64 }
function project(id: string): Fixture {
  const algos = new Map<string, { family: string; projects: number }>(read('summary.json').algorithms.map((x: { id: string }) => [x.id, x]))
  const d = read(`project/${id}.json`)
  const fx: Fixture = { ring: [], radius: [], sector: [], links: [], radii: [0, 260, 560, 880, 1140], ticks: 220 } // Project.tsx passes ticks={220}
  const at = new Map<string, number>()
  const add = (key: string, band: number, size: number) => {
    const hit = at.get(key)
    if (hit !== undefined) return hit
    at.set(key, fx.ring.length); fx.ring.push(band); fx.radius.push(round(size)); fx.sector.push(null)
    return fx.ring.length - 1
  }
  const link = (s: number, t: number) => fx.links.push(s, t)
  const root = add('p', 0, 34)
  for (const r of d.repos) link(root, add(`r:${r.id}`, 1, 10))
  for (const o of d.onchain) link(root, add(`t:${o.target_id}`, 1, 10))
  const used = new Set<string>()
  const prim = (a: string) => add(`a:${a}`, 3, 9 + Math.min(8, Math.sqrt(algos.get(a)!.projects)))
  for (const c of d.components) {
    if (c.kind === 'library' && !c.production) continue
    const ci = add(`k:${c.kind}:${c.id}`, 2, 4 + Math.sqrt(c.algos.length) * 2.4)
    const sources: string[] = c.kind === 'onchain' ? c.targets.map((t: string) => `t:${t}`) : c.repos.map((r: string) => `r:${r}`)
    for (const s of sources) if (at.has(s)) link(at.get(s)!, ci)
    for (const a of c.algos) if (algos.has(a)) { used.add(a); link(ci, prim(a)) }
  }
  for (const [a, m] of Object.entries(d.primitives as Record<string, number>)) {
    if (used.has(a) || !algos.has(a) || !(m & (EV.claim | EV.source | EV.onchain | EV.path | EV.dep | EV.search))) continue
    used.add(a)
    link(root, prim(a))
  }
  for (const a of used) link(at.get(`a:${a}`)!, add(`f:${algos.get(a)!.family}`, 4, 22))
  return fx
}
fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, 'atlas-input.json.gz'), zlib.gzipSync(JSON.stringify(atlas()), { level: 9 }))
for (const id of ['ethereum', 'four-meme']) fs.writeFileSync(path.join(OUT, `${id}-input.json`), JSON.stringify(project(id)) + '\n')
for (const f of fs.readdirSync(OUT)) console.log(f, fs.statSync(path.join(OUT, f)).size)
