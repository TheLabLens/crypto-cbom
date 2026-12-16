import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LibVersions, SinglePoint } from '../data.ts'
import { groupSinglePoints, summaryIsComplete } from './groupSinglePoints.ts'

const sp = (lib: string, projects: string[]): SinglePoint => ({ lib, n: projects.length, projects })

test('summaryIsComplete', () => {
  assert.equal(summaryIsComplete([sp('a', ['x', 'y'])], 50), true)
  assert.equal(summaryIsComplete([sp('a', ['x', 'y', 'z']), sp('b', ['x'])], 2), true)
  assert.equal(summaryIsComplete([sp('a', ['x', 'y', 'z']), sp('b', ['x', 'y'])], 2), false)
  assert.equal(summaryIsComplete([], 50), true)
})

test('summary source keeps libraries with two or more group members, sorted by count then name', () => {
  const group = new Set(['p1', 'p2', 'p3'])
  const rows = groupSinglePoints(group, { kind: 'summary', sp: [
    sp('pkg:npm/zeta', ['p1', 'p2', 'x']), sp('pkg:npm/alpha', ['p1', 'p3']), sp('pkg:npm/big', ['p1', 'p2', 'p3']), sp('pkg:npm/one', ['p1', 'x', 'y']),
  ] })
  assert.deepEqual(rows.map((r) => [r.lib, r.n]), [['pkg:npm/big', 3], ['pkg:npm/alpha', 2], ['pkg:npm/zeta', 2]])
  assert.deepEqual(rows[2].projects, ['p1', 'p2'])
})

test('versions source reads every alone pair, also libraries outside the summary', () => {
  const lv: LibVersions = {
    'pkg:cargo/only-here': { p1: { v: [], alone: true }, p2: { v: ['1.0'], alone: true }, p9: { v: [], alone: true } },
    'pkg:cargo/not-alone': { p1: { v: ['2'] }, p2: { v: ['3'] } },
    'pkg:cargo/half': { p1: { v: [], alone: true }, p2: { v: ['1'] } },
  }
  const rows = groupSinglePoints(new Set(['p1', 'p2']), { kind: 'versions', lv })
  assert.deepEqual(rows, [{ lib: 'pkg:cargo/only-here', n: 2, projects: ['p1', 'p2'] }])
})

test('at most twelve rows', () => {
  const lv: LibVersions = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`pkg:npm/l${String(i).padStart(2, '0')}`, { a: { v: [], alone: true }, b: { v: [], alone: true } }]))
  assert.equal(groupSinglePoints(new Set(['a', 'b']), { kind: 'versions', lv }).length, 12)
})
