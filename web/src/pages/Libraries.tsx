import { useMemo, useState } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Select, Switch } from '../components/kit'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { MiniBar } from '../components/viz'
import { loadIndexed, loadLibs, loadLibVersions, type Library } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { MixBar } from './Projects'

export default function LibrariesPage() {
  const libs = useAsync(loadLibs, [])
  const idx = useAsync(loadIndexed, [])
  // "Relied on alone by" fills in when lib-versions.json resolves; the table does not wait for it.
  const lv = useAsync(loadLibVersions, [])
  const { t, lang, num } = useT()
  const [q, setQ] = useState('')
  const [eco, setEco] = useState('all')
  const [usedOnly, setUsedOnly] = useState(true)
  const ecos = useMemo(() => [...new Set((libs.data ?? []).map((l) => l.eco))].sort(), [libs.data])
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (libs.data ?? []).filter((l) => (eco === 'all' || l.eco === eco) && (!usedOnly || l.projects.length > 0) && (!needle || l.id.toLowerCase().includes(needle)))
  }, [libs.data, q, eco, usedOnly])
  const alone = useMemo(() => {
    const n = new Map<string, number>()
    for (const [lib, users] of Object.entries(lv.data ?? {})) n.set(lib, Object.values(users).filter((e) => e.alone).length)
    return n
  }, [lv.data])
  if (!libs.data || !idx.data) return <Loading error={libs.error ?? idx.error} />
  const name = (a: string) => idx.data!.algoById.get(a)?.name ?? a
  const maxN = Math.max(1, ...libs.data.map((l) => l.projects.length))
  const mix = (l: Library) => {
    const m = { vulnerable_shor: 0, vulnerable_grover: 0, quantum_safe: 0, unknown: 0 } as Record<string, number>
    for (const a of l.algos) { const al = idx.data!.algoById.get(a); if (al) m[al.quantum]++ }
    return m
  }
  const cols: Column<Library>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(200px, 2fr)', render: (l) => <span className="cell-strong mono ellipsis" title={l.name}>{l.name}</span>, sort: (l) => l.name },
    { key: 'eco', header: t('tbl.eco'), width: '100px', render: (l) => <span className="muted">{l.eco}</span>, sort: (l) => l.eco },
    { key: 'algos', header: t('tbl.algos'), width: 'minmax(200px, 3fr)', render: (l) => <span className="muted small ellipsis">{l.algos.map(name).join(', ')}</span>, sort: (l) => l.algos.length },
    { key: 'n', header: t('tbl.projects'), width: '96px', align: 'right', sort: (l) => l.projects.length,
      render: (l) => <MiniBar value={l.projects.length} max={maxN} color="var(--ev-dep)" width={28} /> },
    { key: 'alone', header: t('lib.alone.n'), width: '120px', align: 'right', sort: (l) => (lv.data ? alone.get(l.id) ?? 0 : -1),
      render: (l) => lv.error ? <span className="faint">—</span> : lv.data ? <span className="num">{num(alone.get(l.id) ?? 0)}</span> : <span className="faint">…</span> },
    { key: 'q', header: t('tbl.quantum'), width: '110px', render: (l) => <MixBar mix={mix(l)} />, sort: (l) => mix(l).vulnerable_shor / Math.max(1, l.algos.length) },
  ]
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.libraries')} lede={t('page.libraries.d')} />
      {lv.error && <Notice>{t('lib.failed')}</Notice>}
      <div className="toolbar-row">
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.eco')} value={eco} onChange={setEco} options={[{ value: 'all', label: t('filter.all') }, ...ecos.map((e) => ({ value: e, label: e }))]} />
        <Switch checked={usedOnly} onChange={setUsedOnly} label={t('l.projects')} />
      </div>
      <DataTable rows={rows} columns={cols} rowKey={(l) => l.id} onRow={(l) => navigate(href(lang, 'library', l.id))} initialSort={{ key: 'n', desc: true }}
        height="calc(100vh - 360px)" minWidth={900} sticky={1} />
    </div>
  )
}
