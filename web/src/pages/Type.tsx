import { useEffect, useMemo, useState } from 'react'
import { CompareBar, CompareCheck, useCompareSelection } from '../components/CompareBar'
import { Segmented } from '../components/kit'
import { GradeBadge, GradeStrip } from '../components/report'
import { Bars, Loading, Notice, PageHead, Reveal, Section, StatStrip, useAsync } from '../components/ui'
import { EV, libName, loadIndexed, loadLibVersions, type Indexed, type ProjectSummary, type ScoreView } from '../data'
import { groupSinglePoints, summaryIsComplete, type SpRow } from '../lib/groupSinglePoints'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { gradeCounts } from './Directory'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search

function categoryStats(idx: Indexed, cat: string) {
  const projects = idx.summary.projects.filter((p) => p.category === cat)
  const use = new Map<string, number>()
  for (const p of projects) for (const [i, m] of p.e) {
    if (!(m & PROD)) continue
    const a = idx.summary.algorithms[i]
    use.set(a.id, (use.get(a.id) ?? 0) + 1)
  }
  return { projects, top: [...use].sort((a, b) => b[1] - a[1]) }
}

/** One plain sentence per project from its summary score: the dimension that drives its risk, or why it has no grade. */
export function keySentence(s: ScoreView | undefined, t: ReturnType<typeof useT>['t'], plain = false) {
  if (!s) return t('status.unscored')
  if (s.status !== 'scored') return t(`status.${s.status}.short`)
  const [k, v] = ([['s', s.s], ['f', s.f], ['q', s.q]] as const).reduce((a, b) => (b[1] > a[1] ? b : a))
  if (v === 0) return t('key.none')
  if (k === 'q' && s.s === 0 && s.f === 0) return t('key.qOnly')
  return plain ? t(`key.${k}.plain`) : t(`key.${k}`, { v })
}

const CARD_LIMIT = 12
type SpState = { rows: SpRow[]; partial: boolean } | null

/** Single-point libraries of the group: from the summary when it is complete, else from lib-versions.json (design §8.4). */
function useGroupSinglePoints(idx: Indexed | undefined, ids: Set<string> | null): SpState {
  const [state, setState] = useState<SpState>(null)
  const complete = idx ? summaryIsComplete(idx.summary.single_points) : true
  useEffect(() => {
    if (!idx || !ids) return
    const fromSummary = () => groupSinglePoints(ids, { kind: 'summary', sp: idx.summary.single_points })
    if (complete) { setState({ rows: fromSummary(), partial: false }); return }
    let live = true
    setState(null)
    loadLibVersions().then((lv) => live && setState({ rows: groupSinglePoints(ids, { kind: 'versions', lv }), partial: false }),
      () => live && setState({ rows: fromSummary(), partial: true }))
    return () => { live = false }
  }, [idx, ids, complete])
  return state
}

