import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseMarkup, plainText } from './markup.ts'

test('plain text stays one segment', () => {
  assert.deepEqual(parseMarkup('No markup here.'), [{ kind: 'text', text: 'No markup here.' }])
})

test('empty input gives no segments', () => {
  assert.deepEqual(parseMarkup(''), [])
})

test('terms and entities between text', () => {
  assert.deepEqual(parseMarkup('还相当于有 2 个[[term:standard-issue|标准问题]]。'), [
    { kind: 'text', text: '还相当于有 2 个' },
    { kind: 'term', id: 'standard-issue', text: '标准问题' },
    { kind: 'text', text: '。' },
  ])
})

test('library ids keep their colons, slashes and percent escapes', () => {
  assert.deepEqual(parseMarkup('[[lib:pkg:npm/%40stablelib/x25519|@stablelib/x25519]] and [[lib:pkg:cargo/milhouse|milhouse]]'), [
    { kind: 'lib', id: 'pkg:npm/%40stablelib/x25519', text: '@stablelib/x25519' },
    { kind: 'text', text: ' and ' },
    { kind: 'lib', id: 'pkg:cargo/milhouse', text: 'milhouse' },
  ])
})

test('repo ids and adjacent markers', () => {
  assert.deepEqual(parseMarkup('[[algo:kzg|KZG]][[repo:hyperliquid/hyperliquid-dex/node|hyperliquid-dex/node]]'), [
    { kind: 'algo', id: 'kzg', text: 'KZG' },
    { kind: 'repo', id: 'hyperliquid/hyperliquid-dex/node', text: 'hyperliquid-dex/node' },
  ])
})

test('a marker without a label shows its id', () => {
  assert.deepEqual(parseMarkup('see [[term:pqc]]'), [{ kind: 'text', text: 'see ' }, { kind: 'term', id: 'pqc', text: 'pqc' }])
})

test('unknown kinds and malformed markers stay text', () => {
  assert.deepEqual(parseMarkup('a [[foo:bar|baz]] b [[term:x|unclosed'), [{ kind: 'text', text: 'a [[foo:bar|baz]] b [[term:x|unclosed' }])
  assert.deepEqual(parseMarkup('[[term|no id]] [[term:]]'), [{ kind: 'text', text: '[[term|no id]] [[term:]]' }])
})

test('plainText drops the markup and keeps labels', () => {
  assert.equal(plainText('依赖[[term:quantum|量子计算机]]可以破解的[[algo:ecdsa|ECDSA]]'), '依赖量子计算机可以破解的ECDSA')
})
