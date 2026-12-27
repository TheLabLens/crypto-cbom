import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { EV } from '../data.ts'
import { checkCex, claimsBy, memberRows, missingMembers, overviewFacts, repoKinds, repoStats, type Cex } from './cex.ts'

const fx = JSON.parse(readFileSync(new URL('../../../tests/fixtures/cex-small.json', import.meta.url), 'utf8')) as {
  algorithms: { id: string; quantum: string; risk: string[] }[]
  cex: Pick<Cex, 'repos'>
  expected: Record<string, { algos: string[]; shor: string[]; trusted: string[]; unknown: string[] }>
}

test('checkCex accepts version 1 only', () => {
  assert.throws(() => checkCex({ version: 2 }), /unsupported version/)
  assert.throws(() => checkCex(null), /unsupported version/)
  assert.equal(checkCex({ version: 1 }).version, 1)
})

test('repoStats follows the shared fixture (same rule as cbom/articles.py cex_repo_stats)', () => {
  const algos = new Map(fx.algorithms.map(a => [a.id, a]))
  for (const [repo, want] of Object.entries(fx.expected)) assert.deepEqual(repoStats(fx.cex, repo, algos), want, repo)
  assert.deepEqual(repoStats(fx.cex, 'nosuch', algos), { algos: [], shor: [], trusted: [], unknown: [] })
  assert.deepEqual(repoKinds(fx.cex, 'a/zk'), { dep: 2, code: 2 })
})

const doc = {
  version: 1, checked: '2026-12-28',
  counts: { members: 2, cex: 1, custody: 1, included: 0, repos: 3, scanned: 1, no_manifest: 1, inactive: 1, api_projects: 1 },
  members: [
    { id: 'b', origin: 'category', repos: [['b/x', 'sdk', 'complete', 1], ['b/y', 'sdk', 'no_manifest', 1]], algos: 2, shor: 1, pq: [], libs: 3, alone: [] },
    { id: 'a', origin: 'include', repos: [['a/x', 'key_management', null, 0]], algos: 1, shor: 0, pq: [], libs: 0, alone: [] },
  ],
  claims: [
    { id: 'a/1', project: 'a', role: 'threshold' }, { id: 'b/2', project: 'b', role: 'threshold' },
    { id: 'b/1', project: 'b', role: 'threshold' }, { id: 'b/3', project: 'b', role: 'api_auth' },
  ],
} as unknown as Cex

test('claimsBy groups one role by project in member order', () => {
  const by = claimsBy(doc, 'threshold')
  assert.deepEqual([...by.keys()], ['b', 'a'])
  assert.deepEqual(by.get('b')!.map(c => c.id), ['b/2', 'b/1'])
  assert.equal(claimsBy(doc, 'reserves').size, 0)
})

test('memberRows joins summary.json and survives a missing entry', () => {
  const summary = { algorithms: [{ id: 'ecdsa', quantum: 'vulnerable_shor' }, { id: 'ml-kem', quantum: 'quantum_safe' }] }
  const projectById = new Map([['b', { id: 'b', name: 'Bee', category: 'CEX', e: [[0, EV.dep], [1, EV.source]] }]])
  const scores = new Map([['b', { status: 'scored', grade: 'B' }]])
  const rows = memberRows(doc, { summary, projectById, scores } as never)
  assert.deepEqual(rows.map(r => [r.name, r.category, r.grade, r.state, r.scanned, r.inactive, r.known]),
    [['Bee', 'CEX', 'B', 'exposed_pq', 1, 0, true], ['a', '', null, null, 0, 1, false]])
  assert.deepEqual(rows[0].pqAll, ['ml-kem'])
  assert.equal(missingMembers(rows), 1)
})

test('overviewFacts names every count a sentence prints', () => {
  const f = overviewFacts(doc)
  assert.equal(f.members, 2)
  assert.equal(f.noManifest, 1)
  assert.equal(f.apiProjects, 1)
})
