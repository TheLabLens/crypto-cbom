import assert from 'node:assert/strict'
import { test } from 'node:test'
import { palette } from '../theme.ts'
import { quantumShareOption, type QuantumRow } from './quantumOption.ts'

const rows: QuantumRow[] = [
  { cat: 'L1', label: 'Layer 1', counts: { exposed_nopq: 6, exposed_pq: 3, clear: 1 } },
  { cat: 'CEX', label: 'Exchanges', counts: { exposed_nopq: 7, exposed_pq: 0, clear: 0 } },
]

test('share axis from 0 to 100 % with types in the given order, first on top', () => {
  const o = quantumShareOption(rows, palette('dark'), (k) => k, 'CEX')
  assert.equal(o.xAxis.max, 100)
  assert.equal(o.xAxis.axisLabel.formatter, '{value}%')
  assert.ok(o.xAxis.splitNumber <= 4)
  assert.equal(o.yAxis.inverse, true)
  assert.deepEqual(o.yAxis.data, ['Layer 1 · 10', 'Exchanges · 7'])
})

test('values are shares that sum to 100 per type and the filtered type is highlighted', () => {
  const o = quantumShareOption(rows, palette('light'), (k) => k, 'CEX')
  const sums = rows.map((_, i) => o.series.reduce((s, x) => s + x.data[i].value, 0))
  assert.deepEqual(sums, [100, 100])
  assert.equal(o.series[0].data[0].itemStyle.opacity, 0.45)
  assert.equal(o.series[0].data[1].itemStyle.opacity, 1)
})
