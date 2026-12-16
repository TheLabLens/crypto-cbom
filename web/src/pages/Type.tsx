import { useMemo } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { GradeBadge, GradeStrip } from '../components/report'
import { Bars, Loading, PageHead, Reveal, Section, StatStrip, useAsync } from '../components/ui'
import { EV, loadIndexed, type Indexed, type ProjectSummary, type ScoreView } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { gradeCounts } from './Directory'
import { DimMini } from './Projects'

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

export default function TypePage({ id }: { id: string }) {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const theme = useStore((s) => s.theme)
  const mode = useStore((s) => s.mode)
  const stats = useMemo(() => (data ? categoryStats(data, id) : null), [data, id])
  if (!data || !stats) return <Loading error={error} />
  const pal = palette(theme)
  const score = (p: ProjectSummary) => data.scores.get(p.id)
  const cards = [...stats.projects].sort((a, b) => (score(b)?.r ?? -1) - (score(a)?.r ?? -1))
  const cols: Column<ProjectSummary>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(140px, 2fr)', render: (p) => <span className="cell-strong">{p.name}</span>, sort: (p) => p.name },
    { key: 'grade', header: t('tbl.grade'), width: '76px', render: (p) => <GradeBadge grade={score(p)?.grade ?? null} scope={score(p)?.scope} size="sm" />, sort: (p) => score(p)?.r ?? -1 },
    { key: 'r', header: t('tbl.risk'), width: '68px', align: 'right', render: (p) => <span className="num">{score(p)?.r.toFixed(1) ?? '—'}</span>, sort: (p) => score(p)?.r ?? -1 },
    { key: 'dims', header: t('tbl.dims'), width: '110px', render: (p) => <DimMini s={score(p)} /> },
    { key: 'n', header: t('tbl.primitives'), width: '88px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
  ]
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
      <Section title={t('type.cards')} lede={t('type.cards.d')}>
        <div className="pcard-grid">
          {cards.map((p, i) => {
            const s = score(p)
            return (
              <Reveal key={p.id} delay={Math.min(i, 12) * 0.025}>
                <a className="pcard" href={href(lang, 'project', p.id)}>
                  <span className="pcard-top"><span className="cell-strong">{p.name}</span><GradeBadge grade={s?.grade ?? null} scope={s?.scope} size="sm" /></span>
                  <span className="pcard-key small muted">{keySentence(s, t, mode === 'plain')}</span>
                  <span className="pcard-purposes">{p.purposes.map(([pi, n]) => (
                    <span key={pi} className="chip" style={{ ['--c' as string]: 'var(--text-3)' }}>{t(`purpose.${data.summary.taxonomy.purposes[pi]}`)} {n}</span>
                  ))}</span>
                </a>
              </Reveal>
            )
          })}
        </div>
      </Section>
      <div className="two-col section">
        <div>
          <h2 className="sub-h">{t('eco.top')}</h2>
          <Bars rows={stats.top.slice(0, 16).map(([a, n]) => {
            const al = data.algoById.get(a)!
            return { key: a, label: al.name, value: n, color: pal.q[al.quantum], href: href(lang, 'primitive', a) }
          })} />
        </div>
        <div>
          <h2 className="sub-h">{t('page.projects')}</h2>
          <DataTable rows={stats.projects} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))} initialSort={{ key: 'r', desc: true }} height={560} />
        </div>
      </div>
    </div>
  )
}
