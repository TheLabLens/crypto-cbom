// Audience paths (design §4.1). Pure data: texts live in i18n under aud.<id>.*, link building in pages/Paths.tsx.
import type { PageId } from './routes.ts'

export type AudienceId = 'newcomer' | 'exchange' | 'foundation' | 'researcher' | 'engineer' | 'pq' | 'contributor' | 'tools'
/** A link target. `hash` becomes ?section=<id>, because the route itself lives in the URL hash. */
export interface Target { page: PageId | 'external'; id?: string; query?: Record<string, string>; url?: string; hash?: string }
/** Texts: aud.<audience>.step.<key> and aud.<audience>.step.<key>.d */
export interface Step { key: string; to: Target; testid?: string }
export interface Example { kind: 'project' | 'library' | 'primitive'; id: string }
/** `section`: the audience section page that answers this audience in full (v6), linked above the steps. */
export interface Audience { id: AudienceId; icon: string; steps: Step[]; examples: Example[]; section?: PageId }

const REPO = 'https://github.com/TheLabLens/crypto-cbom'
const projects = (...ids: string[]): Example[] => ids.map((id) => ({ kind: 'project', id }))
const libraries = (...ids: string[]): Example[] => ids.map((id) => ({ kind: 'library', id }))
const primitives = (...ids: string[]): Example[] => ids.map((id) => ({ kind: 'primitive', id }))

export const AUDIENCES: Audience[] = [
  {
    id: 'newcomer', icon: '◎',
    steps: [
      { key: 'read', to: { page: 'method', query: { tab: 'guide' } } },
      { key: 'lookup', to: { page: 'project', id: 'binance' } },
      { key: 'words', to: { page: 'method', query: { tab: 'glossary' } } },
      { key: 'compare', to: { page: 'scores' } },
    ],
    examples: projects('binance', 'coinbase', 'ethereum', 'solana', 'metamask', 'uniswap-v3'),
  },
  {
    id: 'exchange', icon: '⇄', section: 'cex',
    steps: [
      { key: 'cex', to: { page: 'type', id: 'CEX' }, testid: 'step-compare-cex' },
      { key: 'custody', to: { page: 'type', id: 'Custody' } },
      { key: 'quantum', to: { page: 'quantum', query: { type: 'CEX' } } },
      { key: 'filter', to: { page: 'projects', query: { type: 'CEX' } } },
    ],
    examples: projects('binance', 'okx', 'coinbase', 'kraken', 'bitgo', 'fireblocks'),
  },
  {
    id: 'foundation', icon: '⬡', section: 'funders',
    steps: [
      { key: 'l2', to: { page: 'type', id: 'L2' }, testid: 'step-type-l2' },
      { key: 'l1', to: { page: 'type', id: 'L1' } },
      { key: 'weak', to: { page: 'directory' } },
      { key: 'single', to: { page: 'single-points' } },
      { key: 'export', to: { page: 'projects', query: { type: 'L2' } } },
    ],
    examples: projects('ethereum', 'arbitrum', 'base', 'solana'),
  },
  {
    id: 'researcher', icon: '⌕', section: 'builders',
    steps: [
      { key: 'single', to: { page: 'builders', query: { tab: 'single' } } },
      { key: 'libs', to: { page: 'libraries' } },
      { key: 'gaps', to: { page: 'lens', id: 'claim_vs_code_gap' } },
      { key: 'onchain', to: { page: 'onchain' } },
      { key: 'report', to: { page: 'contribute' } },
    ],
    examples: libraries('pkg:golang/github.com/crate-crypto/go-ipa', 'pkg:npm/%40noble/curves', 'pkg:npm/elliptic',
      'pkg:golang/github.com/supranational/blst'),
  },
  {
    id: 'engineer', icon: '⚙', section: 'builders',
    steps: [
      { key: 'families', to: { page: 'primitives' } },
      { key: 'pairing', to: { page: 'primitive', id: 'bn254-pairing' } },
      { key: 'matrix', to: { page: 'matrix' } },
      { key: 'method', to: { page: 'method' } },
    ],
    examples: primitives('ecdsa-secp256k1', 'ed25519', 'bn254-pairing', 'keccak-256', 'bls12-381-pairing'),
  },
  {
    id: 'pq', icon: '⚛',
    steps: [
      { key: 'overview', to: { page: 'quantum' } },
      { key: 'cex', to: { page: 'quantum', query: { type: 'CEX' } } },
      { key: 'ecdsa', to: { page: 'primitive', id: 'ecdsa-secp256k1' } },
      { key: 'pqc', to: { page: 'method', query: { tab: 'glossary', term: 'pqc' } } },
      { key: 'ai', to: { page: 'ai-math' } },
    ],
    examples: primitives('ecdsa-secp256k1', 'ed25519', 'rsa'),
  },
  {
    id: 'contributor', icon: '✎',
    steps: [
      { key: 'how', to: { page: 'contribute' } },
      { key: 'report', to: { page: 'project', id: 'binance' } },
      { key: 'library', to: { page: 'library', id: 'pkg:npm/%40noble/curves' } },
      { key: 'follow', to: { page: 'external', url: `${REPO}/issues?q=is%3Aissue+label%3Aintake` } },
    ],
    examples: projects('binance', 'okx'),
  },
  {
    id: 'tools', icon: '⌘',
    steps: [
      { key: 'mcp', to: { page: 'data', hash: 'mcp' } },
      { key: 'report', to: { page: 'project', id: 'ethereum', hash: 'use-data' } },
      { key: 'db', to: { page: 'external', url: `${REPO}/releases` } },
      { key: 'files', to: { page: 'data', hash: 'files' } },
    ],
    examples: projects('ethereum', 'binance'),
  },
]
