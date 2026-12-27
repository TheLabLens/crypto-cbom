import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { EV } from '../data.ts'
import {
  concernsByPost, concernScope, groupOf, groupStats, inSection, latestPost, libConcerns, overviewFacts, projectConcerns,
  scopeSize, type Ethereum,
} from './ethereum.ts'

const eth = JSON.parse(readFileSync(new URL('./__fixtures__/ethereum-small.json', import.meta.url), 'utf8')) as Ethereum
const by = (id: string) => eth.concerns.find(c => c.id === id)!

test('scope: listed groups, or every section group; reference groups are outside the section', () => {
  assert.deepEqual(concernScope(eth, by('kzg')), ['l2'])
  assert.deepEqual(concernScope(eth, by('empty')), ['l2', 'wallets'])
  assert.equal(scopeSize(eth, by('empty')), 4)
  assert.equal(inSection(eth, by('por')), false)
  assert.equal(inSection(eth, by('rpc')), true)
  assert.equal(groupOf(eth).get('e'), 'cex')
})

test('groupStats counts graded members and Shor-exposed production primitives', () => {
  const masks = new Map([
    ['a', new Map([['ecdsa', EV.dep]])],
    ['b', new Map([['ecdsa', EV.claim | EV.search]])],
    ['c', new Map([['sha', EV.source]])],
  ])
  const algoById = new Map([['ecdsa', { quantum: 'vulnerable_shor' }], ['sha', { quantum: 'vulnerable_grover' }]])
  const scores = new Map([['a', { status: 'scored', grade: 'B' }], ['b', { status: 'provisional', grade: 'D' }]])
  const stats = groupStats(eth, { masks, algoById, scores } as never)
  assert.deepEqual(stats.map(s => s.id), ['l2', 'wallets'])
  assert.deepEqual(stats[0], { id: 'l2', members: 2, graded: 1, grades: { A: 0, B: 1, C: 0, D: 0, E: 0 }, shor: 1 })
  assert.equal(stats[1].shor, 0)
})

test('libConcerns: section concerns only, most concerns first, then the largest alone count', () => {
  const rows = libConcerns(eth)
  assert.deepEqual(rows.map(r => [r.lib, r.concerns, r.alone]), [['lib:x', ['kzg', 'empty'], 3], ['lib:y', ['kzg'], 0]])
})

test('concernsByPost: newest first with concerns and open questions', () => {
  assert.deepEqual(concernsByPost(eth).map(r => [r.post.id, r.concerns, r.questions]),
    [['p2', ['kzg'], ['vdf']], ['p1', ['kzg', 'rpc', 'empty'], []], ['p3', ['por'], []]])
  assert.equal(latestPost(eth, by('kzg')), '2024-10-17')
})

test('projectConcerns leaves reference-group concerns out', () => {
  const map = projectConcerns(eth)
  assert.deepEqual(map.get('a'), ['kzg'])
  assert.deepEqual(map.get('c'), ['rpc'])
  assert.equal(map.has('e'), false)
})

test('overviewFacts', () => {
  assert.deepEqual(overviewFacts(eth), {
    members: 4, groups: 2, reviewed: 9, from: '2022-01-26', to: '2026-12-07', cited: 3, concerns: 4, sectionConcerns: 3, open: 1, outsideStack: 2,
  })
})
