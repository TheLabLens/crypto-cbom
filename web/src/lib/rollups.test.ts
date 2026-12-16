import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import type { ProjectSummary, ScoreView, Summary } from '../data.ts'
import { projectQuantum } from './qstate.ts'
import { clamp01, groupQuantumSplit, median, sharePct, singlePointRows, topShor, topSinglePoints, typeRows } from './rollups.ts'
const summary = JSON.parse(fs.readFileSync(new URL('./__fixtures__/summary-small.json', import.meta.url), 'utf8')) as Summary
/** The parts of loadIndexed() that the rollups read. */
function indexed(s: Summary) {
  const g = s.grading
  const scores = new Map<string, ScoreView>()
  for (const p of s.projects) {
    if (!p.score) continue
    const [r, q, sv, f, c, gi, si, st, qSurface] = p.score
    scores.set(p.id, { r, q, s: sv, f, c, grade: gi == null ? null : g.grades[gi], scope: g.scopes[si], status: g.statuses[st], qSurface })
  }
  const present = new Set(s.projects.map((p) => p.category))
  return { summary: s, scores, projectById: new Map(s.projects.map((p) => [p.id, p])), categories: s.taxonomy.categories.filter((c) => present.has(c)) }
}
const idx = indexed(summary)

test('median of odd, even and empty lists', () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 3, 2]), 2.5)
  assert.equal(median([]), null)
})
test('sharePct rounds to one decimal and handles a zero total', () => {
  assert.deepEqual(sharePct([1, 1, 2]), [25, 25, 50])
  assert.deepEqual(sharePct([1, 2]), [33.3, 66.7])
  assert.deepEqual(sharePct([0, 0]), [0, 0])
  assert.equal(clamp01(-1), 0); assert.equal(clamp01(2), 1); assert.equal(clamp01(0.4), 0.4); assert.equal(clamp01(NaN), 0)
})
test('typeRows has one row per category with projects, with counts and shares', () => {
  const rows = typeRows(idx)
  assert.deepEqual(rows.map((r) => r.cat), idx.categories)
  assert.equal(rows.reduce((s, r) => s + r.n, 0), summary.projects.length)
  for (const r of rows) {
    const ps = summary.projects.filter((p) => p.category === r.cat)
    assert.equal(r.n, ps.length)
    assert.equal(r.repos, ps.reduce((s, p) => s + p.repos, 0))
    assert.equal(r.scanned, ps.filter((p) => p.code).length / ps.length)
    assert.equal(r.exposedNoPq, ps.filter((p) => projectQuantum(idx, p).state === 'exposed_nopq').length / ps.length)
    const rs = ps.map((p) => idx.scores.get(p.id)).filter((s) => s && s.status !== 'unscored').map((s) => s!.r).sort((a, b) => a - b)
    const want = rs.length ? (rs.length % 2 ? rs[rs.length >> 1] : (rs[rs.length / 2 - 1] + rs[rs.length / 2]) / 2) : null
    assert.equal(r.median, want)
    const scored = ps.filter((p) => idx.scores.get(p.id)?.status === 'scored' && idx.scores.get(p.id)?.grade).length
    assert.equal(Object.values(r.grades).reduce((s, n) => s + (n ?? 0), 0), scored)
  }
  const cex = rows.find((r) => r.cat === 'CEX')!
  assert.equal(cex.n, 7)
  assert.ok(cex.exposedNoPq > 0 && cex.exposedNoPq < 1)
})
test('typeRows gives a null median when every project of a type is unscored', () => {
  const p = summary.projects.find((x) => idx.scores.get(x.id)?.status === 'unscored') ?? summary.projects[0]
  const solo: ProjectSummary = { ...p, id: 'solo', category: 'Privacy' }
  const s2 = { ...summary, projects: [...summary.projects, solo] }
  const i2 = indexed(s2)
  i2.scores.set('solo', { ...idx.scores.get(summary.projects[0].id)!, status: 'unscored' })
  const row = typeRows(i2).find((r) => r.cat === 'Privacy')!
  assert.equal(row.n, 1)
  assert.equal(row.median, null)
})
test('groupQuantumSplit adds up to the group size', () => {
  for (const cat of idx.categories) {
    const ids = new Set(summary.projects.filter((p) => p.category === cat).map((p) => p.id))
    const split = groupQuantumSplit(idx, ids)
    assert.equal(split.exposed_nopq + split.exposed_pq + split.clear, ids.size)
  }
  const cex = groupQuantumSplit(idx, new Set(['binance', 'coinbase']))
  assert.deepEqual(cex, { exposed_nopq: 1, exposed_pq: 1, clear: 0 })
})
test('singlePointRows keeps the summary order, deduplicates types and counts grades', () => {
  const rows = singlePointRows(idx)
  assert.deepEqual(rows.map((r) => r.lib), summary.single_points.map((s) => s.lib))
  for (const r of rows) {
    assert.equal(new Set(r.types).size, r.types.length)
    // the small fixture lists single-point users that are not among its projects; those have no category
    assert.deepEqual([...r.types].sort(), [...new Set(r.projects.map((id) => idx.projectById.get(id)?.category).filter((c) => c != null))].sort())
    const order = summary.taxonomy.categories
    assert.deepEqual(r.types, [...r.types].sort((a, b) => order.indexOf(a) - order.indexOf(b)))
    const graded = r.projects.filter((id) => idx.scores.get(id)?.status === 'scored' && idx.scores.get(id)?.grade).length
    assert.equal(Object.values(r.grades).reduce((s, n) => s + (n ?? 0), 0), graded)
  }
})
test('topShor and topSinglePoints sort by count, break ties by id and honour the limit', () => {
  const shor = topShor(idx, 8)
  assert.equal(shor.length, 8)
  assert.ok(shor.every((a) => a.quantum === 'vulnerable_shor'))
  for (let i = 1; i < shor.length; i++) assert.ok(shor[i - 1].projects > shor[i].projects || (shor[i - 1].projects === shor[i].projects && shor[i - 1].id < shor[i].id))
  const sp = topSinglePoints(idx, 5)
  assert.equal(sp.length, 5)
  for (let i = 1; i < sp.length; i++) assert.ok(sp[i - 1].n > sp[i].n || (sp[i - 1].n === sp[i].n && sp[i - 1].lib < sp[i].lib))
  const tie = topSinglePoints({ summary: { ...summary, single_points: [{ lib: 'b', n: 2, projects: [] }, { lib: 'a', n: 2, projects: [] }, { lib: 'c', n: 3, projects: [] }] } }, 2)
  assert.deepEqual(tie.map((x) => x.lib), ['c', 'a'])
})
