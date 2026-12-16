import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ScoreView } from '../data.ts'
import { keySentence } from './keySentence.ts'
const sv = (o: Partial<ScoreView>): ScoreView => ({ r: 40, q: 0, s: 0, f: 0, c: 0, grade: 'C', scope: 'full', status: 'scored', qSurface: 0, ...o })

test('no score row and non-scored statuses explain why there is no grade', () => {
  assert.deepEqual(keySentence(undefined, false), { key: 'status.unscored' })
  assert.deepEqual(keySentence(sv({ status: 'unscored' }), false), { key: 'status.unscored.short' })
  assert.deepEqual(keySentence(sv({ status: 'provisional' }), true), { key: 'status.provisional.short' })
  assert.deepEqual(keySentence(sv({ status: 'unconfirmed' }), false), { key: 'status.unconfirmed.short' })
})
test('all dimensions zero means no confirmed exposure', () => {
  assert.deepEqual(keySentence(sv({}), false), { key: 'key.none' })
})
test('quantum only when S and F are zero', () => {
  assert.deepEqual(keySentence(sv({ q: 30 }), false), { key: 'key.qOnly' })
  assert.deepEqual(keySentence(sv({ q: 30 }), true), { key: 'key.qOnly' })
})
test('the largest of S, F and Q drives the sentence, with the value in expert mode', () => {
  assert.deepEqual(keySentence(sv({ q: 10, s: 25, f: 5 }), false), { key: 'key.s', vars: { v: 25 } })
  assert.deepEqual(keySentence(sv({ q: 10, s: 5, f: 25 }), false), { key: 'key.f', vars: { v: 25 } })
  assert.deepEqual(keySentence(sv({ q: 30, s: 5, f: 2 }), false), { key: 'key.q', vars: { v: 30 } })
  // ties keep the earlier of S, F, Q
  assert.deepEqual(keySentence(sv({ q: 20, s: 20, f: 20 }), false), { key: 'key.s', vars: { v: 20 } })
})
test('plain mode uses the plain keys without numbers', () => {
  assert.deepEqual(keySentence(sv({ q: 10, s: 25 }), true), { key: 'key.s.plain' })
  assert.deepEqual(keySentence(sv({ f: 25, s: 1 }), true), { key: 'key.f.plain' })
  assert.deepEqual(keySentence(sv({ q: 30, s: 5 }), true), { key: 'key.q.plain' })
})
