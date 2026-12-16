import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, SankeyChart, ScatterChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useT } from '../i18n'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import { Segmented } from './kit'

echarts.use([BarChart, HeatmapChart, SankeyChart, ScatterChart, GridComponent, LegendComponent, MarkLineComponent,
  TooltipComponent, VisualMapComponent, CanvasRenderer])

/** Rows shown by the table view of a chart (NFR-5: every chart has a table alternative). */
export interface ChartTable { head: ReactNode[]; rows: ReactNode[][]; /** per column; default: first left, rest right */ align?: ('left' | 'right')[] }

type Opt = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const value = (d: unknown) => (d && typeof d === 'object' && 'value' in d ? (d as { value: unknown }).value : d) as ReactNode

/** Table for the chart kinds whose option already holds the data in tabular form (bars, sankey, sunburst). */
function deriveTable(o: Opt, item: string, val: string): ChartTable | null {
  const series: Opt[] = [].concat(o.series ?? [])
  const first = series[0]
  if (!first) return null
  if (first.type === 'bar') {
    const axis = [o.yAxis, o.xAxis].find((a: Opt | undefined) => a?.type === 'category')
    if (!axis) return null
    const cats: ReactNode[] = (axis.data ?? []).map((c: unknown) => (c && typeof c === 'object' ? (c as Opt).value ?? (c as Opt).name : c))
    return { head: [item, ...series.map((s) => s.name ?? val)], rows: cats.map((c, i) => [c, ...series.map((s) => value(s.data?.[i]) ?? '')]) }
  }
  if (first.type === 'sankey') return { head: [item, item, val], rows: (first.links ?? []).map((l: Opt) => [l.source, l.target, l.value]) }
  if (first.type === 'sunburst') {
    const rows: ReactNode[][] = []
    const walk = (nodes: Opt[], path: string[]) => nodes.forEach((n) => {
      const here = [...path, n.name]
      if (n.children?.length) walk(n.children, here)
      else rows.push([here.join(' / '), n.value])
    })
    walk(first.data ?? [], [])
    return { head: [item, val], rows }
  }
  return null
}

/** ECharts on canvas, re-themed on theme change, resized with its container, with a chart/table switch. */
export function Chart({ option, height = 420, onClick, table, label, defaultView = 'chart', narrowView, onReady }: {
  option: (p: Palette) => echarts.EChartsCoreOption; height?: number; onClick?: (params: { name?: string; data?: unknown }) => void
  /** Explicit table view; when omitted it is derived from bar, sankey and sunburst options. */
  table?: ChartTable; label?: string
  /** Initial view; with narrowView="table" the table opens first below 600 px (charts unreadable on phones). */
  defaultView?: 'chart' | 'table'; narrowView?: 'table'
  /** Called after each option update, for example to show a tooltip. */
  onReady?: (c: echarts.ECharts) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)
  const theme = useStore((s) => s.theme)
  const { t } = useT()
  const [view, setView] = useState<'chart' | 'table'>(() => (narrowView && matchMedia('(max-width: 600px)').matches ? narrowView : defaultView))
  const ready = useRef(onReady)
  ready.current = onReady
  const click = useRef(onClick)
  click.current = onClick
  const built = useMemo(() => option(palette(theme)) as Opt, [option, theme])
  const rows = useMemo(() => table ?? deriveTable(built, t('chart.item'), t('chart.value')), [table, built, t])
  useEffect(() => {
    const c = echarts.init(host.current!, undefined, { renderer: 'canvas' })
    chart.current = c
    c.on('click', (p) => click.current?.(p as never))
    const ro = new ResizeObserver(() => c.resize())
    ro.observe(host.current!)
    return () => { ro.disconnect(); c.dispose() }
  }, [])
  useEffect(() => {
    const p = palette(theme)
    chart.current?.setOption({
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'IBM Plex Sans, PingFang SC, sans-serif', color: p.text2 },
      tooltip: { backgroundColor: p.raised, borderColor: p.lineStrong, textStyle: { color: p.text, fontSize: 12 }, extraCssText: 'box-shadow:0 10px 30px rgba(0,0,0,.35);border-radius:8px' },
      animationDuration: 900, animationEasing: 'cubicOut',
      ...built,
    }, true)
    if (chart.current) ready.current?.(chart.current)
  }, [built, theme])
  useEffect(() => { if (view === 'chart') chart.current?.resize() }, [view])
  const right = (i: number) => (rows?.align?.[i] ?? (i ? 'right' : 'left')) === 'right'
  return (
    <div className="chart-box">
      {rows && (
        <div className="chart-switch">
          <Segmented label={label ?? t('chart.view')} value={view} onChange={setView}
            options={[{ value: 'chart', label: t('chart.chart') }, { value: 'table', label: t('chart.table') }]} />
        </div>
      )}
      <div ref={host} role="img" aria-label={label} style={{ height, width: '100%', display: view === 'chart' ? undefined : 'none' }} />
      {view === 'table' && rows && (
        <div className="chart-table" style={{ maxHeight: height }}>
          <table className="table">
            <thead><tr>{rows.head.map((h, i) => <th key={i} className={right(i) ? 'r' : undefined}>{h}</th>)}</tr></thead>
            <tbody>{rows.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={right(j) ? 'r num' : undefined}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}
