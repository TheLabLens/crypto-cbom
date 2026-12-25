import { useState } from 'react'
import { CatalogSearch, SinglePointTag, useCatalog, quantumKeys } from '../components/Catalog'
import { DataTable, sortRows, type Column, type SortState } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Icon } from '../components/Icons'
import { Select, Switch } from '../components/kit'
import { Panel } from '../components/Panel'
import { Loading, Notice, PageHead, qColor } from '../components/ui'
import { MiniBar } from '../components/viz'
import { libName, type Library } from '../data'
import { useT } from '../i18n'
import { libraryMatches, shortName } from '../lib/catalog'
import { href, navigate, useRoute } from '../router'

const ecosystems = ['golang', 'cargo', 'npm', 'solidity', 'pypi', 'cpp', 'maven', 'cocoapods']

export default function LibrariesPage() {
  const { data, libs, error, versions, singles } = useCatalog()
  const { t, lang, num } = useT()
  const { query } = useRoute()
  const onlySinglePoints = query.get('single') === 'true'
  const [q, setQ] = useState('')
  const [eco, setEco] = useState('all')
  const [usedOnly, setUsedOnly] = useState(true)
  const [sort, setSort] = useState<SortState>({ key: 'n', desc: true })
  if (!libs || !data) return <Loading error={error} />

  function setSingle(on: boolean) {
    const params = new URLSearchParams(query)
    if (on) params.set('single', 'true')
    else params.delete('single')
    navigate(href(lang, 'libraries', '', params.size ? Object.fromEntries(params) : undefined))
  }
  const alone = (l: Library) => singles.get(l.id)?.size ?? 0
  const top = libs.filter(l => alone(l)).sort((a, b) => alone(b) - alone(a)).slice(0, 5)
  const max = Math.max(1, ...libs.map(l => l.projects.length))
  const needle = q.trim().toLowerCase()
  const rows = libs.filter(l => (eco === 'all' || l.eco === eco) && (!usedOnly || l.projects.length)
    && (!onlySinglePoints || alone(l)) && libraryMatches(l, needle, data.algoById))
  const name = (id: string) => data.algoById.get(id)?.name ?? id
  const displayName = (l: Library) => l.eco === 'golang' ? shortName(l.id) : libName(l.id)
  const cols: Column<Library>[] = [
    { key: 'name', header: t('cat.libName'), width: 'minmax(225px, 1fr)', sort: displayName,
      render: l => <div title={l.id}>
        <div className="cat-name"><span className="mono cell-strong ellipsis">{displayName(l)}</span><span className="cat-eco">{l.eco}</span></div>
        <span className="cat-sub mono ellipsis">{l.id}</span>
      </div> },
    { key: 'alone', header: t('cat.singleCol'), width: '203px', sort: alone, render: l => <SinglePointTag count={alone(l)} /> },
    { key: 'n', header: t('cat.prodCount'), width: '146px', align: 'right', sort: l => l.projects.length,
      render: l => <MiniBar value={l.projects.length} max={max} color="var(--ev-dep)" width={60} /> },
    { key: 'nonprod', header: t('cat.nonprodCount'), width: '134px', align: 'right', sort: l => l.nonprod.length,
      render: l => <span className="mono muted">{num(l.nonprod.length)}</span> },
    { key: 'algos', header: t('cat.implements'), width: 'minmax(344px, 1.45fr)', sort: l => l.algos.length,
      render: l => <div className="cat-algos">
        {l.algos.slice(0, 3).map(id => {
          const status = data.algoById.get(id)?.quantum ?? 'unknown'
          return <a key={id} href={href(lang, 'primitive', id)} title={`${name(id)} · ${t(quantumKeys[status])}`}
            onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
            <i style={{ background: qColor(status) }} /><span className="ellipsis">{name(id)}</span>
          </a>
        })}
        {l.algos.length > 3 && <span className="muted small" title={l.algos.slice(3).map(name).join(', ')}>+{l.algos.length - 3}</span>}
      </div> },
  ]
  return (
    <div className="page wide catalog">
      <PageHead title={<><Icon name="libraries" />{t('nav.libraries')}</>} lede={t('cat.introLib')} />
      {versions.error && <Notice>{t('cat.partial')}</Notice>}
      {!!top.length && <Panel className="cat-alert" flush title={<><Icon name="single-points" />{t('cat.alert')}</>}
        actions={<button className="btn" onClick={() => { setQ(''); setEco('all'); setSingle(true); setSort({ key: 'alone', desc: true }) }}>
          <Icon name="filter" />{t('cat.filterSingle')} · {num(singles.size)}
        </button>}>
        <div className="cat-ranking">
          {top.map(l => <a key={l.id} title={libName(l.id)} href={href(lang, 'library', l.id)}>
            <div className="cat-name"><strong className="mono ellipsis">{shortName(l.id)}</strong><span className="cat-eco">{l.eco}</span></div>
            <SinglePointTag count={alone(l)} />
            <span className="cat-scale"><i style={{ width: `${100 * alone(l) / alone(top[0])}%` }} /></span>
          </a>)}
        </div>
      </Panel>}
      <div className="toolbar-row">
        <CatalogSearch label={t('cat.libSearch')} query={q} onChange={setQ} />
        <Select label={t('tbl.eco')} value={eco} onChange={setEco} options={[{ value: 'all', label: t('filter.all') }, ...ecosystems.map(value => ({ value, label: value }))]} />
        <Switch checked={usedOnly} onChange={setUsedOnly} label={t('cat.prodOnly')} />
        <Switch checked={onlySinglePoints} onChange={setSingle} label={t('cat.single')} />
        <ExportButton view={onlySinglePoints ? 'single-points' : 'libraries'} releaseDate={data.summary.generated_at.slice(0, 10)} count={rows.length}
          head={['libId', 'library', 'eco', 'nAlone', 'projectIds'].map(k => t(`csv.${k}`)).concat(t('cat.prodCount'), t('cat.nonprodCount'), t('csv.primitives'))}
          rows={() => sortRows(rows, cols, sort).map(l => [l.id, libName(l.id), l.eco, singles.has(l.id) || versions.data ? alone(l) : null,
            [...(singles.get(l.id) ?? [])].join('; '), l.projects.length, l.nonprod.length, l.algos.map(name).join('; ')])} />
      </div>
      <DataTable testid="libraries-table" rows={rows} columns={cols} rowKey={l => l.id} onRow={l => navigate(href(lang, 'library', l.id))}
        sort={sort} onSort={setSort} rowHeight={58} maxHeight={680} minWidth={1052} />
      {!rows.length && <p className="muted">{t('common.noResults')}</p>}
    </div>
  )
}
