import { ProjectLogo } from './ProjectLogo'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { GRADES, libName } from '../data'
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
  const sensitive = rows.filter(row => row.ai === 'parameter_sensitive').length
  const targets = rows.reduce((sum, row) => sum + row.p.onchain, 0)
  return (
    <>
      <div className="track-metrics">
        <section>
          <h2>{t('track.total')}</h2>
          <div className="track-figure"><b className="num">{num(rows.length)}</b>{ungraded > 0 && t('track.ungraded', { n: ungraded })}</div>
          {rows.length > ungraded && <GradeStrip counts={grades} size="sm" />}
          {rows.length > ungraded && <div className="track-grades">{GRADES.map(g => <span key={g}>{g} {grades[g] ?? 0}</span>)}</div>}
        </section>
        <section className="track-shor">
          <h2>{t('track.shor')}</h2>
          <div className="track-figure"><b className="num">{rows.length ? pct(ratio) : '—'}</b>{rows.length > 0 && <span className="num">{exposed} / {rows.length}</span>}</div>
          <div className="track-meter"><i style={{ width: pct(ratio) }} /></div>
        </section>
        <section className="track-math">
          <h2>{t('track.ai')}</h2>
          <div className="track-figure"><b className="num">{num(ai)}</b>{t('common.projects')}</div>
          <div className="track-breakdown">
            <span>{t('metric.sensitive')} <b className="num">{num(sensitive)}</b></span>
            <span>{t('metric.watch')} <b className="num">{num(ai - sensitive)}</b></span>
          </div>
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
      <div className="track-context">
        {top.length > 0 && <div className="track-frequent">
          <span>{t(`track.top.${track}`)}</span>
          {top.map(([a, n]) => (
            <a key={a.id} href={href(lang, 'primitive', a.id)} title={`${a.name} · ${num(n)} ${t('common.projects')}`}>
              {primitiveLabel(a)} <span className="num">{num(n)}</span>
            </a>
          ))}
        </div>}
        {track === 'wallets' && <div className="track-forms">{walletForms.map((key) =>
          <span key={key} title={t(`tag.${key}`)}>{t(`wallets.${key}`)} <b className="num">{rows.filter(({ tags }) => tags.includes(key)).length}</b></span>)}</div>}
        {(track === 'bridges' || track === 'defi') && <span>{t('stat.onchain')} <b className="num">{num(targets)}</b></span>}
      </div>
    </>
  )
}

function ColumnStepper({ table }: { table: RefObject<HTMLDivElement | null> }) {
  const { t } = useT()
  const [edge, setEdge] = useState<'start' | 'end' | null>('start')
  useEffect(() => {
    const scroll = table.current?.querySelector('.dt-scroll')
    if (!scroll) return
    const update = () => setEdge(scroll.scrollLeft < 1 ? 'start'
      : scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 1 ? 'end' : null)
    const observer = new ResizeObserver(update)
    observer.observe(scroll)
    scroll.addEventListener('scroll', update, { passive: true })
    return () => { observer.disconnect(); scroll.removeEventListener('scroll', update) }
  }, [table])
  const stepColumns = (direction: number) => {
    const scroll = table.current?.querySelector('.dt-scroll')
    const name = scroll?.querySelector('.dt-sticky')
    if (scroll && name) scroll.scrollBy({ left: direction * (scroll.clientWidth - name.clientWidth) })
  }
  return <div className="track-step">
    <button type="button" disabled={edge === 'start'} aria-label={t('track.prev')} onClick={() => stepColumns(-1)}>←</button>
    <button type="button" disabled={edge === 'end'} aria-label={t('track.next')} onClick={() => stepColumns(1)}>→</button>
  </div>
}

export function TrackListPage({ track, tabs, description, filters = [], nameHeader, nameBadge, lastMetric, columns, csv }: TrackProps) {
  const { data, error } = useAsync(loadTrack, [])
  const { t, lang, num } = useT()
  const { query } = useRoute()
  const phone = useMedia('(max-width: 600px)')
  const table = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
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
  // On phones the first view pairs grade and evidence. Subsequent columns each fill one swipe.
  const ordered = phone ? [
    ...columns.filter(c => c.key === 'grade').map(c => ({ ...c, width: 'var(--grade-width)' })),
    ...columns.filter(c => c.key === 'evidence').map(c => ({ ...c, width: 'calc(var(--detail-width) - var(--grade-width))' })),
    ...columns.filter(c => c.key !== 'grade' && c.key !== 'evidence').map(c => ({ ...c, width: 'var(--detail-width)' })),
  ] : columns
  const cols: Column<TrackRow>[] = [
    { key: 'name', header: nameHeader, width: phone ? 'var(--name-width)' : 'minmax(162px, 1.6fr)', sort: ({ p }) => p.name.toLowerCase(),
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
    ...ordered,
  ]
  return (
    <div className="page wide track-page" data-track={track}>
      <div className="track-title">
        <Icon name={track} size={22} /><h1>{title}</h1><span className="num">{num(all.length)}</span>
        {tabs && tab && <Segmented label={title} value={tab.key} onChange={changeTab}
          options={tabs.map((item) => ({ value: item.key, label: <>{item.label} <span className="num">({num(all.filter(item.matches).length)})</span></> }))} />}
      </div>
      <p className="track-description">{description(tab?.key ?? '')}</p>
      {!data.lv && <Notice>{t('track.partial')}</Notice>}
      <div id="track-summary" data-expanded={expanded}>
        <TrackMetrics track={track} lastMetric={lastMetric} rows={rows} data={data} />
      </div>
      <button type="button" className="track-expand" aria-controls="track-summary" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{t(expanded ? 'bd.collapseMetrics' : 'bd.expandMetrics')}</button>
      <div className="track-tools">
        <label className="track-search">
          <Icon name="search" />
          <input className="k-input" type="search" aria-label={t('track.search')} placeholder={t('track.search')}
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <div className="track-filters">
          {choices.map(({ key, label }) => <button key={key} type="button" className={key === 'ai' ? 'track-watch' : undefined} aria-pressed={key === active.key}
            onClick={() => setFilter(key)}>{label}</button>)}
        </div>
        <div className="track-actions">
          <span role="status">{t('track.hits', { n: num(rows.length), total: num(scope.length) })}</span>
          {phone && rows.length > 0 && <ColumnStepper key={tab?.key} table={table} />}
          <ExportButton view={[track, tab?.key].filter(Boolean).join('-')} releaseDate={data.idx.summary.generated_at.slice(0, 10)}
            count={rows.length} head={csv.head} rows={() => sortRows(rows, cols, sort).map(csv.values)} />
        </div>
      </div>
      <div ref={table}>
        {rows.length ? <DataTable key={tab?.key} testid={`${track}-projects`} rows={rows} columns={cols} rowKey={({ p }) => p.id}
          onRow={({ p }) => navigate(href(lang, 'project', p.id))} sort={sort} onSort={setSort}
          rowHeight={phone ? 48 : 42} minWidth={0} sticky={1} maxHeight={700} />
          : <div className="track-empty">{t('track.empty')} <button type="button" className="btn"
            onClick={() => { setFilter('all'); setSearch('') }}>{t('track.reset')}</button></div>}
      </div>
      <CompareBar sel={sel} />
    </div>
  )
}
