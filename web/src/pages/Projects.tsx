import { useMemo, useState } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Select, Switch } from '../components/kit'
import { Loading, PageHead, Pips, useAsync } from '../components/ui'
import { EV, loadIndexed, type Indexed, type ProjectSummary } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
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

export default function ProjectsPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [scanned, setScanned] = useState(false)
  const rows = useMemo(() => {
    if (!data) return []
    const needle = q.trim().toLowerCase()
    return data.summary.projects.filter((p) =>
      (cat === 'all' || p.category === cat) && (!scanned || p.code) && (!needle || `${p.name} ${p.id}`.toLowerCase().includes(needle)))
  }, [data, q, cat, scanned])
  if (!data) return <Loading error={error} />
  const union = (p: ProjectSummary) => p.e.reduce((m, [, x]) => m | x, 0)
  const cols: Column<ProjectSummary>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 2fr)', render: (p) => <span className="cell-strong">{p.name}</span>, sort: (p) => p.name.toLowerCase() },
    { key: 'cat', header: t('tbl.category'), width: '130px', render: (p) => <span className="muted">{category(p.category)}</span>, sort: (p) => p.category },
    { key: 'repos', header: t('tbl.repos'), width: '80px', align: 'right', render: (p) => <span className="num">{num(p.repos)}</span>, sort: (p) => p.repos },
    { key: 'prims', header: t('tbl.primitives'), width: '100px', align: 'right', render: (p) => <span className="num">{num(p.e.length)}</span>, sort: (p) => p.e.length },
    { key: 'ev', header: t('tbl.evidence'), width: '120px', render: (p) => <Pips mask={union(p)} /> },
    { key: 'q', header: t('tbl.quantum'), width: 'minmax(120px, 1fr)', render: (p) => <MixBar mix={quantumMix(data, p)} />, sort: (p) => quantumMix(data, p).vulnerable_shor },
    { key: 'code', header: t('tbl.scanned'), width: '96px', render: (p) => p.code ? <span className="chip dot" style={{ ['--c' as string]: 'var(--ev-source)' }}>L3</span> : <span className="faint">—</span>, sort: (p) => Number(p.code) },
  ]
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.projects')} lede={t('page.projects.d', { n: num(data.summary.projects.length) })} />
      <div className="toolbar-row">
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.category')} value={cat} onChange={setCat} options={[{ value: 'all', label: t('filter.all') }, ...data.categories.map((c) => ({ value: c, label: category(c) }))]} />
        <Switch checked={scanned} onChange={setScanned} label={t('filter.scannedOnly')} />
      </div>
      <DataTable rows={rows} columns={cols} rowKey={(p) => p.id} onRow={(p) => navigate(href(lang, 'project', p.id))}
        initialSort={{ key: 'prims', desc: true }} height="calc(100vh - 340px)" />
    </div>
  )
}
