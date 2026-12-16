import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Algorithm, Factor } from '../data.ts'
import { suggestions, zoneFor } from './actions.ts'

// Algorithms named by the two real factor rows below (id, name, quantum, primitive as exported).
const ALGOS: [string, string, Algorithm['quantum'], string][] = [
  ['bip340', 'BIP340', 'vulnerable_shor', 'Signature'], ['ecdh-secp256k1', 'ECDH over secp256k1', 'vulnerable_shor', 'Key-Agreement'],
  ['ecdsa-p256', 'ECDSA-P256', 'vulnerable_shor', 'Signature'], ['ecdsa-secp256k1', 'ECDSA-SECP256K1', 'vulnerable_shor', 'Signature'],
  ['ecvrf', 'ECVRF', 'vulnerable_shor', 'VRF'], ['ed25519', 'ED25519', 'vulnerable_shor', 'Signature'],
  ['frost', 'FROST threshold Schnorr signatures', 'vulnerable_shor', 'MPC-TSS'], ['x25519', 'X25519', 'vulnerable_shor', 'Key-Agreement'],
  ['merkle-mountain-range', 'Merkle mountain range', 'vulnerable_grover', 'Commitment'], ['merkle-tree', 'Merkle hash-tree commitment', 'vulnerable_grover', 'Commitment'],
  ['poseidon', 'POSEIDON', 'unknown', 'Hash'], ['sha-256', 'SHA-256', 'vulnerable_grover', 'Hash'],
  ['bn254-pairing', 'BN254-PAIRING', 'vulnerable_shor', 'Other'], ['rsa', 'RSA', 'vulnerable_shor', 'Signature'],
  ['bulletproofs', 'Bulletproofs range proofs', 'vulnerable_shor', 'ZK-Proof'], ['groth16', 'GROTH16', 'vulnerable_shor', 'ZK-Proof'],
  ['keccak-256', 'KECCAK-256', 'vulnerable_grover', 'Hash'], ['ml-dsa-65', 'ML-DSA-65', 'quantum_safe', 'Signature'],
]
const idx = { algoById: new Map(ALGOS.map(([id, name, quantum, primitive]) => [id, { id, name, quantum, primitive } as Algorithm])) }

// Binance's q.shor_signature and f.cause_pairing rows, copied from web/public/data/project/binance.json.
const BINANCE_Q: Factor = { dim: 'Q', rank: 1, code: 'q.shor_signature', event: 'quantum', algo: null, lib: null,
  algos: ['ed25519', 'rsa', 'groth16', 'bn254-pairing', 'poseidon', 'merkle-tree', 'merkle-mountain-range', 'sha-256'], p: 0.299, delta: 23.59,
  functions: [{ class: 'sign', zone: 'key_management', damage: 0.9 }, { class: 'proof', zone: 'proof_system', damage: 0.8 }, { class: 'sign', zone: 'sdk', damage: 0.6 }] }
const BINANCE_F: Factor = { dim: 'F', rank: 1, code: 'f.cause_pairing', event: 'cause:pairing_nfs', algo: null, lib: null,
  algos: ['groth16', 'bn254-pairing'], p: 0.101, delta: 6.224,
  functions: [{ class: 'proof', zone: 'proof_system', damage: 0.8 }, { class: 'other', zone: 'proof_system', damage: 0.3 }] }
// Trezor's q.shor_key_exchange row, copied from web/public/data/project/trezor.json.
const TREZOR_Q: Factor = { dim: 'Q', rank: 1, code: 'q.shor_key_exchange', event: 'quantum', algo: null, lib: null,
  algos: ['bulletproofs', 'ecdh-secp256k1', 'x25519', 'ecvrf', 'bip340', 'ecdsa-p256', 'ecdsa-secp256k1', 'ed25519', 'frost', 'merkle-tree'], p: 0.294, delta: 24.038,
  functions: [{ class: 'key_exchange', zone: 'wallet', damage: 0.72 }, { class: 'proof', zone: 'wallet', damage: 0.72 }, { class: 'commitment', zone: 'wallet', damage: 0.54 }] }

const f = (o: Partial<Factor>): Factor => ({ dim: 'F', rank: 1, code: 'f.legacy', event: 'x', algo: null, lib: null, algos: ['sha-256'], p: 0.1, delta: 1, functions: [{ class: 'other', zone: 'wallet', damage: 1 }], ...o })

test("Binance's Q factor splits into a signature and a proof suggestion", () => {
  const { improve } = suggestions({ factors: [BINANCE_Q, BINANCE_F] }, idx)
  assert.deepEqual(improve.map((s) => s.text), ['act.q_sign', 'act.q_proof', 'act.f_pairing'])
  assert.equal(improve[0].vars.algos, 'ED25519, RSA')
  assert.equal(improve[0].vars.zone, 'key_management')
  assert.deepEqual(improve[0].link, { kind: 'primitive', id: 'ed25519' })
  assert.equal(improve[1].vars.algos, 'GROTH16, BN254-PAIRING')
  assert.ok(!improve[0].vars.algos.includes('GROTH16'))
  assert.equal(improve[2].vars.algos, 'GROTH16, BN254-PAIRING')
})

