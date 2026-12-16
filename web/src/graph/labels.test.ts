import assert from 'node:assert/strict'
import { test } from 'node:test'
import { labelWidth } from './labels.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`)

test('Latin, CJK and mixed labels', () => {
  near(labelWidth('abc'), 6 + 3 * 6.6)
  near(labelWidth('椭圆曲线'), 6 + 4 * 12.5)
  near(labelWidth('ECC 曲线'), 6 + 4 * 6.6 + 2 * 12.5)
  near(labelWidth('ＡＢ'), 6 + 2 * 12.5)
  near(labelWidth(''), 6)
})

test('capped at 220 px', () => {
  assert.equal(labelWidth('长'.repeat(40)), 220)
})
