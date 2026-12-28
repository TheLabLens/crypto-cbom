// Model and shared cells of the funders section (v6 design-5 §8.3).
import { quantumKeys } from '../../components/Catalog'
import { ProjectName } from '../../components/ProjectLogo'
import { qColor } from '../../components/ui'
import type { Indexed, Library } from '../../data'
import { useT } from '../../i18n'
import { pkgEco, pkgName } from '../../lib/deps'
import { directionOrder, libRows, type Direction, type Funders, type Kind, type LibRow, type Post } from '../../lib/funders'
import { href } from '../../router'
import type { PageId } from '../../routes'

export interface Model {
  idx: Indexed; d: Funders; libs: Map<string, Library>; rows: LibRow[]; order: Direction[]; post: Map<string, Post>
}
export function buildModel(idx: Indexed, d: Funders, libs: Library[] | null): Model {
  return { idx, d, libs: new Map((libs ?? []).map(l => [l.id, l])), rows: libRows(d, libs), order: directionOrder(d),
    post: new Map(d.posts.map(p => [p.id, p])) }
}

export const KIND_COLOR: Record<Kind, string> = { research: 'var(--ev-source)', migration: 'var(--q-shor)', engineering: 'var(--ev-dep)' }
export const CATEGORY_COLOR = ['var(--ev-dep)', 'var(--ev-onchain)', 'var(--ev-source)', 'var(--ev-search)', 'var(--ev-path)',
  'var(--ev-claim)', 'var(--q-shor)', 'var(--q-safe)', 'var(--accent)', 'var(--text-2)', 'var(--line-strong)']

/** Points with one decimal and the locale's thousands separator, as the article facts print them. */
export function usePts() {
  const { lang } = useT()
  const loc = lang === 'zh' ? 'zh-CN' : 'en-US'
  const pts = (v: number | null | undefined) => v == null ? '—' : v.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return { pts, share: (v: number | null | undefined) => v == null ? '—' : `${pts(v)}%` }
}

export function KindChip({ kind }: { kind: Kind }) {
  const { t } = useT()
  return <span className="chip dot fund-kind" style={{ ['--c' as string]: KIND_COLOR[kind] }} data-kind={kind}>{t(`fund.kind.${kind}`)}</span>
}

export function AlgoLinks({ m, algos, n = 3 }: { m: Model; algos: string[]; n?: number }) {
  const { t, lang } = useT()
  if (!algos.length) return <span className="faint">—</span>
  return <span className="cat-algos">
    {algos.slice(0, n).map(id => {
      const a = m.idx.algoById.get(id)
      const q = a?.quantum ?? 'unknown'
      return <a key={id} href={href(lang, 'primitive', id)} title={`${a?.name ?? id} · ${t(quantumKeys[q])}`} onClick={e => e.stopPropagation()}>
        <i style={{ background: qColor(q) }} /><span className="ellipsis">{a?.name ?? id}</span></a>
    })}
    {algos.length > n && <span className="muted small" title={algos.slice(n).join(', ')}>+{algos.length - n}</span>}
  </span>
}

export function LibLink({ m, id }: { m: Model; id: string }) {
  const { lang } = useT()
  return <span className="eth-lib fund-lib">
    <a className="mono ellipsis" href={href(lang, 'builders', '', { tab: 'impact', lib: id })} title={m.libs.get(id)?.name ?? id} onClick={e => e.stopPropagation()}>
      {pkgName(id)}</a>
    <span className="cat-eco">{pkgEco(id)}</span>
  </span>
}

/** Project cell; an id missing from summary.json renders as plain text. */
export function ProjectCell({ m, id }: { m: Model; id: string }) {
  const { lang } = useT()
  const p = m.idx.projectById.get(id)
  if (!p) return <span className="mono">{id}</span>
  return <a className="cell-strong" href={href(lang, 'project', id)} onClick={e => e.stopPropagation()}><ProjectName id={id} name={p.name} size={16} /></a>
}

/** Label and target of one direction link (Ethereum concern, AI-math, method, quantum, exchanges). */
export function DirectionLink({ link }: { link: Direction['links'][number] }) {
  const { t, lang } = useT()
  const label = link.title ? t('fund.link.concern', { title: link.title[lang] }) : t(`page.${link.page}`)
  return <a href={href(lang, link.page as PageId, '', Object.keys(link.query).length ? link.query : undefined)}>{label} →</a>
}

/** The data-gap list, with the numbers the counts give appended (overview row 4 and the method tab). */
export function Gaps({ m }: { m: Model }) {
  const { t, lang, num } = useT()
  const c = m.d.counts
  const extra = (id: string) => {
    if (id === 'upstream') return t('fund.gap.upstream', { known: num(c.upstream_known), libs: num(c.libs), repo: num(c.with_repo_url) })
    if (id === 'cap') return c.dropped_s != null ? t('fund.gap.cap', { s: num(c.dropped_s), f: num(c.dropped_f) }) : ''
    return ''
  }
  return <ul className="fund-gaps" data-testid="fund-gaps">
    {m.d.gaps.map(g => <li key={g.id} data-gap={g.id}>{g.text[lang]}{extra(g.id) && <span className="muted"> {extra(g.id)}</span>}</li>)}
  </ul>
}
