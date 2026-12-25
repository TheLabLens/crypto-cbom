import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EV, type Indexed, type ProjectSummary } from '../data.ts'
import { featuredAtlas, trace } from '../graph/homeAtlas.ts'
import type { Atlas } from '../graph/atlas.ts'
import { homeModel } from './home.ts'

function project(id: string, category: string, e: ProjectSummary['e']) {
  return { id, name: id, category, e }
}

const idx = {
  summary: {
    projects: [
      project('a', 'L1', [[0, EV.source], [1, EV.dep], [2, EV.claim]]),
      project('b', 'L2', [[0, EV.dep], [2, EV.onchain]]),
      project('c', 'Wallet', [[0, EV.depNonprod], [1, EV.search]]),
      project('d', 'CEX', [[0, EV.source]]),
    ],
    algorithms: [
      { id: 'curve', quantum: 'vulnerable_shor', ai_math_status: 'parameter_sensitive', projects: 3 },
      { id: 'ml-kem', quantum: 'quantum_safe', ai_math_status: 'exploratory_watch', projects: 1 },
      { id: 'outside', ai_math_status: 'exploratory_watch', projects: 1 },
    ],
    lenses: [{ id: 'ai_math_watch', nodes: { algorithm: [['curve'], ['ml-kem']] } }],
    single_points: [{ lib: 'lib', n: 1, projects: ['a'] }],
  },
  scores: new Map([
    ['a', { grade: 'B', status: 'scored', qSurface: 1 }],
    ['b', { grade: 'D', status: 'provisional', qSurface: 3 }],
  ]),
} as unknown as Indexed

test('home keeps Shor and AI watch scopes separate and ranks by the displayed measures', () => {
  const m = homeModel(idx)
  assert.deepEqual([m.open, m.total, m.sensitive, m.exploratory], [3, 4, 1, 1])
  assert.deepEqual(m.exposure.map(r => r.p.id), ['b', 'a'])
  assert.deepEqual(m.pioneers.map(r => r.p.id), ['a', 'c'])
  assert.deepEqual(m.math.map(r => [r.p.id, r.math.length]), [['a', 2], ['b', 1], ['d', 1]])
  assert.equal(m.tracks[0].count, 2)
  assert.deepEqual(m.tracks[0].grades.map(g => g.count), [0, 1, 0, 0, 0])
})

test('featured graph remaps edges, excludes non-production dependencies and keeps a complete path', () => {
  const atlas: Atlas = {
    nodes: [[3, 'c', 'C', 2, 'Wallet', null], [2, 'lib', 'Lib', 1, 'ECC', 'npm'],
      [3, 'a', 'A', 1, 'L1', null], [1, 'curve', 'Curve', 3, 'ECC', 'vulnerable_shor'], [0, 'ECC', 'ECC', 4, 'ECC', null]],
    links: [0, 1, 2, 1, 3, 0, 2, 1, 1, 3, 4, 7],
  }
  for (const compact of [true, false]) {
    const graph = featuredAtlas(atlas, idx, compact)
    assert.deepEqual(graph.nodes.map(n => n[1]), ['ECC', 'curve', 'lib', 'a'])
    assert.deepEqual(graph.links, [2, 1, 0, 3, 2, 1, 1, 0, 7])
  }
})

test('tracing reaches all four layers without turning around at a shared dependency', () => {
  const graph = { links: [[1, 0], [2, 1], [3, 2], [4, 2]].map(([s, t]) => ({ s, t, color: '', alpha: 1 })),
    linkIndex: [[0], [0, 1], [1, 2, 3], [2], [3]] }
  assert.deepEqual(trace(graph, [3]).nodes, new Set([3, 2, 1, 0]))
  assert.deepEqual(trace(graph, [2]).nodes, new Set([0, 1, 2, 3, 4]))
  assert.deepEqual(trace(graph, [0]).links, [0, 1, 2, 3])
})
