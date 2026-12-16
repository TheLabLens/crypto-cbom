import { useCallback } from 'react'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Term } from '../components/Term'
import { Loading, PageHead, Section, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { libName, loadIndexed, type SinglePoint } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import type { Palette } from '../theme'

const ecosystem = (lib: string) => lib.match(/^pkg:([^/]+)\//)?.[1] ?? '—'

export default function SinglePointsPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  const mode = useStore((s) => s.mode)
  const list = data?.summary.single_points ?? []
  const option = useCallback((p: Palette) => ({
    grid: { left: 250, right: 40, top: 10, bottom: 30 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
      formatter: (xs: { dataIndex: number }[]) => {
        const sp = list[xs[0].dataIndex]
        return `<b>${libName(sp.lib)}</b>${mode === 'expert' ? `<br/><span style="opacity:.7">${sp.lib}</span>` : ''}<br/>${t('sp.tip', { n: sp.n })}`
      } },
    xAxis: { type: 'value', minInterval: 1, axisLabel: { color: p.text3 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, data: list.map((s) => libName(s.lib)), axisLabel: { color: p.text2, fontFamily: 'IBM Plex Mono', fontSize: 11 } },
    series: [{ name: t('sp.n'), type: 'bar', barWidth: 11, data: list.map((s) => s.n), itemStyle: { color: p.ev.dep, borderRadius: 2 } }],
  }), [list, t, mode])
  if (!data) return <Loading error={error} />
  const cols: Column<SinglePoint>[] = [
    { key: 'lib', header: t('kind.library'), width: 'minmax(220px, 1.4fr)', sort: (s) => libName(s.lib),
      render: (s) => <span><span className="cell-strong mono">{libName(s.lib)}</span>{mode === 'expert' && <span className="faint small mono"> {s.lib}</span>}</span> },
    { key: 'eco', header: t('tbl.eco'), width: '90px', render: (s) => <span className="muted mono small">{ecosystem(s.lib)}</span>, sort: (s) => ecosystem(s.lib) },
    { key: 'n', header: t('sp.n'), width: '110px', align: 'right', render: (s) => <span className="num">{num(s.n)}</span>, sort: (s) => s.n },
    { key: 'projects', header: t('tbl.projects'), width: 'minmax(240px, 3fr)',
      render: (s) => <span className="muted small ellipsis">{s.projects.map((id) => data.projectById.get(id)?.name ?? id).join(', ')}</span> },
  ]
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.risk')} title={t('page.single-points')}
        lede={<>{t('sp.lede')} <Term id="single-point">{t('sp.term')}</Term></>} />
      <Section title={t('sp.chart')} lede={t('sp.chart.d', { n: num(list.length) })}>
        <Panel flush>
          <Chart option={option} height={40 + list.length * 22} label={t('sp.chart')}
            onClick={(x) => { const i = (x as { dataIndex?: number }).dataIndex; if (i != null) navigate(href(lang, 'library', list[i].lib)) }} />
        </Panel>
      </Section>
      <Section title={t('sp.table')} aside={<ExportButton view="single-points" releaseDate={data.summary.generated_at.slice(0, 10)} count={list.length}
        head={['libId', 'library', 'eco', 'nAlone', 'projectIds'].map((k) => t(`csv.${k}`))}
        rows={() => list.map((s) => [s.lib, libName(s.lib), ecosystem(s.lib), s.n, s.projects.join('; ')])} />}>
        <DataTable rows={list} columns={cols} rowKey={(s) => s.lib} onRow={(s) => navigate(href(lang, 'library', s.lib))} initialSort={{ key: 'n', desc: true }} height={620} />
      </Section>
    </div>
  )
}
