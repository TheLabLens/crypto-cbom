import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import type { Algorithm, Summary } from '../data.ts'
import { en } from '../i18n/en.ts'
import { zh } from '../i18n/zh.ts'
import { replacementKeys, replacementKind, replacementLabelKey } from './pq.ts'

const summary = JSON.parse(fs.readFileSync(new URL('./__fixtures__/summary-small.json', import.meta.url), 'utf8')) as Summary
const a = (quantum: Algorithm['quantum'], primitive: string) => ({ quantum, primitive })

test('maps each row of the replacement table', () => {
  for (const p of ['Signature', 'MPC-TSS']) assert.equal(replacementKind(a('vulnerable_shor', p)), 'sig')
  for (const p of ['KEM', 'Key-Agreement', 'Encryption']) assert.equal(replacementKind(a('vulnerable_shor', p)), 'kem')
  assert.equal(replacementKind(a('vulnerable_shor', 'KDF')), 'sig')
  assert.deepEqual(replacementKeys(a('vulnerable_shor', 'KDF')), ['pq.sig', 'pq.kdf.note'])
  for (const p of ['Hash', 'ZK-Proof', 'Commitment', 'VRF', 'Other', 'SomethingNew']) assert.equal(replacementKind(a('vulnerable_shor', p)), 'proof')
  assert.equal(replacementKind(a('vulnerable_grover', 'Hash')), 'symmetric')
  assert.deepEqual(replacementKeys(a('vulnerable_grover', 'Hash')), ['pq.sym'])
  assert.equal(replacementKind(a('quantum_safe', 'Signature')), 'none')
  assert.equal(replacementKind(a('unknown', 'Hash')), 'none')
})

test('every Shor-breakable or Grover-weakened primitive in the fixture has a replacement', () => {
  const exposed = summary.algorithms.filter((x) => x.quantum === 'vulnerable_shor' || x.quantum === 'vulnerable_grover')
  assert.ok(exposed.length > 0)
  assert.deepEqual(exposed.filter((x) => replacementKind(x) === 'none').map((x) => x.id), [])
})
test('replacementLabelKey names the kind of every replacement', () => {
  assert.equal(replacementLabelKey(a('vulnerable_shor', 'Signature')), 'pq.kind.sig')
  assert.equal(replacementLabelKey(a('vulnerable_shor', 'KEM')), 'pq.kind.kem')
  assert.equal(replacementLabelKey(a('vulnerable_shor', 'ZK-Proof')), 'pq.kind.proof')
  assert.equal(replacementLabelKey(a('vulnerable_grover', 'Hash')), 'pq.kind.symmetric')
  assert.equal(replacementLabelKey(a('quantum_safe', 'Hash')), 'pq.kind.none')
})
test('every pq.kind key exists in both dictionaries', () => {
  for (const k of ['sig', 'kem', 'proof', 'symmetric', 'none']) {
    assert.ok((zh as Record<string, string>)[`pq.kind.${k}`], `zh pq.kind.${k}`)
    assert.ok((en as Record<string, string>)[`pq.kind.${k}`], `en pq.kind.${k}`)
  }
})
