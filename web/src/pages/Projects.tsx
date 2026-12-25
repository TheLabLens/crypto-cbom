import { ProjectName } from '../components/ProjectLogo'
import { useMemo, useState } from 'react'
import { CompareBar, CompareCheck, useCompareSelection } from '../components/CompareBar'
import { DataTable, sortRows, type Column, type SortState } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { Select, Switch } from '../components/kit'
import { GradeBadge, GradeStrip, keySentence } from '../components/report'
import { Loading, Notice, PageHead, Pips, useAsync } from '../components/ui'
import { GRADES, loadIndexed, type Grade, type Indexed, type ProjectSummary, type ScoreView } from '../data'
import { useT } from '../i18n'
import type { Allowed } from '../lib/filters'
import { PROD } from '../lib/qstate'
import { median } from '../lib/rollups'
import { href, navigate } from '../router'
import { palette } from '../theme'
import { useStore } from '../store'

export function quantumMix(idx: Indexed, p: ProjectSummary) {
  const mix = { vulnerable_shor: 0, vulnerable_grover: 0, quantum_safe: 0, unknown: 0 } as Record<string, number>
  for (const [i, m] of p.e) if (m & PROD) mix[idx.summary.algorithms[i].quantum]++
  return mix
}

export function MixBar({ mix }: { mix: Record<string, number> }) {
  const theme = useStore((s) => s.theme)
  const pal = palette(theme)
  const total = Object.values(mix).reduce((a, b) => a + b, 0) || 1
  return (
    <span className="mixbar" aria-hidden="true">
      {(['vulnerable_shor', 'vulnerable_grover', 'quantum_safe', 'unknown'] as const).map((k) => mix[k] ? <span key={k} style={{ width: `${(mix[k] / total) * 100}%`, background: pal.q[k] }} /> : null)}
    </span>
  )
}

/** Three tiny Q/S/F risk bars (0–100) with the numbers in the tooltip. */
export function DimMini({ s }: { s: ScoreView | undefined }) {
  const { t } = useT()
  if (!s) return <span className="faint">—</span>
  const dims = [['q', s.q, 'var(--q-shor)'], ['s', s.s, 'var(--ev-dep)'], ['f', s.f, 'var(--ev-search)']] as const
  return (
    <span className="dim-mini" title={dims.map(([k, v]) => `${t(`dim.${k}`)} ${v}`).join(' · ')}>
      {dims.map(([k, v, c]) => <span key={k}><i style={{ width: `${Math.min(100, v)}%`, background: c }} /></span>)}
    </span>
  )
}

const gradeKey = (s: ScoreView | undefined) => s?.grade ?? '?'