test("Trezor's key-exchange factor names wallet for signatures and sends key agreement to ML-KEM", () => {
  const { improve } = suggestions({ factors: [TREZOR_Q] }, idx)
  assert.deepEqual(improve.map((s) => s.text), ['act.q_sign', 'act.q_kex', 'act.q_proof'])
  assert.equal(improve[0].vars.zone, 'wallet')
  assert.equal(improve[0].vars.algos, 'BIP340, ECDSA-P256, ECDSA-SECP256K1')
  assert.equal(improve[1].vars.algos, 'ECDH over secp256k1, X25519')
})

test('zoneFor picks the first function of the class, else the first function', () => {
  const row = f({ functions: [{ class: 'proof', zone: 'proof_system', damage: 1 }, { class: 'sign', zone: 'custody', damage: 1 }] })
  assert.equal(zoneFor(row, 'sign'), 'custody')
  assert.equal(zoneFor(row), 'proof_system')
  assert.equal(zoneFor(TREZOR_Q, 'sign'), 'wallet')
})

test('a Q factor without Shor-breakable algos gives act.q_other', () => {
  const { improve } = suggestions({ factors: [f({ dim: 'Q', code: 'q.shor_other', algos: ['sha-256', 'keccak-256'] })] }, idx)
  assert.deepEqual(improve.map((s) => [s.text, s.vars.algos]), [['act.q_other', 'SHA-256, KECCAK-256']])
})

test('every factor code maps to its rule, unknown codes are generic', () => {
  const codes: [string, string][] = [['f.cause_pairing', 'act.f_pairing'], ['f.cause_algebraic', 'act.f_algebraic'], ['f.trusted_setup', 'act.f_setup'],
    ['f.nonce_reuse', 'act.f_nonce'], ['f.legacy', 'act.f_legacy'], ['f.exploratory_watch', 'act.f_watch'], ['f.something_new', 'act.generic']]
  for (const [code, text] of codes) assert.equal(suggestions({ factors: [f({ code })] }, idx).improve[0].text, text)
  const s = suggestions({ factors: [f({ dim: 'S', code: 's.single_lib_sole', lib: 'pkg:npm/%40noble/curves', algos: [] })] }, idx).improve[0]
  assert.equal(s.text, 'act.s_lib')
  assert.equal(s.vars.lib, '@noble/curves')
  assert.deepEqual(s.link, { kind: 'library', id: 'pkg:npm/%40noble/curves' })
})

test('ordering: delta, then Q before S before F, then rank; at most three; duplicates removed', () => {
  const rows = [
    f({ code: 'f.legacy', delta: 5, rank: 2, algos: ['sha-256'] }),
    f({ code: 'f.nonce_reuse', delta: 5, rank: 1, algos: ['ecdsa-p256'] }),
    f({ dim: 'Q', code: 'q.shor_signature', delta: 5, rank: 3, algos: ['rsa'] }),
    f({ dim: 'S', code: 's.single_lib', delta: 5, lib: 'pkg:npm/elliptic', algos: [] }),
    f({ code: 'f.legacy', delta: 9, rank: 4, algos: ['sha-256'] }),
    f({ code: 'f.legacy', delta: 0, algos: ['keccak-256'] }),
  ]
  const { improve } = suggestions({ factors: rows }, idx)
  assert.deepEqual(improve.map((s) => s.text), ['act.f_legacy', 'act.q_sign', 'act.s_lib'])
  const eq = suggestions({ factors: rows.slice(0, 2) }, idx).improve
  assert.deepEqual(eq.map((s) => s.text), ['act.f_nonce', 'act.f_legacy'])
})

test('coverage gaps go to check in rank order, watch rows follow, limit three', () => {
  const { improve, check } = suggestions({ factors: [
    f({ dim: 'C', code: 'c.no_code_scan', rank: 2, delta: -3 }),
    f({ dim: 'C', code: 'c.unsupported_manifest', rank: 1, delta: -1 }),
    f({ dim: 'S', code: 's.pq_single_lib', lib: 'pkg:cargo/pqcrypto', delta: 0, algos: [] }),
    f({ code: 'f.pq_watch', delta: 0, algos: ['ml-dsa-65'] }),
  ] }, idx)
  assert.deepEqual(improve, [])
  assert.deepEqual(check.map((s) => s.text), ['chk.c.unsupported_manifest', 'chk.c.no_code_scan', 'chk.watch.pq_lib'])
  assert.deepEqual(check[0].link, { kind: 'intake', form: 'dependency' })
  assert.deepEqual(check[1].link, { kind: 'intake', form: 'project' })
  const only = suggestions({ factors: [f({ dim: 'C', code: 'c.new_gap', rank: 1 }), f({ code: 'f.pq_watch', delta: 0, algos: ['ml-dsa-65'] })] }, idx).check
  assert.deepEqual(only.map((s) => s.text), ['chk.generic', 'chk.watch.pq'])
  assert.equal(only[1].vars.algos, 'ML-DSA-65')
})
