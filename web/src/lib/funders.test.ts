import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { capKnown, checkFunders, directionOrder, libRows, missingProjects, overviewFacts, type Funders } from './funders.ts'

const fx = JSON.parse(readFileSync(new URL('../../../tests/fixtures/funders-small.json', import.meta.url), 'utf8')) as {
  funders: Funders
  summary: { projects: { id: string }[] }
  expected: { order: string[]; overview: { libs: number; top10Share: number; sShare: number; topResearch: string } }
}

test('checkFunders accepts version 1 only', () => {
  assert.throws(() => checkFunders({ version: 2 }), /unsupported version/)
  assert.throws(() => checkFunders(undefined), /unsupported version/)
  assert.equal(checkFunders(fx.funders).version, 1)
})

test('directions with events come first by points, the others after them by production projects', () => {
  assert.deepEqual(directionOrder(fx.funders).map(d => d.id), fx.expected.order)
})

test('overview facts come from the counts and the direction order', () => {
  const f = overviewFacts(fx.funders)
  const want = fx.expected.overview
  assert.equal(f.libs, want.libs)
  assert.equal(f.top10Share, want.top10Share)
  assert.equal(f.sShare, want.sShare)
  assert.equal(f.topResearch?.id, want.topResearch)
})

test('library rows keep the export order and fall back to the purl name', () => {
  const rows = libRows(fx.funders, [{ id: 'pkg:npm/b', name: 'b-lib', eco: 'npm', repo: 'https://github.com/x/b', algos: [], projects: [], nonprod: [] }])
  assert.deepEqual(rows.map(r => [r.rank, r.name, r.points]), [[1, 'a', 139.5], [2, 'b-lib', 29.6], [3, 'c', 1]])
  assert.equal(rows[1].repo, 'https://github.com/x/b')
  assert.equal(rows[0].repo, null)
  assert.equal(rows[0].shor, true)
  assert.equal(libRows(fx.funders, null)[1].name, 'b')
})

test('missing projects and the event cap', () => {
  const idx = { projectById: new Map(fx.summary.projects.map(p => [p.id, p])) } as never
  assert.equal(missingProjects(fx.funders, idx), 1)
  assert.equal(capKnown(fx.funders), true)
  assert.equal(capKnown({ counts: {} }), false)
})
