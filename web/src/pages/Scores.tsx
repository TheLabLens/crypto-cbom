import { ProjectName } from '../components/ProjectLogo'
import { useCallback, useMemo } from 'react'
import type { ECharts } from 'echarts/core'
import { Chart } from '../components/Chart'
import { ProjectPicker } from '../components/ProjectPicker'
import { droppedText, useValidatedQuery } from '../components/useFilters'
import { GradeBadge, GradeByCategory } from '../components/report'
import { Term } from '../components/Term'
import { Loading, Notice, PageHead, Section, StatStrip, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import type { Allowed } from '../lib/filters'
import { GRADES, loadIndexed } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import type { Palette } from '../theme'

/** Deterministic vertical jitter in [-0.32, 0.32] so points of one category do not sit on one line. */
function jitter(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return (((h >>> 0) % 1000) / 1000 - 0.5) * 0.64
}

export default function ScoresPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const { t, lang, category, num } = useT()
  const mode = useStore((s) => s.mode)
  const allowed = useMemo<Allowed | null>(() => (data ? { focus: new Set(data.summary.projects.map((p) => p.id)) } : null), [data])
  const { query, dropped, clearDropped } = useValidatedQuery('scores', '', allowed)
  const focus = query.get('focus')
  const points = useMemo(() => {
    if (!data) return []
    return data.summary.projects.flatMap((p) => {
      const s = data.scores.get(p.id)
      if (!s || s.status === 'unscored') return []
      return [{ p, s, y: data.categories.indexOf(p.category) + jitter(p.id) }]
    })
  }, [data])
  const option = useCallback((pal: Palette) => {
    if (!data) return {}
    const g = data.summary.grading
    const groups = [...GRADES, '?'] as const
    const refLines = GRADES.map((k) => ({ xAxis: g.anchors[k], name: k, kind: 'ref',
      lineStyle: { color: pal.grade[k], type: 'dashed', width: 1.5 }, label: { formatter: `${k}`, color: pal.grade[k], position: 'end' } }))
    const cutLines = (Object.entries(g.cuts) as [string, number][]).map(([k, v]) => ({ xAxis: v, name: k, kind: 'cut',
      lineStyle: { color: pal.lineStrong, type: 'solid', width: 1 }, label: { show: false } }))
    return {
      grid: { left: 120, right: 40, top: 40, bottom: 48 },
      legend: { top: 0, textStyle: { color: pal.text2 }, data: groups.map((k) => (k === '?' ? t('grade.none') : t('grade.aria', { g: k }))) },
      tooltip: {
        trigger: 'item',
        formatter: (x: { componentType: string; data: { kind?: string; name?: string; xAxis?: number; pid?: string } }) => {
          if (x.componentType === 'markLine') {
            const d = x.data
            return d.kind === 'ref' ? `<b>${t('sc.ref', { g: d.name! })} · ${d.xAxis}</b><br/>${t(`ref.${d.name}`)}` : t('sc.cut', { v: d.xAxis! })
          }
          const pt = points.find((q) => q.p.id === x.data.pid)!
          const head = `<b>${pt.p.name}</b> · ${category(pt.p.category)}<br/>${pt.s.grade ? t('grade.aria', { g: pt.s.grade }) : t('grade.none')}${pt.s.scope === 'sdk_only' ? ` (${t('scope.sdk_only')})` : ''}`
          return mode === 'plain'
            ? `${head}<br/>${t('sc.tipPlain', { r: pt.s.r.toFixed(1) })}`
            : `${head}<br/>R ${pt.s.r.toFixed(1)} · Q ${pt.s.q} · S ${pt.s.s} · F ${pt.s.f} · C ${pt.s.c}`
        },
      },
      xAxis: { type: 'value', min: 0, max: 100, name: t('sc.x'), nameLocation: 'middle', nameGap: 28, nameTextStyle: { color: pal.text3 },
        axisLabel: { color: pal.text3 }, axisLine: { onZero: false, lineStyle: { color: pal.lineStrong } }, splitLine: { lineStyle: { color: pal.line } } },
      // Value axis so points can be jittered within their category band; labels sit on the integer band centres.
      yAxis: { type: 'value', min: -0.5, max: data.categories.length - 0.5, inverse: true,
        axisLabel: { color: pal.text2, customValues: data.categories.map((_, i) => i), formatter: (v: number) => category(data.categories[Math.round(v)]) },
        axisTick: { customValues: data.categories.map((_, i) => i) },
        splitLine: { show: false }, axisLine: { lineStyle: { color: pal.lineStrong } } },
      series: [...groups.map((k) => ({
        name: k === '?' ? t('grade.none') : t('grade.aria', { g: k }), type: 'scatter', symbolSize: 10,
        itemStyle: { color: pal.grade[k], opacity: 0.9 },
        emphasis: { scale: 1.6 },
        data: points.filter((q) => (q.s.grade ?? '?') === k).map((q) => ({
          value: [q.s.r, q.y], pid: q.p.id,
          ...(q.s.scope === 'sdk_only' ? { symbol: 'circle', itemStyle: { color: 'transparent', borderColor: pal.grade[k], borderWidth: 2 } } : {}),
          // The focused project is larger and labelled (§11.3).
          ...(q.p.id === focus ? { symbolSize: 18, itemStyle: { color: pal.grade[k], borderColor: pal.text, borderWidth: 2 }, z: 10,
            label: { show: true, formatter: q.p.name, position: 'right', color: pal.text, fontWeight: 600, fontSize: 13, backgroundColor: pal.raised, padding: [2, 6], borderRadius: 4 } } : {}),
        })),
      })),
      // Unnamed and absent from the legend, so no legend toggle hides the lines.
      { type: 'scatter', data: [], markLine: { symbol: 'none', silent: false, data: [...refLines, ...cutLines] } }],
    }
  }, [data, points, category, t, mode, focus])
  const showFocus = useCallback((c: ECharts) => {
    if (!focus) return
    const k = (points.find((q) => q.p.id === focus)?.s.grade ?? '?') as string
    const si = [...GRADES, '?'].indexOf(k)
    const di = points.filter((q) => (q.s.grade ?? '?') === k).findIndex((q) => q.p.id === focus)
    if (si >= 0 && di >= 0) setTimeout(() => c.dispatchAction({ type: 'showTip', seriesIndex: si, dataIndex: di }), 950)
  }, [focus, points])
  if (!data) return <Loading error={error} />
  const dist = Object.fromEntries(GRADES.map((g) => [g, 0])) as Record<string, number>
  let unscored = 0, ungraded = 0
  for (const s of data.scores.values()) {
    if (s.status === 'scored' && s.grade) dist[s.grade]++
    else if (s.status === 'unscored') unscored++
    else ungraded++
  }
  const sorted = [...points].sort((a, b) => b.s.r - a.s.r)
  const table = {
    head: [t('tbl.name'), t('tbl.type'), t('tbl.grade'), t('tbl.risk'), t('filter.scope')], align: ['left', 'left', 'left', 'right', 'left'] as ('left' | 'right')[],
    rows: sorted.map((q) => [
      <a key="n" className="cell-strong" href={href(lang, 'project', q.p.id)}><ProjectName id={q.p.id} name={q.p.name} /></a>, category(q.p.category),
      <GradeBadge key="g" grade={q.s.grade} scope={q.s.scope} size="sm" />, q.s.r.toFixed(1), t(`scope.${q.s.scope}`),
    ]),
  }
  return (
    <div className="page wide">
      <PageHead kicker={t('nav.risk')} title={t('page.scores')} lede={t('sc.lede')} />
      <StatStrip items={[...GRADES.map((g) => [dist[g], t('grade.aria', { g })] as [number, string]), [ungraded, t('grade.none')], [unscored, t('status.unscored.short')]]} />
      {dropped.length > 0 && <Notice>{t('filter.ignored', { list: droppedText(dropped, lang === 'zh' ? '、' : ', ') })}</Notice>}
      <Section title={t('sc.scatter')} lede={<>{t('sc.scatter.d')} <Term id="reference-profile">{t('sc.refTerm')}</Term></>}
        aside={<span className="focus-pick">
          {focus && <span className="chip" style={{ ['--c' as string]: 'var(--accent)' }}><ProjectName id={focus} name={data.projectById.get(focus)?.name ?? focus} />
            <button type="button" className="chip-x" aria-label={t('cmp.remove', { name: data.projectById.get(focus)?.name ?? focus })} onClick={() => navigate(href(lang, 'scores'), true)}>×</button></span>}
          <ProjectPicker idx={data} label={t('sc.focus')} onPick={(id) => { clearDropped(); navigate(href(lang, 'scores', '', { focus: id }), true) }} />
        </span>}>
        <div className="sc-grid">
          <Panel flush>
            <Chart option={option} height={90 + data.categories.length * 48} table={table} label={t('sc.scatter')} narrowView="table" onReady={showFocus}
              onClick={(x) => { const pid = (x.data as { pid?: string })?.pid; if (pid) navigate(href(lang, 'project', pid)) }} />
          </Panel>
          <Panel title={t('sc.refs')} flush testid="reference-cases">
            <table className="table ref-table">
              <thead><tr><th>{t('tbl.grade')}</th><th className="r">{t('sc.col.refR')}</th><th>{t('sc.col.case')}</th></tr></thead>
              <tbody>
                {GRADES.map((g) => (
                  <tr key={g}>
                    <td><GradeBadge grade={g} size="sm" /></td>
                    <td className="r"><span className="num">{num(data.summary.grading.anchors[g])}</span></td>
                    <td className="muted small">{t(`ref.${g}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </div>
      </Section>
      <Section title={t('sc.byCategory')} lede={t('sc.byCategory.d')}>
        <Panel flush><GradeByCategory idx={data} height={80 + data.categories.length * 34} /></Panel>
      </Section>
    </div>
  )
}
