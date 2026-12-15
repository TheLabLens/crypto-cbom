import { useMemo, useState } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Select, Switch } from '../components/kit'
import { GradeBadge } from '../components/report'
import { Loading, PageHead, Pips, useAsync } from '../components/ui'
import { EV, GRADES, loadIndexed, type Indexed, type ProjectSummary, type ScoreView } from '../data'
import { useT } from '../i18n'
import { href, navigate, useRoute } from '../router'
import { palette } from '../theme'
import { useStore } from '../store'

const PROD = EV.claim | EV.dep | EV.path | EV.source | EV.onchain | EV.search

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
  const { query } = useRoute()
  const [q, setQ] = useState('')
  // Filters are read from and written back to the query, so filtered views can be shared.
  const cat = query.get('type') ?? 'all', purpose = query.get('purpose') ?? 'all', tag = query.get('tag') ?? 'all'
  const grade = query.get('grade') ?? 'all', scope = query.get('scope') ?? 'all', scanned = query.get('code') === '1'
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(query)
    if (v === null || v === 'all') next.delete(k)
    else next.set(k, v)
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
    { key: 'name', header: t('tbl.name'), width: 'minmax(170px, 2fr)', render: (p) => <span className="cell-strong">{p.name}</span>, sort: (p) => p.name.toLowerCase() },
    { key: 'cat', header: t('tbl.type'), width: '130px', render: (p) => <span className="muted">{category(p.category)}</span>, sort: (p) => p.category },
    { key: 'grade', header: t('tbl.grade'), width: '84px', render: (p) => <GradeBadge grade={score(p)?.grade ?? null} scope={score(p)?.scope} size="sm" />,
      sort: (p) => { const s = score(p); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'r', header: t('tbl.risk'), width: '76px', align: 'right', render: (p) => <span className="num">{score(p)?.r.toFixed(1) ?? '—'}</span>, sort: (p) => score(p)?.r ?? -1 },
    { key: 'dims', header: t('tbl.dims'), width: '110px', render: (p) => <DimMini s={score(p)} /> },
    { key: 'repos', header: t('tbl.repos'), width: '72px', align: 'right', render: (p) => <span className="num">{num(p.repos)}</span>, sort: (p) => p.repos },
    { key: 'prims', header: t('tbl.primitives'), width: '90px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
    { key: 'ev', header: t('tbl.evidence'), width: '110px', render: (p) => <Pips mask={union(p)} /> },
    { key: 'q', header: t('tbl.quantum'), width: 'minmax(110px, 1fr)', render: (p) => <MixBar mix={quantumMix(data, p)} />, sort: (p) => quantumMix(data, p).vulnerable_shor },
    { key: 'code', header: t('tbl.scanned'), width: '88px', render: (p) => p.code ? <span className="chip dot" style={{ ['--c' as string]: 'var(--ev-source)' }}>L3</span> : <span className="faint">—</span>, sort: (p) => Number(p.code) },
  ]
  const all = { value: 'all', label: t('filter.all') }
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.projects')} lede={t('page.projects.d', { n: num(data.summary.projects.length) })} />
      <div className="toolbar-row">
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.type')} value={cat} onChange={setCat} options={[all, ...data.categories.map((c) => ({ value: c, label: category(c) }))]} />
        <Select label={t('rc.purpose')} value={purpose} onChange={setPurpose} options={[all, ...tax.purposes.map((k) => ({ value: k, label: t(`purpose.${k}`) }))]} />
        <Select label={t('filter.tag')} value={tag} onChange={setTag} options={[all, ...tax.tags.map((k) => ({ value: k, label: t(`tag.${k}`) }))]} />
        <Select label={t('tbl.grade')} value={grade} onChange={setGrade} options={[all, ...[...GRADES, '?'].map((g) => ({ value: g, label: g === '?' ? t('grade.none') : t('grade.aria', { g }) }))]} />
        <Select label={t('filter.scope')} value={scope} onChange={setScope} options={[all, { value: 'full', label: t('scope.full') }, { value: 'sdk_only', label: t('scope.sdk_only') }]} />
        <Switch checked={scanned} onChange={setScanned} label={t('filter.scannedOnly')} />
      </div>
      <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))}
        initialSort={{ key: 'r', desc: true }} height="calc(100vh - 360px)" />
    </div>
  )
}
