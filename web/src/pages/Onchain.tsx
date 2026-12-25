import { ProjectName } from '../components/ProjectLogo'
import { useCallback, useMemo, useState } from 'react'
import { Select } from '../components/kit'
import { Chart } from '../components/Chart'
import { DataTable, type Column } from '../components/DataTable'
import { Loading, PageHead, Section, StatStrip, useAsync } from '../components/ui'
import { Panel } from '../components/Panel'
import { loadIndexed, loadOnchain } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import type { Palette } from '../theme'

const chainNames: Record<string, string> = {
  'evm:1': 'Ethereum', 'evm:56': 'BNB Chain', 'evm:42161': 'Arbitrum One', 'solana:mainnet': 'Solana',
}

interface Target { id: string; project: string; chain: string; address: string; role: string; source: string; algos: Set<string>; methods: Set<string>; findings: number }

export default function OnchainPage() {
  const rows = useAsync(loadOnchain, [])
  const idx = useAsync(loadIndexed, [])
  const { t, lang, num } = useT()
  const [chain, setChain] = useState('all')
  const view = useMemo(() => {
    if (!rows.data) return null
    const targets = new Map<string, Target>()
    const byRule = new Map<string, number>()
    const chains = new Set<string>()
    for (const r of rows.data) {
      chains.add(r.chain)
      if (chain !== 'all' && r.chain !== chain) continue
      const tg = targets.get(r.target_id) ?? targets.set(r.target_id, { id: r.target_id, project: r.project_id, chain: r.chain, address: r.address, role: r.role, source: r.source_url, algos: new Set(), methods: new Set(), findings: 0 }).get(r.target_id)!
      if (!r.method) continue
      tg.findings++; tg.methods.add(r.method); if (r.algo_id) tg.algos.add(r.algo_id)
      const label = r.rule_id!.replace('evm.precompile.', 'precompile ').replace('solana.syscall.', '').replace('evm.opcode.', 'opcode ').replace(/^api\./, '')
      byRule.set(label, (byRule.get(label) ?? 0) + 1)
    }
    return { chains: [...chains], targets: [...targets.values()], byRule: [...byRule].sort((a, b) => b[1] - a[1]).slice(0, 18) }
  }, [rows.data, chain])
  const option = useCallback((p: Palette) => ({
    grid: { left: 190, right: 30, top: 10, bottom: 24 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', axisLabel: { color: p.text3 }, splitLine: { lineStyle: { color: p.line } } },
    yAxis: { type: 'category', inverse: true, data: view?.byRule.map((r) => r[0]) ?? [], axisLabel: { color: p.text2, fontFamily: 'IBM Plex Mono' } },
    series: [{ type: 'bar', barWidth: 12, data: view?.byRule.map((r) => r[1]) ?? [], itemStyle: { color: p.ev.onchain, borderRadius: 2 } }],
  }), [view])
  if (!view || !idx.data) return <Loading error={rows.error ?? idx.error} />
  const cols: Column<Target>[] = [
    { key: 'project', header: t('kind.project'), width: '140px', render: (r) => <ProjectName id={r.project} name={idx.data!.projectById.get(r.project)?.name ?? r.project} className="cell-strong" />, sort: (r) => r.project },
    { key: 'target', header: t('tbl.target'), width: 'minmax(140px, 1fr)', render: (r) => <span className="mono small">{r.id.split('/')[1]}</span>, sort: (r) => r.id },
    { key: 'chain', header: t('tbl.chain'), width: '140px', render: (r) => <span className="muted small" title={r.chain}>{chainNames[r.chain] ?? r.chain}</span>, sort: (r) => chainNames[r.chain] ?? r.chain },
    { key: 'algos', header: t('tbl.primitives'), width: 'minmax(200px, 2fr)', render: (r) => <span className="small ellipsis">{[...r.algos].map((a) => idx.data!.algoById.get(a)?.name ?? a).join(', ')}</span>, sort: (r) => r.algos.size },
    { key: 'methods', header: t('oc.methods'), width: 'minmax(160px, 1fr)', render: (r) => <span className="faint small ellipsis">{[...r.methods].map((m) => t(`oc.method.${m}`)).join(' · ')}</span> },
    { key: 'n', header: t('tbl.findings'), width: '100px', align: 'right', render: (r) => <span className="num">{num(r.findings)}</span>, sort: (r) => r.findings },
  ]
  const chains = new Set(view.targets.map((x) => x.chain))
  return (
    <div className="page">
      <PageHead kicker={t('nav.explore')} title={t('oc.title')} lede={t('oc.lede')} />
      <div className="toolbar-row">
        <Select label={t('tbl.chain')} value={chain} onChange={setChain} options={[
          { value: 'all', label: t('filter.all') },
          ...view.chains.map(value => ({ value, label: chainNames[value] ?? value })),
        ]} />
      </div>
      <StatStrip items={[[view.targets.length, t('stat.onchain')], [chains.size, t('tbl.chain')], [new Set(view.targets.map((x) => x.project)).size, t('stat.projects')], [view.targets.reduce((sum, x) => sum + x.findings, 0), t('tbl.findings')]]} />
      <DataTable key={chain} rows={view.targets} columns={cols} rowKey={(r) => r.id} onRow={(r) => navigate(href(lang, 'project', r.project))} initialSort={{ key: 'n', desc: true }} height={560} />
      <Section title={t('oc.rules')}><Panel flush><Chart option={option} height={460} /></Panel></Section>
    </div>
  )
}
