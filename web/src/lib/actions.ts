// "What would improve this" and "Help us check" rules for the report card (design §6.2).
// Suggestions are derived from the scoring factors in the project shard; they are not an audit.
import { libName, type Algorithm, type Factor, type ProjectScore } from '../data.ts'
import { replacementKind } from './pq.ts'

export type SuggestionLink =
  | { kind: 'primitive'; id: string }
  | { kind: 'library'; id: string }
  | { kind: 'intake'; form: 'dependency' | 'project' }
export interface Suggestion {
  code: string
  /** i18n key */
  text: string
  /** Placeholder values; `zone` holds a function-zone id that the caller translates with purpose.<zone>. */
  vars: Record<string, string>
  link?: SuggestionLink
  delta: number
}

const DIM_ORDER = { Q: 0, S: 1, F: 2, C: 3 } as const
const KIND_ORDER = ['sig', 'kem', 'proof', 'other'] as const
type QKind = (typeof KIND_ORDER)[number]
const Q_TEXT: Record<QKind, string> = { sig: 'act.q_sign', kem: 'act.q_kex', proof: 'act.q_proof', other: 'act.q_other' }
const F_TEXT: Record<string, string> = {
  'f.cause_pairing': 'act.f_pairing', 'f.cause_algebraic': 'act.f_algebraic', 'f.trusted_setup': 'act.f_setup',
  'f.nonce_reuse': 'act.f_nonce', 'f.legacy': 'act.f_legacy', 'f.exploratory_watch': 'act.f_watch',
}
const CHECK_FORM: Record<string, 'dependency' | 'project'> = {
  'c.no_anchor': 'dependency', 'c.no_corroboration': 'dependency', 'c.unsupported_manifest': 'dependency',
  'c.dep_incomplete': 'dependency', 'c.skipped_manifest': 'dependency',
  'c.inactive_repos': 'project', 'c.no_code_scan': 'project', 'c.closed_source_component': 'project',
}
const WATCH = new Set(['s.pq_single_lib', 'f.pq_watch'])
const LIMIT = 3

/** Function zone a suggestion names: the first function of the wanted class, else the first function. */
export function zoneFor(f: Pick<Factor, 'functions'>, cls?: string): string | undefined {
  return (cls ? f.functions.find((fn) => fn.class === cls) : undefined)?.zone ?? f.functions[0]?.zone
}

interface Ctx { algoById: Map<string, Algorithm> }
interface Ranked extends Suggestion { dim: Factor['dim']; rank: number; kind: number; dedupe: string }

export function suggestions(score: Pick<ProjectScore, 'factors'>, idx: Ctx, sep = ', '): { improve: Suggestion[]; check: Suggestion[] } {
  const name = (id: string) => idx.algoById.get(id)?.name ?? id
  const list = (ids: string[]) => ids.slice(0, 3).map(name).join(sep)
  const ranked: Ranked[] = []
  const push = (f: Factor, kind: number, s: Omit<Suggestion, 'code' | 'delta'>, key: string) =>
    ranked.push({ ...s, code: f.code, delta: f.delta, dim: f.dim, rank: f.rank, kind, dedupe: `${s.text}|${key}` })
  for (const f of score.factors) {
    if (f.dim === 'C' || !(f.delta > 0) || WATCH.has(f.code)) continue
    if (f.dim === 'Q') {
      const shor = f.algos.filter((a) => idx.algoById.get(a)?.quantum === 'vulnerable_shor')
      const groups = new Map<QKind, string[]>()
      for (const a of shor) {
        const k = replacementKind(idx.algoById.get(a)!)
        const q: QKind = k === 'sig' || k === 'kem' || k === 'proof' ? k : 'other'
        groups.set(q, [...(groups.get(q) ?? []), a])
      }
      if (!groups.size) groups.set('other', f.algos)
      for (const q of KIND_ORDER) {
        const ids = groups.get(q)
        if (!ids?.length) continue
        const vars: Record<string, string> = { algos: list(ids) }
        if (q === 'sig') vars.zone = zoneFor(f, 'sign') ?? ''
        push(f, KIND_ORDER.indexOf(q), { text: Q_TEXT[q], vars, link: { kind: 'primitive', id: ids[0] } }, ids[0])
      }
    } else if (f.code === 's.single_lib' || f.code === 's.single_lib_sole') {
      const lib = f.lib ?? f.event
      push(f, 3, { text: 'act.s_lib', vars: { lib: libName(lib), zone: zoneFor(f) ?? '' }, link: { kind: 'library', id: lib } }, lib)
    } else {
      const first = f.algos[0] ?? f.algo ?? undefined
      push(f, 3, { text: F_TEXT[f.code] ?? 'act.generic', vars: { algos: list(f.algos.length ? f.algos : f.algo ? [f.algo] : []) },
        link: first ? { kind: 'primitive', id: first } : undefined }, first ?? f.code)
    }
  }
  ranked.sort((a, b) => b.delta - a.delta || DIM_ORDER[a.dim] - DIM_ORDER[b.dim] || a.rank - b.rank || a.kind - b.kind)
  const seen = new Set<string>()
  const improve: Suggestion[] = []
  for (const r of ranked) {
    if (seen.has(r.dedupe)) continue
    seen.add(r.dedupe)
    const { code, text, vars, link, delta } = r
    improve.push({ code, text, vars, link, delta })
    if (improve.length === LIMIT) break
  }
  const check: Suggestion[] = score.factors.filter((f) => f.dim === 'C').sort((a, b) => a.rank - b.rank).map((f) => ({
    code: f.code, text: CHECK_FORM[f.code] ? `chk.${f.code}` : 'chk.generic', vars: {}, delta: f.delta,
    link: { kind: 'intake' as const, form: CHECK_FORM[f.code] ?? 'project' },
  }))
  for (const f of score.factors) {
    if (f.code === 's.pq_single_lib') {
      const lib = f.lib ?? f.event
      check.push({ code: f.code, text: 'chk.watch.pq_lib', vars: { lib: libName(lib) }, delta: f.delta, link: { kind: 'library', id: lib } })
    } else if (f.code === 'f.pq_watch') {
      const first = f.algos[0] ?? f.algo ?? undefined
      check.push({ code: f.code, text: 'chk.watch.pq', vars: { algos: list(f.algos) }, delta: f.delta, link: first ? { kind: 'primitive', id: first } : undefined })
    }
  }
  return { improve, check: check.slice(0, LIMIT) }
}