export default function ProjectsPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortState>({ key: 'r', desc: true })
  const mode = useStore((s) => s.mode)
  const sel = useCompareSelection()
  const allowed = useMemo<Allowed | null>(() => data ? ({
    type: new Set(data.categories), purpose: new Set(data.summary.taxonomy.purposes), tag: new Set(data.summary.taxonomy.tags),
    grade: new Set<string>([...GRADES, '?']), scope: new Set(['full', 'sdk_only']), code: new Set(['1']),
  }) : null, [data])
  const { query, dropped, clearDropped } = useValidatedQuery('projects', '', allowed)
  // Filters are read from and written back to the query, so filtered views can be shared.
  const cat = query.get('type') ?? 'all', purpose = query.get('purpose') ?? 'all', tag = query.get('tag') ?? 'all'
  const grade = query.get('grade') ?? 'all', scope = query.get('scope') ?? 'all', scanned = query.get('code') === '1'
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(query)
    if (v === null || v === 'all') next.delete(k)
    else next.set(k, v)
    clearDropped()
    navigate(href(lang, 'projects', '', next.toString() ? Object.fromEntries(next) : undefined), true)
  }
  const setCat = (v: string) => setParam('type', v), setPurpose = (v: string) => setParam('purpose', v)
  const setTag = (v: string) => setParam('tag', v), setGrade = (v: string) => setParam('grade', v)
  const setScope = (v: string) => setParam('scope', v), setScanned = (on: boolean) => setParam('code', on ? '1' : null)
  const rows = useMemo(() => {
    if (!data) return []
    const tax = data.summary.taxonomy
    const pi = tax.purposes.indexOf(purpose), ti = tax.tags.indexOf(tag)
    const needle = q.trim().toLowerCase()
    return data.summary.projects.filter((p) => {
      const s = data.scores.get(p.id)
      return (cat === 'all' || p.category === cat) && (!scanned || p.code)
        && (purpose === 'all' || p.purposes.some(([i]) => i === pi))
        && (tag === 'all' || p.tags.includes(ti))
        && (grade === 'all' || gradeKey(s) === grade)
        && (scope === 'all' || s?.scope === scope)
        && (!needle || `${p.name} ${p.id}`.toLowerCase().includes(needle))
    })
  }, [data, q, cat, purpose, tag, grade, scope, scanned])
  if (!data) return <Loading error={error} />
  const tax = data.summary.taxonomy
  const union = (p: ProjectSummary) => p.e.reduce((m, [, x]) => m | x, 0)
  const score = (p: ProjectSummary) => data.scores.get(p.id)
  const cols: Column<ProjectSummary>[] = [
    { key: 'pick', header: '', width: '36px', render: (p) => (
      <span className="dt-check" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <CompareCheck id={p.id} name={p.name} sel={sel} />
      </span>
    ) },
    { key: 'name', header: t('tbl.name'), width: 'minmax(170px, 2fr)', render: (p) => <ProjectName id={p.id} name={p.name} size={20} className="cell-strong" />, sort: (p) => p.name.toLowerCase() },
    { key: 'cat', header: t('tbl.type'), width: '130px', render: (p) => <span className="muted">{category(p.category)}</span>, sort: (p) => p.category },
    { key: 'grade', header: t('tbl.grade'), width: '84px', render: (p) => <GradeBadge grade={score(p)?.grade ?? null} scope={score(p)?.scope} size="sm" />,
      sort: (p) => { const s = score(p); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'r', header: t('tbl.risk'), width: '76px', align: 'right', render: (p) => <span className="num">{score(p)?.r.toFixed(1) ?? '—'}</span>, sort: (p) => score(p)?.r ?? -1 },
    { key: 'dims', header: t('tbl.dims'), width: '110px', render: (p) => <DimMini s={score(p)} /> },
    { key: 'driver', header: t('type.col.driver'), width: 'minmax(200px, 2fr)', render: (p) => {
      const k = keySentence(score(p), t, mode === 'plain')
      return <span className="driver ellipsis" title={k}>{k}</span>
    } },
    { key: 'repos', header: t('tbl.repos'), width: '72px', align: 'right', render: (p) => <span className="num">{num(p.repos)}</span>, sort: (p) => p.repos },
    { key: 'prims', header: t('tbl.primitives'), width: '108px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
    { key: 'ev', header: t('tbl.evidence'), width: '110px', render: (p) => <Pips mask={union(p)} /> },
    { key: 'q', header: t('tbl.quantum'), width: 'minmax(110px, 1fr)', render: (p) => <MixBar mix={quantumMix(data, p)} />, sort: (p) => quantumMix(data, p).vulnerable_shor },
    { key: 'code', header: t('tbl.scanned'), width: '88px', render: (p) => p.code ? <span className="chip dot" style={{ ['--c' as string]: 'var(--ev-source)' }}>L3</span> : <span className="faint">—</span>, sort: (p) => Number(p.code) },
  ]
  const all = { value: 'all', label: t('filter.all') }
  const grades: Partial<Record<Grade, number>> = {}
  const rs: number[] = []
  for (const p of rows) {
    const s = score(p)
    if (s && s.status !== 'unscored') rs.push(s.r)
    if (s?.status === 'scored' && s.grade) grades[s.grade] = (grades[s.grade] ?? 0) + 1
  }
  const med = median(rs)
  const exportRows = () => sortRows(rows, cols, sort).map((p) => {
    const s = score(p)
    return [p.id, p.name, category(p.category), s?.grade ?? '', s?.r, s?.q, s?.s, s?.f, s?.c, s ? t(`scope.${s.scope}`) : '', s ? s.status : '',
      p.repos, p.e.length, p.code ? t('csv.yes') : t('csv.no')]
  })
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.projects')} lede={t('page.projects.d', { n: num(data.summary.projects.length) })} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <div className="toolbar-row">
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.type')} value={cat} onChange={setCat} options={[all, ...data.categories.map((c) => ({ value: c, label: category(c) }))]} />
        <Select label={t('rc.purpose')} value={purpose} onChange={setPurpose} options={[all, ...tax.purposes.map((k) => ({ value: k, label: t(`purpose.${k}`) }))]} />
        <Select label={t('filter.tag')} value={tag} onChange={setTag} options={[all, ...tax.tags.map((k) => ({ value: k, label: t(`tag.${k}`) }))]} />
        <Select label={t('tbl.grade')} value={grade} onChange={setGrade} options={[all, ...[...GRADES, '?'].map((g) => ({ value: g, label: g === '?' ? t('grade.none') : t('grade.aria', { g }) }))]} />
        <Select label={t('filter.scope')} value={scope} onChange={setScope} options={[all, { value: 'full', label: t('scope.full') }, { value: 'sdk_only', label: t('scope.sdk_only') }]} />
        <Switch checked={scanned} onChange={setScanned} label={t('filter.scannedOnly')} />
        <ExportButton view="projects" releaseDate={data.summary.generated_at.slice(0, 10)} count={rows.length}
          head={['id', 'name', 'type', 'grade', 'r', 'q', 's', 'f', 'c', 'scope', 'status', 'repos', 'primitives', 'scanned'].map((k) => t(`csv.${k}`))}
          rows={exportRows} />
      </div>
      <p className="table-summary small">
        <span><span className="num">{num(rows.length)}</span> {t('common.projects')}</span>
        <span className="faint" aria-hidden="true">·</span><GradeStrip counts={grades} size="sm" />
        <span className="faint" aria-hidden="true">·</span><span>{t('proj.median')} <span className="num">{med == null ? '—' : med.toFixed(1)}</span></span>
      </p>
      <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))}
        sort={sort} onSort={setSort} minWidth={1280} sticky={2} height="max(420px, calc(100vh - 360px))"
        legend={mode === 'plain' ? t('tbl.legend.risk') : undefined} />
      <CompareBar sel={sel} />
    </div>
  )
}
