import { EV, loadIndexed, loadLibVersions, type Algorithm, type Grade, type Indexed, type LibVersions } from '../data.ts'
import { enrichProjects, type EnrichedProject } from './board.ts'
import { groupSinglePoints } from './groupSinglePoints.ts'
import { PROD } from './qstate.ts'

export interface TrackRow extends EnrichedProject {
  primitives: Algorithm[]
  direct: Set<Algorithm>
  alone?: number
  purposes: Record<string, number>
  tags: string[]
  ai?: 'parameter_sensitive' | 'exploratory_watch'
}

export async function loadTrack() {
  const [idx, lv] = await Promise.all([loadIndexed(), loadLibVersions().catch(() => undefined)])
  return { idx, lv }
}

export function trackRows(idx: Pick<Indexed, 'summary' | 'scores'>, categories: string[], lv?: LibVersions): TrackRow[] {
  const { algorithms, taxonomy, projects } = idx.summary
  const counts = new Map<string, number>()
  // The summary's Top 50 omits some single-project libraries.
  if (lv) for (const users of Object.values(lv)) {
    for (const [id, item] of Object.entries(users)) if (item.alone) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  const subset = projects.filter((p) => categories.includes(p.category))
  return enrichProjects({ ...idx, summary: { ...idx.summary, projects: subset } }).map((entry) => {
    const { p, sensitive, watch } = entry
    return {
      ...entry,
      primitives: p.e.filter(([, m]) => m & PROD).map(([i]) => algorithms[i]),
      direct: new Set(p.e.filter(([, m]) => m & (EV.source | EV.onchain)).map(([i]) => algorithms[i])),
      alone: lv ? counts.get(p.id) ?? 0 : undefined,
      purposes: Object.fromEntries(p.purposes.map(([i, n]) => [taxonomy.purposes[i], n])),
      tags: p.tags.map((i) => taxonomy.tags[i]),
      ai: sensitive.length ? 'parameter_sensitive' : watch.length ? 'exploratory_watch' : undefined,
    }
  })
}

const shortNames: Record<string, string> = {
  'ecdsa-secp256k1': 'secp256k1', 'bn254-pairing': 'BN254', 'bls12-381-pairing': 'BLS12-381',
  'bls12-381-signature': 'BLS sig', 'keccak-256': 'Keccak-256', ed25519: 'Ed25519',
  'merkle-tree': 'Merkle tree', poseidon: 'Poseidon', poseidon2: 'Poseidon2', groth16: 'Groth16',
}
export const primitiveLabel = (a: Algorithm) => shortNames[a.id] ?? (a.name.length > 14 ? a.id : a.name)

export function matchesSearch(row: TrackRow, query: string) {
  const q = query.trim().toLowerCase()
  const matches = (value: string) => value.toLowerCase().includes(q)
  return !q || matches(row.p.name) || matches(row.p.id)
    || row.primitives.some((a) => matches(a.id) || matches(a.name) || matches(primitiveLabel(a)))
}

export function trackStats(rows: TrackRow[], data: { idx: Pick<Indexed, 'summary'>; lv?: LibVersions }) {
  const grades: Partial<Record<Grade, number>> = {}
  let ungraded = 0, exposed = 0, ai = 0
  const usage = new Map<Algorithm, number>()
  for (const row of rows) {
    if (row.grade) grades[row.grade] = (grades[row.grade] ?? 0) + 1
    else ungraded++
    if (row.shor.length) exposed++
    if (row.ai) ai++
    for (const a of row.primitives) usage.set(a, (usage.get(a) ?? 0) + 1)
  }
  const top = [...usage].sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id)).slice(0, 3)
  const libraries = groupSinglePoints(new Set(rows.map(({ p }) => p.id)), data.lv
    ? { kind: 'versions', lv: data.lv } : { kind: 'summary', sp: data.idx.summary.single_points }).slice(0, 3)
  return { grades, ungraded, exposed, ai, top, libraries }
}

export function isProofPrimitive(a: Algorithm) {
  return a.family === 'ZK' || ['bn254-pairing', 'poseidon', 'poseidon2', 'mimc', 'stark-pedersen'].includes(a.id)
}

// Prefer direct observations, then widely used primitives. Keep proof primitives first on L2.
export function chainPrimitives(row: TrackRow) {
  const priority = (a: Algorithm) => {
    if (row.p.category === 'L2' && isProofPrimitive(a)) return 4
    if (row.direct.has(a)) return a.quantum === 'vulnerable_shor' ? 3 : 2
    return a.quantum === 'vulnerable_shor' ? 1 : 0
  }
  return [...row.primitives].sort((a, b) => priority(b) - priority(a) || b.projects - a.projects || a.id.localeCompare(b.id))
}
