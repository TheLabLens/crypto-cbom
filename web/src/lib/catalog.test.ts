import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Algorithm, Library, SinglePoint } from '../data.ts'
import { familyDistribution, isWatched, libraryMatches, shortName, singlePointIndex, trackFor } from './catalog.ts'

test('single points merge the capped summary and project flags without double counting', () => {
  const summary: SinglePoint[] = [{ lib: 'a', projects: ['one', 'two'], n: 2 }]
  const index = singlePointIndex(summary, {
    a: { one: { v: [], alone: true }, three: { v: ['1'], alone: true } },
    b: { four: { v: [], alone: true } },
    c: { five: { v: ['2'] } },
  })
  assert.deepEqual([...index.get('a')!], ['one', 'two', 'three'])
  assert.deepEqual([...index.get('b')!], ['four'])
  assert.equal(index.has('c'), false)
  assert.equal(singlePointIndex(summary).get('a')?.size, 2)
})

test('library lookup covers PURLs, decoded scopes and primitive names and IDs', () => {
  const lib = { id: 'pkg:npm/%40org/util', name: 'util', algos: ['hash-id'] } as Library
  const algos = new Map([['hash-id', { name: 'Example hash' } as Algorithm]])
  for (const term of ['pkg:npm/%40', '@org/util', 'example hash', 'hash-id']) assert.ok(libraryMatches(lib, term, algos))
  assert.equal(libraryMatches(lib, 'other', algos), false)
  assert.equal(shortName('pkg:golang/github.com/example/btcec/v2'), 'btcec/v2')
})

test('family totals include unused primitives, unknown status and only the two watch levels', () => {
  const rows = [
    { family: 'A', quantum: 'unknown', ai_math_status: 'unassessed' },
    { family: 'B', quantum: 'quantum_safe', ai_math_status: 'parameter_sensitive', projects: 0 },
    { family: 'B', quantum: 'quantum_safe', ai_math_status: 'exploratory_watch' },
    { family: 'B', quantum: 'unknown', ai_math_status: 'conservative_baseline' },
  ] as Algorithm[]
  const groups = familyDistribution(rows)
  assert.deepEqual(groups.map(g => [g.family, g.total, g.counts.unknown]), [['B', 3, 1], ['A', 1, 1]])
  assert.equal(groups[0].counts.quantum_safe, 2)
  assert.deepEqual(rows.map(isWatched), [false, true, true, false])
})

test('project tracks preserve the six named tracks and include remaining categories in Other', () => {
  assert.deepEqual(['L1', 'L2', 'Wallet', 'Bridge', 'DeFi', 'ZK', 'Infra', 'CEX', 'Custody', 'Other'].map(trackFor),
    ['L1', 'L2', 'Wallet', 'Bridge', 'DeFi', 'ZK', 'Other', 'Other', 'Other', 'Other'])
})
