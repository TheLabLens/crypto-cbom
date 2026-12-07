import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, SankeyChart, SunburstChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'

echarts.use([BarChart, SankeyChart, SunburstChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

/** ECharts on canvas, re-themed on theme change, resized with its container. */
export function Chart({ option, height = 420, onClick }: {
  option: (p: Palette) => echarts.EChartsCoreOption; height?: number; onClick?: (params: { name?: string; data?: unknown }) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)
  const theme = useStore((s) => s.theme)
  const click = useRef(onClick)
  click.current = onClick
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
      ...option(p),
    }, true)
  }, [option, theme])
  return <div ref={host} style={{ height, width: '100%' }} />
}
