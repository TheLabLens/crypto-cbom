import { useCallback, useMemo } from 'react'
import { Chart } from '../components/Chart'
import { Loading, PageHead, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { EV, EV_ORDER, loadIndexed, type EvidenceKey } from '../data'
import { href } from '../router'
import { useT } from '../i18n'
import type { Palette } from '../theme'

const KINDS: EvidenceKey[] = EV_ORDER.filter((k) => k !== 'depNonprod')

export default function FlowPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, family } = useT()
  const flows = useMemo(() => {
    if (!data) return null
    const a = new Map<string, number>(), b = new Map<string, number>()
    for (const p of data.summary.projects) for (const [i, m] of p.e) {
      const al = data.summary.algorithms[i]
      for (const k of KINDS) if (m & EV[k]) {
        const l = `c:${p.category}|e:${k}`, r = `e:${k}|f:${al.family}`
        a.set(l, (a.get(l) ?? 0) + 1); b.set(r, (b.get(r) ?? 0) + 1)
      }
    }
    return [...a, ...b]
  }, [data])
  const option = useCallback((p: Palette) => {
    if (!flows || !data) return {}
    const label = (id: string) => id.startsWith('c:') ? category(id.slice(2)) : id.startsWith('e:') ? t(`ev.${id.slice(2)}`) : family(id.slice(2))
    const color = (id: string) => id.startsWith('c:') ? p.category(id.slice(2)) : id.startsWith('e:') ? p.ev[id.slice(2) as EvidenceKey] : p.family(id.slice(2))
    const ids = new Set(flows.flatMap(([k]) => k.split('|')))
    return {
      tooltip: { trigger: 'item' },
      series: [{
        type: 'sankey', left: 8, right: 140, top: 16, bottom: 16, nodeWidth: 12, nodeGap: 10, draggable: false,
        emphasis: { focus: 'adjacency' }, lineStyle: { color: 'gradient', opacity: p.dark ? 0.32 : 0.4, curveness: 0.55 },
        label: { color: p.text, fontSize: 12 },
        data: [...ids].map((id) => ({ name: id, itemStyle: { color: color(id), borderWidth: 0 }, label: { formatter: () => label(id) } })),
        links: flows.map(([k, v]) => { const [s, tt] = k.split('|'); return { source: s, target: tt, value: v } }),
        tooltip: { formatter: (x: { dataType: string; data: { source?: string; target?: string; value?: number; name?: string } }) => x.dataType === 'edge' ? `${label(x.data.source!)} → ${label(x.data.target!)}<br/><b>${x.data.value}</b>` : label(x.data.name!) },
      }],
    }
  }, [flows, data, category, family, t])
  if (!data || !flows) return <Loading error={error} />
  const label = (id: string) => id.startsWith('c:') ? category(id.slice(2)) : id.startsWith('e:') ? t(`ev.${id.slice(2)}`) : family(id.slice(2))
  const table = {
    head: [t('chart.from'), t('chart.to'), t('chart.value')], align: ['left', 'left', 'right'] as ('left' | 'right')[],
    rows: flows.map(([k, v]) => { const [a, b] = k.split('|'); return [label(a), label(b), v] }),
  }
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.tools')} title={t('flow.title')} lede={t('flow.lede')}>
        <div className="head-actions">
          <a className="btn" href={href(lang, 'matrix')}>{t('page.matrix')} →</a>
          <a className="btn" href={href(lang, 'atlas')}>{t('nav.atlas')} →</a>
        </div>
      </PageHead>
      <Panel flush><Chart option={option} height={760} narrowView="table" table={table} label={t('flow.title')} /></Panel>
    </div>
  )
}
