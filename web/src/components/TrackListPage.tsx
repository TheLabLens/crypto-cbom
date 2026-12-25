import { ProjectLogo } from './ProjectLogo'
import { useMemo, useState, type ReactNode } from 'react'
import { libName } from '../data'
import { useT } from '../i18n'
import type { Cell } from '../lib/csv'
import { loadTrack, matchesSearch, primitiveLabel, trackRows, trackStats, walletForms, type TrackRow } from '../lib/track'
import { TRACKS } from '../nav'
import { href, navigate, useRoute } from '../router'
import { CompareBar, CompareCheck, useCompareSelection } from './CompareBar'
import { DataTable, sortRows, type Column, type SortState } from './DataTable'
import { ExportButton } from './ExportButton'
import { Icon } from './Icons'
import { Segmented } from './kit'
import { GradeStrip } from './report'
import { Loading, Notice, useAsync, useMedia } from './ui'
import './TrackListPage.css'

type Choice = { key: string; label: string; matches: (row: TrackRow) => boolean }
type TrackProps = {
  track: keyof typeof TRACKS
  tabs?: Choice[]
  description: (tab: string) => string
  filters?: Choice[]
  lastMetric?: ReactNode
  nameHeader: string
  nameBadge?: (row: TrackRow) => ReactNode
  columns: Column<TrackRow>[]
  csv: { head: string[]; values: (row: TrackRow) => Cell[] }
}

