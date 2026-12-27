import { SectionLink } from '../components/SectionLink'
import { ProjectName } from '../components/ProjectLogo'
import { useEffect, useMemo, useState } from 'react'
import { CompareBar, CompareCheck, useCompareSelection } from '../components/CompareBar'
import { DataTable, type Column } from '../components/DataTable'
import { Panel } from '../components/Panel'
import { GradeBadge, GradeStrip, keySentence } from '../components/report'
import { Bars, Loading, Notice, PageHead, Section, StatStrip, useAsync, useMedia } from '../components/ui'
import { ShareBar } from '../components/viz'
import { GRADES, libName, loadIndexed, loadLibVersions, type Indexed, type ProjectSummary } from '../data'
import { groupSinglePoints, summaryIsComplete, type SpRow } from '../lib/groupSinglePoints'
import { PROD, projectQuantum } from '../lib/qstate'
import { groupQuantumSplit } from '../lib/rollups'
import { QSTATES } from '../lib/quantumOption'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { gradeCounts } from './Directory'
import { DimMini } from './Projects'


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

const Q_COLOR = { exposed_nopq: 'var(--q-shor)', exposed_pq: 'var(--q-grover)', clear: 'var(--q-safe)' } as const

export default function TypePage({ id }: { id: string }) {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const theme = useStore((s) => s.theme)
  const mode = useStore((s) => s.mode)
  // The group summary sits in exactly one place: the head aside from 1100 px, under the head from 860 px, after the table on phones (design §5.8).
  const wideHead = useMedia('(min-width: 1100px)')
  const phone = useMedia('(max-width: 859px)')
  const sel = useCompareSelection()
  const stats = useMemo(() => (data ? categoryStats(data, id) : null), [data, id])
  const ids = useMemo(() => (stats ? new Set(stats.projects.map((p) => p.id)) : null), [stats])
  const sp = useGroupSinglePoints(data, ids)
  if (!data || !stats || !ids) return <Loading error={error} />
  const pal = palette(theme)
  const tax = data.summary.taxonomy
  const score = (p: ProjectSummary) => data.scores.get(p.id)
  const risk = (p: ProjectSummary) => { const s = score(p); return s && s.status !== 'unscored' ? s.r : -1 }
  const eco = (lib: string) => lib.match(/^pkg:([^/]+)\//)?.[1] ?? ''
  const parts = (p: ProjectSummary) => p.purposes.map(([pi, n]) => `${t(`purpose.${tax.purposes[pi]}`)} ${n}`).join(' · ')
  const split = groupQuantumSplit(data, ids)
  const summary = (
    <div className={`group-summary${wideHead ? '' : ' block'}`} data-testid="group-summary">
      <div className="gs-item"><span className="tag">{t('type.grades')}</span><GradeStrip counts={gradeCounts(data, id)} /></div>
      <div className="gs-item"><span className="tag">{t('tbl.quantum')}</span>
        <ShareBar compact={wideHead} segments={QSTATES.map((k) => ({ key: k, label: t(`qs.${k}`), short: t(`qs.${k}.short`), title: t(`qs.${k}`), value: split[k], color: Q_COLOR[k] }))} />
      </div>
      <StatStrip items={[[stats.projects.length, t('stat.projects')], [stats.projects.reduce((s, p) => s + p.repos, 0), t('stat.repos')],
        [stats.top.length, t('stat.primitives')], [stats.projects.filter((p) => p.code).length, t('stat.scanned')]]} />
    </div>
  )
  const cols: Column<ProjectSummary>[] = [
    { key: 'pick', header: '', width: '36px', render: (p) => (
      <span className="dt-check" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <CompareCheck id={p.id} name={p.name} sel={sel} />
      </span>
    ) },
    { key: 'name', header: t('tbl.name'), width: 'minmax(150px, 1.3fr)', sort: (p) => p.name.toLowerCase(),
      render: (p) => <a className="cell-strong" href={href(lang, 'project', p.id)} data-project={p.id} onClick={(e) => e.stopPropagation()}><ProjectName id={p.id} name={p.name} size={20} /></a> },
    { key: 'grade', header: t('tbl.grade'), width: '88px', render: (p) => <GradeBadge grade={score(p)?.grade ?? null} scope={score(p)?.scope} size="sm" />,
      sort: (p) => { const s = score(p); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'r', header: t('tbl.risk'), width: '68px', align: 'right', sort: risk,
      render: (p) => risk(p) < 0 ? <span className="faint">—</span> : <span className="num">{risk(p).toFixed(1)}</span> },
    { key: 'dims', header: t('type.col.dims'), width: '120px', render: (p) => <DimMini s={score(p)} /> },
    { key: 'driver', header: t('type.col.driver'), width: 'minmax(190px, 2fr)', render: (p) => {
      const s = keySentence(score(p), t, mode === 'plain')
      return <span className="driver ellipsis" title={s}>{s}</span>
    } },
    { key: 'parts', header: t('type.col.parts'), width: 'minmax(140px, 1.2fr)', sort: (p) => p.purposes.length,
      render: (p) => <span className="muted ellipsis" title={parts(p)}>{parts(p)}</span> },
    { key: 'repos', header: t('tbl.repos'), width: '72px', align: 'right', render: (p) => <span className="num">{num(p.repos)}</span>, sort: (p) => p.repos },
    { key: 'prims', header: t('tbl.primitives'), width: '108px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
    { key: 'shor', header: t('type.col.shor'), width: '64px', align: 'right', sort: (p) => projectQuantum(data, p).shor.length,
      render: (p) => <span className="num">{num(projectQuantum(data, p).shor.length)}</span> },
    { key: 'code', header: t('tbl.scanned'), width: '80px', sort: (p) => Number(p.code),
      render: (p) => p.code ? <span className="chip dot" style={{ ['--c' as string]: 'var(--ev-source)' }}>L3</span> : <span className="faint">—</span> },
  ]
  return (
    <div className="page">
      <PageHead kicker={t('nav.types')} title={category(id)} lede={t(`type.${id}.d`)} aside={wideHead ? summary : undefined}>
        <div className="head-actions">
          <a className="btn" href={href(lang, 'projects', '', { type: id })}>{t('type.filter')} <span className="arrow">→</span></a>
          <a className="btn" href={href(lang, 'directory')}>{t('page.directory')}</a>
        </div>
      </PageHead>
      {(id === 'CEX' || id === 'Custody') && <SectionLink page="cex" />}
      {!wideHead && !phone && summary}
      <Section first title={t('type.cards')}
        lede={t('type.cards.d')}
        aside={<span className="faint small"><span className="num">{num(stats.projects.length)}</span> {t('type.count')}</span>}>
        <Panel flush>
          <DataTable testid="type-projects" rows={stats.projects} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))}
            initialSort={{ key: 'r', desc: true }} maxHeight={640} minWidth={1120} sticky={2}
            legend={mode === 'plain' ? t('tbl.legend.risk') : undefined} />
        </Panel>
      </Section>
      {phone && summary}
      <div className="panel-pair section">
        <Panel id="group-single-points" testid="group-single-points" title={t('grp.sp')} lede={t('grp.sp.d')}
          actions={<a className="btn" href={href(lang, 'projects', '', { type: id })} data-testid="group-filter">{t('grp.sp.filter')} <span className="arrow">→</span></a>}>
          {sp?.partial && <Notice>{t('grp.sp.partial')}</Notice>}
          {!sp ? <div className="sp-placeholder" aria-hidden="true" /> : sp.rows.length ? (
            <Bars rows={sp.rows.map((r) => ({ key: r.lib, label: libName(r.lib), sub: eco(r.lib), value: r.n, color: 'var(--ev-dep)', href: href(lang, 'library', r.lib) }))} />
          ) : <p className="faint">{t('grp.sp.none')}</p>}
        </Panel>
        <Panel title={t('eco.top')} lede={t('type.top.d')} actions={<span className="legend compact">{(['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const).map((q) => (
          <span key={q} className="legend-item" style={{ color: pal.q[q] }}><span className="swatch" /><span className="muted">{t(`q.${q}`)}</span></span>
        ))}</span>}>
          <Bars rows={stats.top.slice(0, 16).map(([a, n]) => {
            const al = data.algoById.get(a)!
            return { key: a, label: al.name, value: n, color: pal.q[al.quantum], href: href(lang, 'primitive', a) }
          })} />
        </Panel>
      </div>
      <CompareBar sel={sel} />
    </div>
  )
}