export default function TypePage({ id }: { id: string }) {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category } = useT()
  const theme = useStore((s) => s.theme)
  const mode = useStore((s) => s.mode)
  const [order, setOrder] = useState<'risk' | 'name'>('risk')
  // Large groups show the first 12 cards until the visitor asks for all, so the page stays short on phones.
  const [all, setAll] = useState(false)
  const sel = useCompareSelection()
  const stats = useMemo(() => (data ? categoryStats(data, id) : null), [data, id])
  const ids = useMemo(() => (stats ? new Set(stats.projects.map((p) => p.id)) : null), [stats])
  const sp = useGroupSinglePoints(data, ids)
  if (!data || !stats) return <Loading error={error} />
  const pal = palette(theme)
  const score = (p: ProjectSummary) => data.scores.get(p.id)
  const cards = [...stats.projects].sort(order === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => (score(b)?.r ?? -1) - (score(a)?.r ?? -1) || a.name.localeCompare(b.name))
  const eco = (lib: string) => lib.match(/^pkg:([^/]+)\//)?.[1] ?? ''
  return (
    <div className="page">
      <PageHead kicker={t('nav.types')} title={category(id)} lede={t(`type.${id}.d`)}>
        <div className="head-actions">
          <a className="btn" href={href(lang, 'projects', '', { type: id })}>{t('type.filter')} <span className="arrow">→</span></a>
          <a className="btn" href={href(lang, 'directory')}>{t('page.directory')}</a>
        </div>
      </PageHead>
      <StatStrip items={[[stats.projects.length, t('stat.projects')], [stats.projects.reduce((s, p) => s + p.repos, 0), t('stat.repos')],
        [stats.top.length, t('stat.primitives')], [stats.projects.filter((p) => p.code).length, t('stat.scanned')]]} />
      <div className="mix-row"><span className="tag">{t('type.grades')}</span><GradeStrip counts={gradeCounts(data, id)} /></div>
      <Section title={t('type.cards')} lede={t('type.cards.d')}
        aside={<Segmented label={t('type.sort')} value={order} onChange={setOrder} options={[{ value: 'risk', label: t('type.sort.risk') }, { value: 'name', label: t('type.sort.name') }]} />}>
        <div className="pcard-grid">
          {(all ? cards : cards.slice(0, CARD_LIMIT)).map((p, i) => {
            const s = score(p)
            return (
              <Reveal key={p.id} delay={Math.min(i, 12) * 0.025}>
                <div className="pcard-wrap">
                  <a className="pcard" href={href(lang, 'project', p.id)} data-project={p.id}>
                    <span className="pcard-top"><span className="cell-strong">{p.name}</span><GradeBadge grade={s?.grade ?? null} scope={s?.scope} size="sm" /></span>
                    <span className="pcard-key small muted">{keySentence(s, t, mode === 'plain')}</span>
                    <span className="pcard-purposes">{p.purposes.map(([pi, n]) => (
                      <span key={pi} className="chip" style={{ ['--c' as string]: 'var(--text-3)' }}>{t(`purpose.${data.summary.taxonomy.purposes[pi]}`)} {n}</span>
                    ))}</span>
                  </a>
                  <CompareCheck id={p.id} name={p.name} sel={sel} className="pcard-check" />
                </div>
              </Reveal>
            )
          })}
        </div>
        {cards.length > CARD_LIMIT && (
          <button type="button" className="btn show-all" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? t('type.showLess') : t('type.showAll', { n: cards.length })}
          </button>
        )}
      </Section>
      <Section id="group-single-points" testid="group-single-points" title={t('grp.sp')} lede={t('grp.sp.d')}
        aside={<a className="btn" href={href(lang, 'projects', '', { type: id })} data-testid="group-filter">{t('grp.sp.filter')} <span className="arrow">→</span></a>}>
        {sp?.partial && <Notice>{t('grp.sp.partial')}</Notice>}
        {!sp ? <div className="sp-placeholder" aria-hidden="true" /> : sp.rows.length ? (
          <Bars rows={sp.rows.map((r) => ({ key: r.lib, label: libName(r.lib), sub: eco(r.lib), value: r.n, color: 'var(--ev-dep)', href: href(lang, 'library', r.lib) }))} />
        ) : <p className="faint">{t('grp.sp.none')}</p>}
      </Section>
      <Section title={t('eco.top')} lede={t('type.top.d')} aside={<span className="legend compact">{(['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const).map((q) => (
        <span key={q} className="legend-item" style={{ color: pal.q[q] }}><span className="swatch" /><span className="muted">{t(`q.${q}`)}</span></span>
      ))}</span>}>
        <Bars rows={stats.top.slice(0, 16).map(([a, n]) => {
          const al = data.algoById.get(a)!
          return { key: a, label: al.name, value: n, color: pal.q[al.quantum], href: href(lang, 'primitive', a) }
        })} />
      </Section>
      <CompareBar sel={sel} />
    </div>
  )
}
