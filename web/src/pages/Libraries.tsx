import { useMemo, useState } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Select, Switch } from '../components/kit'
import { Bars, Loading, PageHead, Section, useAsync } from '../components/ui'
import { loadIndexed, loadLibs, type Library } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'

export default function LibrariesPage() {
  const libs = useAsync(loadLibs, [])
  const idx = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  const [q, setQ] = useState('')
  const [eco, setEco] = useState('all')
  const [usedOnly, setUsedOnly] = useState(true)
  const ecos = useMemo(() => [...new Set((libs.data ?? []).map((l) => l.eco))].sort(), [libs.data])
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (libs.data ?? []).filter((l) => (eco === 'all' || l.eco === eco) && (!usedOnly || l.projects.length > 0) && (!needle || l.id.toLowerCase().includes(needle)))
  }, [libs.data, q, eco, usedOnly])
  if (!libs.data || !idx.data) return <Loading error={libs.error ?? idx.error} />
  const name = (a: string) => idx.data!.algoById.get(a)?.name ?? a
  const cols: Column<Library>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(200px, 2fr)', render: (l) => <span className="cell-strong mono">{l.name}</span>, sort: (l) => l.name },
    { key: 'eco', header: t('tbl.eco'), width: '100px', render: (l) => <span className="muted">{l.eco}</span>, sort: (l) => l.eco },
    { key: 'algos', header: t('tbl.algos'), width: 'minmax(200px, 3fr)', render: (l) => <span className="muted small ellipsis">{l.algos.map(name).join(', ')}</span>, sort: (l) => l.algos.length },
    { key: 'n', header: t('tbl.projects'), width: '96px', align: 'right', render: (l) => <span className="num">{num(l.projects.length)}</span>, sort: (l) => l.projects.length },
  ]
  const top = [...libs.data].sort((a, b) => b.projects.length - a.projects.length).slice(0, 16)
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.catalog')} title={t('page.libraries')} lede={t('page.libraries.d')} />
      <div className="toolbar-row">
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.eco')} value={eco} onChange={setEco} options={[{ value: 'all', label: t('filter.all') }, ...ecos.map((e) => ({ value: e, label: e }))]} />
        <Switch checked={usedOnly} onChange={setUsedOnly} label={t('l.projects')} />
      </div>
      <DataTable rows={rows} columns={cols} rowKey={(l) => l.id} onRow={(l) => navigate(href(lang, 'library', l.id))} initialSort={{ key: 'n', desc: true }} height="calc(100vh - 360px)" />
      <Section title={t('page.shared')} lede={t('page.shared.d')}>
        <Bars rows={top.map((l) => ({ key: l.id, label: <span className="mono">{l.name}</span>, sub: l.eco, value: l.projects.length, color: 'var(--ev-dep)', href: href(lang, 'library', l.id) }))} />
      </Section>
    </div>
  )
}
