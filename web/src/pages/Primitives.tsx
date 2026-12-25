import { useCallback, useMemo, useState } from 'react'
import { CatalogSearch, MathTag, quantumKeys } from '../components/Catalog'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Icon } from '../components/Icons'
import { Segmented, Select, Switch } from '../components/kit'
import { RiskTag } from '../components/Metrics'
import { Panel } from '../components/Panel'
import { Loading, Notice, PageHead, qColor, useAsync, useMedia } from '../components/ui'
import { loadIndexed, loadLibs, type Algorithm } from '../data'
import { useT } from '../i18n'
import { familyDistribution, isWatched } from '../lib/catalog'
import { href, navigate } from '../router'
import type { Palette } from '../theme'

const quantum = Object.keys(quantumKeys) as Algorithm['quantum'][]

function FamilyChart({ algorithms, selected, select }: {
  algorithms: Algorithm[]; selected: string; select: (f: string) => void
}) {
  const { t, family } = useT()
  const narrow = useMedia('(max-width: 600px)')
  const groups = useMemo(() => familyDistribution(algorithms), [algorithms])
  const option = useCallback((p: Palette) => ({
    animation: false,
    grid: { left: narrow ? 92 : 118, right: 22, top: 6, bottom: 26 },
    tooltip: { trigger: 'axis', confine: true, axisPointer: { type: 'shadow' },
      backgroundColor: p.raised, borderColor: p.lineStrong, textStyle: { color: p.text, fontSize: 12 } },
    xAxis: { type: 'value', minInterval: 1, splitNumber: narrow ? 4 : 8,
      axisLabel: { color: p.text2 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, axisTick: { show: false }, axisLine: { lineStyle: { color: p.lineStrong } },
      axisLabel: { interval: 0, color: p.text2, fontSize: 12, margin: 12 },
      data: groups.map(g => ({ value: family(g.family), textStyle: g.family === selected ? { color: p.accent, fontWeight: 600 } : {} })) },
    series: quantum.map(q => ({
      name: t(quantumKeys[q]), type: 'bar', stack: 'q', barWidth: 14, cursor: 'pointer', itemStyle: { color: p.q[q] },
      data: groups.map(g => ({ value: g.counts[q], itemStyle: { opacity: selected === 'all' || selected === g.family ? 1 : 0.35 } })),
    })),
  }), [groups, family, selected, narrow, t])
  return <Panel className="cat-chart" title={t('cat.distribution')} count={algorithms.length}
    actions={<>
      <Select label={t('tbl.family')} value={selected} onChange={select}
        options={[{ value: 'all', label: t('filter.all') }, ...groups.map(g => ({ value: g.family, label: family(g.family) }))]} />
      {selected !== 'all' && <button className="btn" onClick={() => select('all')}>{t('cat.clearFamily')}</button>}
    </>}>
    <div className="cat-key">
      {quantum.map(q => <span key={q}><i style={{ background: qColor(q) }} />{t(quantumKeys[q])}</span>)}
      <span className="muted">{t('cat.chartHint')}</span>
    </div>
    <Chart option={option} height={34 + groups.length * 26} label={t('cat.distribution')}
      onClick={event => {
        const index = (event as { dataIndex?: number }).dataIndex
        if (index != null && groups[index]) select(groups[index].family)
      }} />
  </Panel>
}

export default function PrimitivesPage() {
  const { data, error } = useAsync(loadIndexed, [])
  const libs = useAsync(loadLibs, [])
  const libCount = useMemo(() => {
    const counts = new Map<string, number>()
    for (const l of libs.data ?? []) for (const id of l.algos) counts.set(id, (counts.get(id) ?? 0) + 1)
    return counts
  }, [libs.data])
  const { t, lang, family, primitive, num } = useT()
  const [fam, setFam] = useState('all')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [watch, setWatch] = useState(false)
  if (!data) return <Loading error={error} />
  const needle = q.trim().toLowerCase()
  const rows = data.summary.algorithms.filter(a => (fam === 'all' || a.family === fam)
    && (status === 'all' || a.quantum === status) && (!watch || isWatched(a))
    && (!needle || [a.id, a.name, a.family, family(a.family), a.assumption, a.params, primitive(a.primitive)]
      .some(text => text?.toLowerCase().includes(needle))))
  const cols: Column<Algorithm>[] = [
    { key: 'name', header: t('cat.algoName'), width: 'minmax(185px, 1.35fr)', sort: a => a.name,
      render: a => <><span className="cell-strong ellipsis" title={a.name}>{a.name}</span>
        {a.params && <span className="cat-sub mono ellipsis" title={a.params}>{a.params}</span>}</> },
    { key: 'family', header: t('cat.familyType'), width: 'minmax(152px, 1fr)', sort: a => a.family + a.primitive,
      render: a => <>{family(a.family)}<span className="cat-sub ellipsis">{primitive(a.primitive)}</span></> },
    { key: 'q', header: t('cat.quantum'), width: '153px', sort: a => a.quantum, render: a => <RiskTag kind={a.quantum} /> },
    { key: 'ai', header: t('cat.math'), width: '172px', sort: a => a.ai_math_status ?? '', render: a => <MathTag algo={a} /> },
    { key: 'assumption', header: t('cat.assumption'), width: 'minmax(190px, 2fr)', sort: a => a.assumption,
      render: a => <span className="muted ellipsis" title={a.assumption}>{a.assumption || '—'}</span> },
    { key: 'counts', header: null, width: '185px', align: 'right',
      sortParts: [
        { key: 'n', label: t('cat.projects'), sort: a => a.projects },
        { key: 'libs', label: t('cat.libCount'), sort: a => libCount.get(a.id) ?? 0 },
      ],
      render: a => <span className="cat-counts mono">{num(a.projects)} <span className="muted">/ {libs.data ? num(libCount.get(a.id) ?? 0) : libs.error ? '—' : '…'}</span></span> },
  ]
  return (
    <div className="page wide catalog">
      <PageHead title={<><Icon name="primitives" />{t('page.primitives')}</>} lede={t('cat.introAlgo')} />
      {libs.error && <Notice>{t('pr.libsFailed')}</Notice>}
      <FamilyChart algorithms={data.summary.algorithms} selected={fam} select={setFam} />
      <div className="toolbar-row">
        <CatalogSearch label={t('cat.algoSearch')} query={q} onChange={setQ} />
        <Segmented label={t('cat.quantum')} value={status} onChange={setStatus} options={[
          { value: 'all', label: t('filter.all') },
          ...quantum.filter(k => k !== 'unknown').map(k => ({ value: k, label: t(quantumKeys[k]) })),
        ]} />
        <Switch checked={watch} onChange={setWatch} label={t('cat.watch')} />
        <button className="btn" disabled={!q && fam === 'all' && status === 'all' && !watch}
          onClick={() => { setFam('all'); setQ(''); setStatus('all'); setWatch(false) }}>{t('cat.reset')}</button>
      </div>
      <DataTable testid="primitives-table" rows={rows} columns={cols} rowKey={a => a.id} onRow={a => navigate(href(lang, 'primitive', a.id))}
        initialSort={{ key: 'n', desc: true }} rowHeight={56} maxHeight={640} minWidth={1018} />
      {!rows.length && <p className="muted">{t('common.noResults')}</p>}
    </div>
  )
}
