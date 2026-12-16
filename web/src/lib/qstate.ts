// Quantum state of a project from its production evidence (design §4); shared by the quantum, type, directory and home pages.
import { EV, type Indexed, type ProjectSummary } from '../data.ts'
import { PQ_IDS } from './pq.ts'
import type { QState } from './quantumOption.ts'

/** Evidence that counts as production use: everything except non-production dependencies. */
export const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search

/** Shor-breakable and post-quantum primitives a project uses in production, and the resulting state. */
export function projectQuantum(idx: Pick<Indexed, 'summary'>, p: ProjectSummary): { shor: string[]; pq: string[]; state: QState } {
  const shor: string[] = [], pq: string[] = []
  for (const [i, m] of p.e) {
    if (!(m & PROD)) continue
    const a = idx.summary.algorithms[i]
    if (a.quantum === 'vulnerable_shor') shor.push(a.id)
    if (PQ_IDS.has(a.id)) pq.push(a.id)
  }
  const state: QState = shor.length ? (pq.length ? 'exposed_pq' : 'exposed_nopq') : 'clear'
  return { shor, pq, state }
}
