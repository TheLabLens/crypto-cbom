import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeOfR } from './data.ts'

const cuts = { A: 15, B: 35.6, C: 45.9, D: 57.9 }

test('gradeOfR at each cut: a value on a cut takes the worse grade', () => {
  assert.equal(gradeOfR(0, cuts), 'A')
  assert.equal(gradeOfR(14.9, cuts), 'A')
  assert.equal(gradeOfR(15, cuts), 'B')
  assert.equal(gradeOfR(35.5, cuts), 'B')
  assert.equal(gradeOfR(35.6, cuts), 'C')
  assert.equal(gradeOfR(45.9, cuts), 'D')
  assert.equal(gradeOfR(57.8, cuts), 'D')
  assert.equal(gradeOfR(57.9, cuts), 'E')
  assert.equal(gradeOfR(100, cuts), 'E')
})
