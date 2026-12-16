import { useMemo, useState } from 'react'
import { DataTable, sortRows, type Column, type SortState } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { GradeStrip } from '../components/report'
import { Term } from '../components/Term'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { MiniBar } from '../components/viz'
import { libName, loadIndexed } from '../data'
import { useT } from '../i18n'
import { singlePointRows, type SpView } from '../lib/rollups'
import { href, navigate } from '../router'
import { useStore } from '../store'

const ecosystem = (lib: string) => lib.match(/^pkg:([^/]+)\//)?.[1] ?? '—'

export default function SinglePointsPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, num, category } = useT()
  const mode = useStore((s) => s.mode)
  const [sort, setSort] = useState<SortState>({ key: 'n', desc: true })
  const list = useMemo(() => (data ? singlePointRows(data) : []), [data])
  if (!data) return <Loading error={error} />
  const max = list.reduce((m, s) => Math.max(m, s.n), 0)
  const names = (s: SpView) => s.projects.map((id) => data.projectById.get(id)?.name ?? id).join(', ')
  const types = (s: SpView) => s.types.map(category).join(', ')
  const cols: Column<SpView>[] = [
    { key: 'lib', header: t('kind.library'), width: 'minmax(200px, 1.4fr)', sort: (s) => libName(s.lib),
      render: (s) => <span className="ellipsis" title={s.lib}><span className="cell-strong mono">{libName(s.lib)}</span>{mode === 'expert' && <span className="faint small mono"> {s.lib}</span>}</span> },
    { key: 'eco', header: t('tbl.eco'), width: '100px', render: (s) => <span className="muted mono small">{ecosystem(s.lib)}</span>, sort: (s) => ecosystem(s.lib) },
    { key: 'n', header: t('sp.n'), width: '140px', align: 'right', render: (s) => <MiniBar value={s.n} max={max} color="var(--ev-dep)" width={56} />, sort: (s) => s.n },
    { key: 'types', header: t('sp.col.types'), width: 'minmax(140px, 1fr)', sort: types,
      render: (s) => <span className="muted ellipsis" title={types(s)}>{types(s)}</span> },
    { key: 'grades', header: t('sp.col.grades'), width: '150px', render: (s) => <GradeStrip counts={s.grades} size="sm" /> },
    { key: 'projects', header: t('tbl.projects'), width: 'minmax(200px, 2fr)',
      render: (s) => <span className="muted small ellipsis" title={names(s)}>{names(s)}</span> },
  ]
  const ordered = sortRows(list, cols, sort)
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.risk')} title={t('page.single-points')}
        lede={<>{t('sp.lede')} <Term id="single-point">{t('sp.term')}</Term></>} />
      {/* Export sits in the section aside (as before v5): a panel head would push the tenth row below the 900 px fold. */}
      <Section first title={t('sp.chart')} lede={t('sp.chart.d', { n: num(list.length) })}
        aside={<ExportButton view="single-points" releaseDate={data.summary.generated_at.slice(0, 10)} count={ordered.length}
          head={['libId', 'library', 'eco', 'nAlone', 'projectIds'].map((k) => t(`csv.${k}`))}
          rows={() => ordered.map((s) => [s.lib, libName(s.lib), ecosystem(s.lib), s.n, s.projects.join('; ')])} />}>
        <Panel flush>
          <DataTable testid="single-points-table" rows={list} columns={cols} rowKey={(s) => s.lib} onRow={(s) => navigate(href(lang, 'library', s.lib))}
            sort={sort} onSort={setSort} maxHeight={640} minWidth={980} sticky={1} />
        </Panel>
      </Section>
    </div>
  )
}
