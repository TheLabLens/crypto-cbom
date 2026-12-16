// Peer context for the report card (design §6.1): rank by total risk among scored projects of the same type.
import type { Grade, Indexed } from '../data.ts'

export interface PeerPoint { id: string; r: number; grade: Grade | null; self: boolean }
export interface PeerView { rank: number | null; n: number; points: PeerPoint[]; nearest: string[] }

export function peerView(idx: Pick<Indexed, 'summary' | 'projectById' | 'scores'>, projectId: string): PeerView {
  const cat = idx.projectById.get(projectId)?.category
  const points: PeerPoint[] = []
  for (const p of idx.summary.projects) {
    const s = idx.scores.get(p.id)
    if (p.category !== cat || s?.status !== 'scored') continue
    points.push({ id: p.id, r: s.r, grade: s.grade, self: p.id === projectId })
  }
  points.sort((a, b) => a.r - b.r || a.id.localeCompare(b.id))
  const self = points.find((p) => p.self)
  // Competition ranking: ties share a rank, the next rank skips.
  const rank = self ? points.filter((p) => p.r < self.r).length + 1 : null
  const others = points.filter((p) => !p.self)
  const nearest = (self
    ? [...others].sort((a, b) => Math.abs(a.r - self.r) - Math.abs(b.r - self.r) || a.id.localeCompare(b.id))
    : others).slice(0, 3).map((p) => p.id)
  return { rank, n: points.length, points, nearest }
}
