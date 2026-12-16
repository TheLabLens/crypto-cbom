import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Indexed, ProjectSummary, ScoreView } from '../data.ts'
import { peerView } from './peers.ts'

function idx(rows: [string, string, number | null, ScoreView['status']?][]) {
  const projects = rows.map(([id, category]) => ({ id, name: id, category }) as ProjectSummary)
  const scores = new Map<string, ScoreView>()
  for (const [id, , r, status = 'scored'] of rows) {
    if (r != null) scores.set(id, { r, q: 0, s: 0, f: 0, c: 0, grade: 'C', scope: 'full', status, qSurface: 0 })
  }
  return { summary: { projects } as Indexed['summary'], projectById: new Map(projects.map((p) => [p.id, p])), scores }
}

test('competition ranking with ties, lowest risk first', () => {
  const x = idx([['a', 'CEX', 10], ['b', 'CEX', 20], ['c', 'CEX', 20], ['d', 'CEX', 30], ['e', 'L1', 1]])
  assert.equal(peerView(x, 'a').rank, 1)
  assert.equal(peerView(x, 'b').rank, 2)
  assert.equal(peerView(x, 'c').rank, 2)
  assert.equal(peerView(x, 'd').rank, 4)
  assert.equal(peerView(x, 'd').n, 4)
})

test('peers exclude other types and projects that are not scored', () => {
  const x = idx([['a', 'CEX', 10], ['b', 'CEX', 5, 'provisional'], ['c', 'CEX', null], ['d', 'L1', 1]])
  const v = peerView(x, 'a')
  assert.deepEqual(v.points.map((p) => p.id), ['a'])
  assert.equal(v.rank, 1)
  assert.deepEqual(v.nearest, [])
})

test('unscored self has no rank and gets the three lowest-risk peers', () => {
  const x = idx([['s', 'CEX', 50, 'unconfirmed'], ['a', 'CEX', 40], ['b', 'CEX', 10], ['c', 'CEX', 30], ['d', 'CEX', 20]])
  const v = peerView(x, 's')
  assert.equal(v.rank, null)
  assert.deepEqual(v.nearest, ['b', 'd', 'c'])
})

test('nearest peers break ties by id', () => {
  const x = idx([['m', 'CEX', 20], ['z', 'CEX', 25], ['a', 'CEX', 15], ['k', 'CEX', 40], ['q', 'CEX', 0]])
  assert.deepEqual(peerView(x, 'm').nearest, ['a', 'z', 'k'])
})
