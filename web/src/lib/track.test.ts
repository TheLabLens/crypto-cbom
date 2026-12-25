import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EV, type Algorithm, type LibVersions, type ProjectSummary, type ScoreView, type Summary } from '../data.ts'
import { chainPrimitives, matchesSearch, trackRows, trackStats } from './track.ts'

const algorithms = [
  { id: 'ed25519', name: 'Ed25519', projects: 100, quantum: 'vulnerable_shor' },
  { id: 'bn254-pairing', name: 'BN254 pairing', projects: 50, ai_math_status: 'parameter_sensitive' },
  { id: 'stark', name: 'STARK', family: 'ZK', projects: 10 },
  { id: 'kzg', name: 'KZG', family: 'ZK', projects: 30, ai_math_status: 'exploratory_watch' },
] as Algorithm[]
const project = (id: string, category: string, e: ProjectSummary['e']) => ({
  id, name: id + ' Network', category, tags: [], purposes: [[0, 2], [1, 1]], e,
}) as ProjectSummary
const summary = {
  algorithms, taxonomy: { tags: [], purposes: ['node_client', 'contracts'] }, single_points: [],
  projects: [
    project('alpha', 'L1', [[0, EV.source], [1, EV.depNonprod], [3, EV.claim]]),
    project('beta', 'L2', [[0, EV.source], [1, EV.onchain], [2, EV.dep], [3, EV.source]]),
    project('gamma', 'L2', [[2, EV.dep], [3, EV.dep]]),
    project('other', 'Other', [[0, EV.dep]]),
  ],
} as Summary
const idx = { summary, scores: new Map([['beta', { grade: 'D', status: 'scored' } as ScoreView]]) }
const lv: LibVersions = {
  shared: { beta: { v: [], alone: true }, gamma: { v: [], alone: true } },
  private: { beta: { v: [], alone: true }, gamma: { v: [] } },
}
const [alpha, beta, gamma] = trackRows(idx, ['L1', 'L2'], lv)

test('track scope, exposure, AI watch, evidence and filtered KPIs use project counts', () => {
  const rows = trackRows(idx, ['L1', 'L2'], lv)
  assert.equal(rows.length, 3)
  assert.equal(alpha.ai, undefined)
  assert.equal(beta.ai, 'parameter_sensitive')
  assert.equal(gamma.ai, 'exploratory_watch')
  assert.equal(beta.onchain, true)
  assert.deepEqual(beta.purposes, { node_client: 2, contracts: 1 })
  const stats = trackStats(rows.slice(1), { idx, lv })
  assert.deepEqual(stats.grades, { D: 1 })
  assert.equal(stats.ungraded, 1)
  assert.equal(stats.exposed, 1)
  assert.equal(stats.ai, 2)
  assert.equal(stats.top[0][1], 2)
  assert.equal(trackStats([], { idx, lv }).top.length, 0)
})

test('search considers full names, ids and production primitives, even outside the first three', () => {
  assert.ok(matchesSearch(beta, ' BETA network '))
  assert.ok(matchesSearch(beta, 'BN254 pairing'))
  assert.ok(matchesSearch(beta, 'ed25519'))
  assert.ok(!matchesSearch(alpha, 'BN254'))
  assert.deepEqual(chainPrimitives(beta).map((a) => a.id), ['bn254-pairing', 'kzg', 'stark', 'ed25519'])
  assert.equal(chainPrimitives(alpha)[0].id, 'ed25519')
})

test('per-project single points include unique libraries, group results require two filtered projects', () => {
  assert.equal(beta.alone, 2)
  assert.equal(gamma.alone, 1)
  assert.equal(alpha.alone, 0)
  assert.equal(trackRows(idx, ['L2'])[0].alone, undefined)
  assert.deepEqual(trackStats([beta, gamma], { idx, lv }).libraries.map((l) => l.lib), ['shared'])
  assert.deepEqual(trackStats([beta], { idx, lv }).libraries, [])
})
