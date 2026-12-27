import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Library } from '../data.ts'
import { hasWraps, implCounts, implSummary, median } from './impl.ts'

const lib = (id: string, algos: string[], projects: string[], wraps?: string[]): Library =>
  ({ id, name: id, eco: 'npm', repo: null, algos, projects, nonprod: [], ...(wraps ? { wraps } : {}) })
const libs = [
  lib('a', ['ecdsa'], ['p1', 'p2'], ['ecdsa']),
  lib('b', ['ecdsa'], ['p1', 'p2'], []),
  lib('c', ['ecdsa', 'sha'], ['p1'], ['sha']),
  lib('d', ['sha'], ['p3'], []),
]

test('wrappers count as packages but not as implementations', () => {
  const c = implCounts(libs, 'ecdsa')
  assert.deepEqual(Object.fromEntries(c), { p1: { packages: 3, impl: 2 }, p2: { packages: 2, impl: 1 } })
  assert.equal(c.has('p3'), false)  // uses sha only: no package for ecdsa
  assert.deepEqual(Object.fromEntries(implCounts(libs, 'sha')), { p1: { packages: 1, impl: 0 }, p3: { packages: 1, impl: 1 } })
})

test('the median of an even count is the mean of the middle values', () => {
  assert.equal(median([3, 1, 2, 10]), 2.5)
  assert.equal(median([4, 1, 9]), 4)
  assert.equal(median([]), 0)
})

test('summary: medians, the top project and cumulative buckets', () => {
  const s = implSummary(implCounts(libs, 'ecdsa'))
  assert.equal(s.projects, 2)
  assert.deepEqual(s.median, { packages: 2.5, impl: 1.5 })
  assert.deepEqual(s.max, { packages: 3, impl: 2 })
  assert.deepEqual(s.top, { id: 'p1', packages: 3, impl: 2 })
  assert.deepEqual(s.rows.packages, [0, 2, 1, 0, 0])
  assert.deepEqual(s.rows.impl, [1, 1, 0, 0, 0])
  assert.equal(implSummary(new Map()).top, null)
})

test('an export without wraps is detected', () => {
  assert.equal(hasWraps(libs), true)
  assert.equal(hasWraps([lib('x', ['ecdsa'], ['p1'])]), false)
})
