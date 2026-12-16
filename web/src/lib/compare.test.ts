import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_COMPARE, parseCompareIds } from './compare.ts'

const known = new Set(['binance', 'okx', 'coinbase', 'kraken', 'bybit'])

test('drops unknown ids, removes duplicates and keeps the first four', () => {
  const r = parseCompareIds('binance,nope,binance,okx,coinbase,kraken,bybit', known)
  assert.deepEqual(r.ids, ['binance', 'okx', 'coinbase', 'kraken'])
  assert.deepEqual(r.dropped, ['nope', 'bybit'])
  assert.equal(r.ids.length, MAX_COMPARE)
})

test('rejects malformed ids and reports each once', () => {
  const r = parseCompareIds(' okx , <b>,<b>, ../x,,BINANCE', known)
  assert.deepEqual(r.ids, ['okx'])
  assert.deepEqual(r.dropped, ['<b>', '../x', 'BINANCE'])
})

test('fewer than two ids and empty input', () => {
  assert.deepEqual(parseCompareIds('binance', known), { ids: ['binance'], dropped: [] })
  assert.deepEqual(parseCompareIds(null, known), { ids: [], dropped: [] })
})
