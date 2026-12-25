import { useStore } from '../store'
import { en } from './en'
import { zh } from './zh'

export type Lang = 'zh' | 'en'

export type Key = keyof typeof zh
const dicts: Record<Lang, Record<Key, string>> = { zh, en }

const CATEGORY: Record<string, [string, string]> = {
  L1: ['公链 L1', 'Layer 1'], L2: ['二层 L2', 'Layer 2'], Bridge: ['跨链桥', 'Bridges'], ZK: ['零知识', 'ZK'],
  DeFi: ['DeFi', 'DeFi'], Infra: ['基础设施', 'Infrastructure'], Wallet: ['钱包', 'Wallets'], Other: ['其他', 'Other'],
  CEX: ['中心化交易所', 'Exchanges (CEX)'], Custody: ['托管机构', 'Custodians'], Privacy: ['隐私', 'Privacy'],
}
const FAMILY: Record<string, [string, string]> = {
  ECC: ['椭圆曲线', 'Elliptic curve'], Pairing: ['配对', 'Pairing'], Lattice: ['格', 'Lattice'], 'Hash-based': ['哈希', 'Hash-based'],
  Symmetric: ['对称密码', 'Symmetric'], RSA: ['RSA', 'RSA'], Isogeny: ['同源', 'Isogeny'], 'Code-based': ['编码', 'Code-based'],
  ZK: ['零知识', 'ZK & Proofs'], 'Finite-field': ['有限域', 'Finite field'], Other: ['其他', 'Other'],
}
const PRIMITIVE: Record<string, [string, string]> = {
  Signature: ['签名', 'Signature'], Hash: ['哈希', 'Hash'], 'ZK-Proof': ['零知识证明', 'ZK proof'], Commitment: ['承诺', 'Commitment'],
  KDF: ['密钥派生', 'KDF'], Encryption: ['加密', 'Encryption'], VRF: ['可验证随机函数', 'VRF'], 'MPC-TSS': ['门限签名', 'MPC / TSS'],
  KEM: ['密钥封装', 'KEM'], MAC: ['消息认证码', 'MAC'], 'Key-Agreement': ['密钥协商', 'Key agreement'], Other: ['其他', 'Other'],
}

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>) {
  let s = dicts[lang][key] ?? key
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v))
  return s
}
export function useT() {
  const lang = useStore((s) => s.lang)
  const pick = (table: Record<string, [string, string]>, k: string) => table[k]?.[lang === 'zh' ? 0 : 1] ?? k
  return {
    lang,
    t: (key: Key | (string & {}), vars?: Record<string, string | number>) => translate(lang, key as Key, vars),
    category: (k: string) => pick(CATEGORY, k),
    family: (k: string) => pick(FAMILY, k),
    primitive: (k: string) => pick(PRIMITIVE, k),
    // Older exports omit some counts, including methodology source_repos and onchain_projects.
    num: (n: number | null | undefined) => n == null ? '—' : n.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US'),
    pct: (n: number | null | undefined) => (n == null ? '—' : `${(n * 100).toFixed(1)}%`),
  }
}
