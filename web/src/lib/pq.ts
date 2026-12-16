// Post-quantum knowledge shared by the primitive, quantum and compare pages and the next-step rules (design §9.3).
import type { Algorithm } from '../data.ts'

/** Post-quantum primitives in the catalogue. */
export const PQ_IDS: ReadonlySet<string> = new Set([
  'ml-dsa-44', 'ml-dsa-65', 'ml-dsa-87', 'ml-kem', 'slh-dsa', 'falcon', 'dilithium', 'kyber', 'sphincs-plus',
])

export type ReplacementKind = 'sig' | 'kem' | 'proof' | 'symmetric' | 'none'

const SIG = new Set(['Signature', 'MPC-TSS', 'KDF'])
const KEM = new Set(['KEM', 'Key-Agreement', 'Encryption'])

export function replacementKind(a: Pick<Algorithm, 'quantum' | 'primitive'>): ReplacementKind {
  if (a.quantum === 'vulnerable_grover') return 'symmetric'
  if (a.quantum !== 'vulnerable_shor') return 'none'
  if (SIG.has(a.primitive)) return 'sig'
  if (KEM.has(a.primitive)) return 'kem'
  return 'proof'
}

/** i18n keys of the replacement text: the main text plus an optional note (KDF keys are replaced with their signature scheme). */
export function replacementKeys(a: Pick<Algorithm, 'quantum' | 'primitive'>): string[] {
  const kind = replacementKind(a)
  if (kind === 'none') return []
  const main = `pq.${kind === 'symmetric' ? 'sym' : kind}`
  return a.primitive === 'KDF' && kind === 'sig' ? [main, 'pq.kdf.note'] : [main]
}
/** i18n key of the short replacement label shown in tables (design §5.9): pq.kind.<kind>. */
export function replacementLabelKey(a: Pick<Algorithm, 'quantum' | 'primitive'>): string {
  return `pq.kind.${replacementKind(a)}`
}
