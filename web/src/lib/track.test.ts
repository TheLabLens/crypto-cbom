import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EV, type Algorithm, type LibVersions, type ProjectSummary, type ScoreView, type Summary } from '../data.ts'
import { TRACKS } from '../nav.ts'
import { matchesSearch, quantumTags, rankedPrimitives, trackRows, trackStats, walletScope, zkRoles } from './track.ts'

const algorithms = [
  { id: 'ed25519', name: 'Ed25519', family: 'ECC', primitive: 'Signature', projects: 100, quantum: 'vulnerable_shor' },
  { id: 'bn254-pairing', name: 'BN254 pairing', family: 'Pairing', projects: 50, ai_math_status: 'parameter_sensitive' },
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
  assert.deepEqual(rankedPrimitives(beta).map((a) => a.id), ['bn254-pairing', 'kzg', 'stark', 'ed25519'])
  assert.equal(rankedPrimitives(alpha)[0].id, 'ed25519')
})

test('per-project single points include unique libraries, group results require two filtered projects', () => {
  assert.equal(beta.alone, 2)
  assert.equal(gamma.alone, 1)
  assert.equal(alpha.alone, 0)
  assert.equal(trackRows(idx, ['L2'])[0].alone, undefined)
  assert.deepEqual(trackStats([beta, gamma], { idx, lv }).libraries.map((l) => l.lib), ['shared'])
  assert.deepEqual(trackStats([beta], { idx, lv }).libraries, [])
})

test('wallet scope follows exported coverage and keeps non-wallet repositories distinct', () => {
  assert.equal(walletScope({ ...alpha, purposes: { wallet: 1, sdk: 2 } }), 'wallets.source')
  assert.equal(walletScope({ ...alpha, purposes: { sdk: 1, crypto_library: 1 } }), 'wallets.sdkLib')
  assert.equal(walletScope({ ...alpha, purposes: { contracts: 2 } }), 'purpose.contracts')
  assert.equal(walletScope({ ...alpha, s: { ...beta.s!, scope: 'sdk_only' } }), 'scope.sdk_only')
})

test('track-specific lists and top primitives use the same production evidence', () => {
  const row = (category: string) => ({ ...beta, p: { ...beta.p, category } })
  assert.deepEqual(rankedPrimitives(row('Wallet')).map(a => a.id), ['ed25519'])
  assert.equal(rankedPrimitives(row('Bridge')).length, 4)
  assert.equal(rankedPrimitives(row('DeFi')).length, 4)
  assert.deepEqual(rankedPrimitives(row('ZK')).slice(0, 2).map(a => a.id), ['bn254-pairing', 'kzg'])
  assert.ok(!trackStats([row('ZK')], { idx }).top.some(([a]) => a.id === 'ed25519'))
})

test('the ZK track includes both categories once and keeps the same proof evidence filters', () => {
  const projects = [project('proof', 'ZK', beta.p.e), project('pool', 'Privacy', beta.p.e), alpha.p]
  const rows = trackRows({ ...idx, summary: { ...summary, projects } }, TRACKS.zk)
  assert.deepEqual(rows.map(r => r.p.id), ['proof', 'pool'])
  assert.deepEqual(rankedPrimitives(rows[1]), rankedPrimitives(rows[0]))
  assert.ok(!trackStats(rows, { idx }).top.some(([a]) => a.id === 'ed25519'))
})

test('ZK roles and mixed quantum evidence remain visible', () => {
  const mixed = { ...beta, purposes: { contracts: 1, proof_system: 2 } }
  assert.deepEqual(zkRoles(mixed), ['proof_system', 'contracts'])
  assert.deepEqual(quantumTags(mixed), ['vulnerable_shor', 'stark'])
  assert.deepEqual(quantumTags({ ...alpha, primitives: [], shor: [] }), ['unknown'])
  const safe = { ...algorithms[0], quantum: 'quantum_safe' as const }
  assert.deepEqual(quantumTags({ ...alpha, primitives: [...alpha.primitives, safe] }), ['vulnerable_shor', 'quantum_safe'])
})