function TrackMetrics({ track, lastMetric, rows, data }: Pick<TrackProps, 'track' | 'lastMetric'> & { rows: TrackRow[]; data: Awaited<ReturnType<typeof loadTrack>> }) {
  const { t, num, lang, pct } = useT()
  const { grades, ungraded, exposed, ai, top, libraries } = trackStats(rows, data)
  const ratio = rows.length ? exposed / rows.length : 0
  const targets = rows.reduce((sum, row) => sum + row.p.onchain, 0)
  return (
    <div className="track-metrics">
      <section>
        <h2>{t('track.total')}</h2>
        <div className="track-figure"><b className="num">{num(rows.length)}</b>{ungraded > 0 && t('track.ungraded', { n: ungraded })}</div>
        {rows.length > ungraded && <GradeStrip counts={grades} size="sm" />}
        {track === 'wallets' && <div className="track-forms">{walletForms.map((key) =>
          <span key={key} title={t(`tag.${key}`)}>{t(`wallets.${key}`)} {rows.filter(({ tags }) => tags.includes(key)).length}</span>)}</div>}
      </section>
      <section>
        <h2>{t('track.shor')}</h2>
        <div className="track-figure"><b className="num">{pct(ratio)}</b><span className="num">{exposed} / {rows.length}</span></div>
        <div className="track-meter"><i style={{ width: pct(ratio) }} /></div>
        {(track === 'bridges' || track === 'defi') && <span>{t('stat.onchain')} · {num(targets)}</span>}
      </section>
      <section>
        <h2>{t('track.ai')}</h2>
        <div className="track-figure"><b className="num">{num(ai)}</b>{t('common.projects')}</div>
        <div className="track-pills">{top.map(([a, n]) => (
          <a className="track-pill" key={a.id} href={href(lang, 'primitive', a.id)}
            title={`${a.name} · ${num(n)} ${t('common.projects')}`}>{primitiveLabel(a)}</a>
        ))}</div>
      </section>
      {lastMetric ?? <section>
        <h2>{t('track.libraries')}</h2>
        {libraries.length ? libraries.map(({ lib, n }) => {
          const path = libName(lib)
          return <a className="track-library" key={lib} href={href(lang, 'library', lib)} title={path}>
            <span className="ellipsis">{path.replace(/^github\.com\//, '')}</span><b className="num">{num(n)}</b>
          </a>
        }) : <span className="muted">{t('track.noShared')}</span>}
      </section>}
    </div>
  )
}

export function TrackListPage({ track, tabs, description, filters = [], nameHeader, nameBadge, lastMetric, columns, csv }: TrackProps) {
  const { data, error } = useAsync(loadTrack, [])
  const { t, lang, num } = useT()
  const { query } = useRoute()
  const phone = useMedia('(max-width: 600px)')
  const sel = useCompareSelection()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState<SortState>({ key: 'grade', desc: true })
  const all = useMemo(() => data ? trackRows(data.idx, TRACKS[track], data.lv) : [], [data, track])
  const tab = tabs?.find((item) => item.key === (query.get('tab') ?? query.get('type'))) ?? tabs?.[0]
  const scope = tab ? all.filter(tab.matches) : all
  const choices: Choice[] = [
    { key: 'all', label: t('filter.all'), matches: () => true },
    { key: 'high', label: t('track.high'), matches: ({ grade }) => grade === 'D' || grade === 'E' },
    { key: 'ai', label: t('track.watch'), matches: (row) => !!row.ai },
    { key: 'onchain', label: t('track.onchain'), matches: (row) => row.onchain },
    ...filters,
  ]
  const active = choices.find((item) => item.key === filter) ?? choices[0]
  const rows = scope.filter((row) => active.matches(row) && matchesSearch(row, search))
  if (!data) return <Loading error={error} />
  const title = t(`page.${track}`)
  const changeTab = (key: string) => {
    const next = new URLSearchParams(query)
    next.delete('type')
    next.set('tab', key)
    navigate(href(lang, track, '', Object.fromEntries(next)))
  }
  const cols: Column<TrackRow>[] = [
    { key: 'name', header: nameHeader, width: phone ? '152px' : 'minmax(190px, 1.35fr)', sort: ({ p }) => p.name.toLowerCase(),
      render: (row) => (
        <div className="track-name">
          <span className="dt-check" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <CompareCheck id={row.p.id} name={row.p.name} sel={sel} />
          </span>
          <ProjectLogo id={row.p.id} name={row.p.name} />
          <div>
            <a className="cell-strong ellipsis" title={row.p.name} href={href(lang, 'project', row.p.id)} onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}>{row.p.name}</a>
            {row.tags.includes('archived_upstream') && <small>{t('tag.archived_upstream')}</small>}
            {nameBadge?.(row)}
          </div>
        </div>
      ) },
    ...columns,
  ]
  return (
    <div className="page wide track-page">
      <div className="track-title">
        <Icon name={track} size={22} /><h1>{title}</h1><span className="num">{num(all.length)}</span>
      </div>
      {tabs && tab && <Segmented label={title} value={tab.key} onChange={changeTab}
        options={tabs.map((item) => ({ value: item.key, label: <>{item.label} <span className="num">({num(all.filter(item.matches).length)})</span></> }))} />}
      <p className="track-description">{description(tab?.key ?? '')}</p>
      {!data.lv && <Notice>{t('track.partial')}</Notice>}
      <TrackMetrics track={track} lastMetric={lastMetric} rows={rows} data={data} />
      <div className="track-tools">
        <label className="track-search">
          <Icon name="search" />
          <input className="k-input" type="search" aria-label={t('track.search')} placeholder={t('track.search')}
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="track-filters">
          {choices.map(({ key, label }) => <button key={key} type="button" aria-pressed={key === active.key}
            onClick={() => setFilter(key)}>{label}</button>)}
        </div>
        <div className="track-actions">
          <span role="status">{t('track.hits', { n: num(rows.length), total: num(scope.length) })}</span>
          <ExportButton view={[track, tab?.key].filter(Boolean).join('-')} releaseDate={data.idx.summary.generated_at.slice(0, 10)}
            count={rows.length} head={csv.head} rows={() => sortRows(rows, cols, sort).map(csv.values)} />
        </div>
      </div>
      {rows.length ? <DataTable key={tab?.key} testid={`${track}-projects`} rows={rows} columns={cols} rowKey={({ p }) => p.id}
        onRow={({ p }) => navigate(href(lang, 'project', p.id))} sort={sort} onSort={setSort}
        minWidth={0} sticky={1} maxHeight={700} />
        : <div className="track-empty">{t('track.empty')} <button type="button" className="btn"
          onClick={() => { setFilter('all'); setSearch('') }}>{t('track.reset')}</button></div>}
      <CompareBar sel={sel} />
    </div>
  )
}
