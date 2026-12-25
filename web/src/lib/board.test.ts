import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { EV, type Indexed, type Summary } from '../data.ts'
import { buildBoardModel, derivePostureTags, matchesBoardFilter, type EnrichedProject } from './board.ts'

const fixture: Summary = JSON.parse(readFileSync(new URL('./__fixtures__/summary-small.json', import.meta.url), 'utf8'))

function indexed(summary: Summary): Indexed {
  const { grades, scopes, statuses } = summary.grading
  const scores: Indexed['scores'] = new Map()
  for (const p of summary.projects) {
    if (!p.score) continue
    const [r, q, s, f, c, g, scope, status, qSurface] = p.score
    scores.set(p.id, { r, q, s, f, c, grade: g == null ? null : grades[g], scope: scopes[scope], status: statuses[status], qSurface })
  }
  return {
    summary, scores, categories: summary.taxonomy.categories, families: [], masks: new Map(),
    projectById: new Map(summary.projects.map(p => [p.id, p])),
    algoById: new Map(summary.algorithms.map(a => [a.id, a])),
  }
}

const model = buildBoardModel(indexed(fixture))
const base = model.enriched[0]
function sample(s: number): EnrichedProject {
  return { ...base, grade: 'D', s: { ...base.s!, s, status: 'scored', f: 0, scope: 'sdk_only' },
    shor: ['ecdsa'], pq: [], sensitive: [], watch: [], onchain: false }
}

test('board uses actual projects and scored-only grades, including an empty denominator', () => {
  assert.equal(model.scoredCount + model.ungradedCount, fixture.projects.length)
  for (const g of fixture.grading.grades) {
    assert.equal(model.gradeCounts[g], fixture.projects.filter(p => p.score && p.score[5] === fixture.grading.grades.indexOf(g)
      && fixture.grading.statuses[p.score[7]] === 'scored').length)
  }
  assert.equal(model.highRiskPct, (100 * (model.gradeCounts.D + model.gradeCounts.E) / model.scoredCount).toFixed(1))
  const empty = buildBoardModel(indexed({ ...fixture, projects: [], lenses: [], single_points: [] }))
  assert.equal(empty.highRiskPct, '0.0')
  assert.equal(empty.gapLensCount, 0)
  assert.equal(empty.topSp, undefined)
})

test('math excludes claims, search and dev-only masks, and counts a combined mask once', () => {
  const summary = structuredClone(fixture)
  summary.algorithms[0].ai_math_status = 'parameter_sensitive'
  summary.algorithms[1].ai_math_status = 'exploratory_watch'
  summary.projects = [EV.claim, EV.depNonprod, EV.search, EV.dep, EV.path, EV.source | EV.onchain].map((mask, i) =>
    ({ ...fixture.projects[i], e: [[0, mask], [1, mask]] }))
  const m = buildBoardModel(indexed(summary))
  assert.equal(m.mathUse.get(summary.algorithms[0].id), 3)
  assert.equal(m.mathUse.get(summary.algorithms[1].id), 3)
  assert.equal(m.withSensitive.length, 3)
  const tags = derivePostureTags(m.enriched[5])
  assert.ok(tags.some(t => t.key === 'bd.chain'))
  assert.ok(tags.some(t => t.key === 'bd.sensitive' && t.tone === 'bad'))
  assert.ok(!tags.some(t => t.key === 'bd.watch'))
})

test('single-point tags are mutually exclusive and respect scored status and the 20 threshold', () => {
  for (const [score, key, tone] of [[0, 'safe', 'good'], [0.1, 'local', 'warn'], [19.9, 'local', 'warn'], [20, 'core', 'bad'], [31, 'core', 'bad']] as const) {
    const tags = derivePostureTags(sample(score)).filter(t => ['bd.safe', 'bd.local', 'bd.core'].includes(t.key))
    assert.deepEqual(tags.map(t => [t.key, t.tone, t.score]), [['bd.' + key, tone, score || undefined]])
  }
  const e = sample(0)
  e.s!.status = 'provisional'
  assert.ok(!derivePostureTags(e).some(t => ['bd.safe', 'bd.baseline'].includes(t.key)))
})

test('PQC takes precedence, reach, SDK and fragility are independently reported', () => {
  const e = sample(1)
  assert.equal(derivePostureTags(e)[0].key, 'bd.shor')
  assert.equal(derivePostureTags({ ...e, shor: [] })[0].key, 'bd.clear')
  e.pq = ['ml-kem', 'falcon', 'kyber']
  e.s!.f = 2
  const tags = derivePostureTags(e, { reach: [5, 3] })
  assert.deepEqual(tags[0], { key: 'bd.pq', tone: 'good', value: 'ML-KEM / FALCON' })
  assert.deepEqual(tags.slice(2).map(t => [t.key, t.tone]), [['bd.watch', 'warn'], ['bd.sdk', 'warn'], ['bd.reach', 'good']])
  assert.equal(tags.at(-1)?.value, 3)
  assert.ok(!derivePostureTags(e, { reach: [5, 0] }).some(t => t.key === 'bd.reach'))
})

test('filters intersect with case-insensitive search and every highlight source', () => {
  const e = sample(20)
  e.p = { ...e.p, name: 'Aave V3', id: 'aave-v3' }
  for (const f of ['all', 'high', 'sdk'] as const) assert.ok(matchesBoardFilter(e, f, ' AAVE '))
  for (const f of ['low', 'pqc', 'math'] as const) assert.ok(!matchesBoardFilter(e, f))
  assert.ok(matchesBoardFilter({ ...e, grade: 'B' }, 'low'))
  assert.ok(matchesBoardFilter({ ...e, pq: ['falcon'] }, 'pqc'))
  assert.ok(matchesBoardFilter({ ...e, sensitive: [fixture.algorithms[0]] }, 'math'))
  for (const kind of ['lib', 'algo', 'gap'] as const) {
    const entity = { kind, id: 'example', projects: new Set([e.p.id]) }
    assert.ok(matchesBoardFilter(e, 'high', 'VE-V3', entity))
    assert.ok(!matchesBoardFilter(e, 'high', 'other', entity))
    assert.ok(!matchesBoardFilter(e, 'low', '', entity))
    entity.projects.clear()
    assert.ok(!matchesBoardFilter(e, 'all', '', entity))
  }
})

test('institution grouping is independent of SDK scope and evidence strength', () => {
  const summary = structuredClone(fixture)
  summary.taxonomy.categories = ['L1', 'CEX', 'Custody']
  summary.projects = summary.taxonomy.categories.map((category, i) => ({
    ...fixture.projects[i], category, e: [[0, EV.claim], [1, EV.source]],
    score: [20, 20, 0, 0, 75, 1, summary.grading.scopes.indexOf(i ? 'full' : 'sdk_only'), 0, 1],
  }))
  const board = buildBoardModel(indexed(summary))
  assert.deepEqual(board.open.map(e => e.p.category), ['L1'])
  assert.deepEqual(board.closed.flatMap(g => g.items.map(e => e.p.category)), ['CEX', 'Custody'])
  assert.ok(matchesBoardFilter(board.open[0], 'sdk'))
  assert.equal(board.open[0].mask, EV.claim | EV.source)
})
