import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { EV, type ProjectSummary, type Summary } from '../data.ts'
import { PROD, projectQuantum } from './qstate.ts'
const summary = JSON.parse(fs.readFileSync(new URL('./__fixtures__/summary-small.json', import.meta.url), 'utf8')) as Summary
const idx = { summary }
const project = (id: string) => summary.projects.find((p) => p.id === id)!
const algoIndex = (id: string) => summary.algorithms.findIndex((a) => a.id === id)

test('PROD counts every evidence kind except non-production dependencies', () => {
  assert.equal(PROD & EV.depNonprod, 0)
  for (const k of ['claim', 'dep', 'path', 'source', 'onchain', 'search'] as const) assert.ok(PROD & EV[k])
})
test('a project with Shor-breakable and post-quantum primitives in production is exposed_pq', () => {
  const q = projectQuantum(idx, project('coinbase'))
  assert.equal(q.state, 'exposed_pq')
  assert.deepEqual(q.pq, ['ml-kem'])
  assert.ok(q.shor.length > 0)
})
test('a project with Shor-breakable primitives and no post-quantum code is exposed_nopq', () => {
  const q = projectQuantum(idx, project('binance'))
  assert.equal(q.state, 'exposed_nopq')
  assert.deepEqual(q.pq, [])
})
test('non-production evidence is ignored', () => {
  const p = project('binance')
  const nonprod = p.e.filter(([i, m]) => !(m & PROD) && summary.algorithms[i].quantum === 'vulnerable_shor').map(([i]) => summary.algorithms[i].id)
  assert.ok(nonprod.length > 0)
  const q = projectQuantum(idx, p)
  for (const id of nonprod) assert.ok(!q.shor.includes(id))
  const pqOnlyNonprod: ProjectSummary = { ...p, e: [[algoIndex('ecdsa-secp256k1'), EV.dep], [algoIndex('ml-kem'), EV.depNonprod]] }
  assert.deepEqual(projectQuantum(idx, pqOnlyNonprod), { shor: ['ecdsa-secp256k1'], pq: [], state: 'exposed_nopq' })
})
test('a project without Shor-breakable primitives in production is clear', () => {
  const p: ProjectSummary = { ...project('binance'), e: [[algoIndex('ecdsa-secp256k1'), EV.depNonprod], [algoIndex('ml-kem'), EV.source]] }
  assert.deepEqual(projectQuantum(idx, p), { shor: [], pq: ['ml-kem'], state: 'clear' })
})
test('every fixture project gets a state that matches its lists', () => {
  for (const p of summary.projects) {
    const q = projectQuantum(idx, p)
    assert.equal(q.state, q.shor.length ? (q.pq.length ? 'exposed_pq' : 'exposed_nopq') : 'clear')
  }
})
