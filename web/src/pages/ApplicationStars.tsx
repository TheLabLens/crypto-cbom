import { useEffect, useMemo, useRef, useState } from 'react'
import { GraphCanvas, type CanvasGraph, type GraphHandle } from '../graph/GraphCanvas'
import { SHAPE } from '../graph/renderer'
import { useT } from '../i18n'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import { ProjectStars } from './ProjectStars'
import { ProjectName } from '../components/ProjectLogo'
import { atlas, snapshot } from './applicationData'

export const marketNames: Record<string, string> = { core: 'Core', etherfi: 'EtherFi', horizon: 'Horizon', lido: 'Lido' }
type Market = typeof snapshot.markets[number]
type View = 'shared' | 'all' | 'projects' | 'prices'
const entries = snapshot.markets.flatMap(market => market.assets.map(asset => ({
  market, address: asset.address, symbol: asset.symbol, oracle: asset.oracle,
  party: 'asset' in asset ? asset.asset : undefined,
})))
type Entry = typeof entries[number]

function affiliation(asset: Entry, variant: 'plain' | 'ring' = 'plain') {
  const party = atlas.reserves[asset.address]?.party
  const id = party && atlas.projects[party]?.formal
  return id && asset.party ? <ProjectName id={id} name={asset.party} variant={variant} /> : asset.party
}

function groupBy(rows: Entry[], key: (row: Entry) => string) {
  const groups = new Map<string, Entry[]>()
  for (const row of rows) {
    const id = key(row)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(row)
  }
  return groups
}

const byAsset = groupBy(entries, r => r.address)
const short = (address: string) => address.slice(0, 6) + '…' + address.slice(-4)

function buildStars(view: View, p: Palette) {
  const marketView = view === 'shared' || view === 'all'
  const root = marketView ? 'Aave V3' : 'Core'
  const innerColor = view === 'prices' ? p.ev.dep : p.ev.search
  const groups = new Map<string, Entry[]>()
  if (marketView) {
    for (const m of snapshot.markets) {
      groups.set(marketNames[m.name], entries.filter(r => r.market === m && (view === 'all' || byAsset.get(r.address)!.length > 1)))
    }
  } else {
    const core = entries.filter(r => r.market.name === 'core')
    if (view === 'projects') {
      for (const [party, list] of groupBy(core.filter(r => r.party), r => r.party!)) groups.set(party, list)
    } else {
      for (const [address, list] of groupBy(core, r => r.oracle)) {
        if (list.length > 1) groups.set(short(address), list)
      }
    }
  }
  const rows = [...groups.values()].flat()
  const reserves = [...groupBy(rows, r => r.address).values()].sort((a, b) => b.length - a.length)
  const graph: CanvasGraph = {
    rings: [0, 110, 267].map(radius => ({ radius, label: '' })),
    nodes: [{ label: root, band: 0, size: 23, shape: SHAPE.ring, fill: p.accent, rim: p.accent, labelPriority: 5 }],
    links: [],
  }
  const members = [rows]
  const outer = new Map<string, number>()
  const dense = reserves.length > 35
  for (const list of reserves) {
    const asset = list[0]
    const fill = list.length > 1 ? p.ev.claim : p.accent
    outer.set(asset.address, graph.nodes.length)
    members.push(list)
    graph.nodes.push({
      label: asset.symbol, band: 2, size: dense ? 4 + list.length : 7 + list.length,
      shape: SHAPE.halo, fill, rim: fill, labelPriority: list.length > 1 ? 6 : 3,
    })
  }
  let angle = marketView ? .32 : 0
  for (const [label, list] of groups) {
    const index = graph.nodes.length
    members.push(list)
    graph.nodes.push({
      label, band: 1, size: 12 + Math.min(7, Math.sqrt(list.length)), shape: SHAPE.outline,
      fill: innerColor, rim: innerColor, labelPriority: 5, sector: angle,
    })
    angle += Math.PI * 2 / groups.size
    graph.links.push({ s: 0, t: index, color: innerColor, alpha: .75 })
    for (const [offset, row] of list.entries()) {
      const t = outer.get(row.address)!
      if (view === 'prices') {
        graph.nodes[t].sector = graph.nodes[index].sector! + (offset - (list.length - 1) / 2) * .53
      }
      graph.links.push({ s: index, t, color: graph.nodes[t].fill, alpha: dense ? .32 : .62 })
    }
  }
  return { graph, members, reserves, innerColor, marketView }
}

export function ApplicationStars({ code, showCode, open }: { code: boolean; showCode: (value: boolean) => void; open: (market: Market, address: string) => void }) {
  const { lang, t } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const canvas = useRef<GraphHandle>(null)
  const [view, setView] = useState<View>('shared')
  const [selected, select] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [webgl] = useState(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  const [ready, setReady] = useState(false)
  const { graph, members, reserves, innerColor, marketView } = useMemo(() => buildStars(view, palette(theme)), [view, theme])
  const focus = selected ?? hover
  const node = focus === null ? null : graph.nodes[focus]
  const list = focus === null ? [] : members[focus]
  const tabs: Record<View, string> = {
    shared: zh ? '跨市场资产' : 'Shared assets', all: zh ? '全部储备' : 'All reserves',
    projects: zh ? 'Core 资产归属' : 'Core affiliations', prices: zh ? 'Core 共享价格源' : 'Core shared sources',
  }
  const inner = marketView ? (zh ? '市场' : 'Markets') : view === 'projects' ? (zh ? '项目与机构' : 'Affiliations') : (zh ? '一级价格源' : 'Sources')
  useEffect(() => {
    const renderer = canvas.current?.renderer
    if (!renderer || !ready) return
    if (!focus) { renderer.highlight(null); return }
    const nodes = new Set([0, focus])
    const links: number[] = []
    graph.links.forEach(({ s, t }, i) => {
      if (s === focus || t === focus) { nodes.add(s); nodes.add(t); links.push(i) }
    })
    graph.links.forEach(({ s, t }, i) => {
      if (s === 0 && nodes.has(t) && t !== focus) links.push(i)
    })
    renderer.highlight(nodes, links)
  }, [focus, graph, ready])
  function reset() {
    select(null)
    setHover(null)
    canvas.current?.fit()
  }
  return <section className="ap-stars">
    <div className="ap-tabs">
      <button aria-pressed={code} onClick={() => { reset(); showCode(true) }}>{zh ? '项目与密码库' : 'Projects & crypto'}</button>
      {(Object.keys(tabs) as View[]).map(key => <button key={key} aria-pressed={!code && view === key}
        onClick={() => { reset(); showCode(false); setView(key) }}>{tabs[key]}</button>)}
    </div>
    {code ? <ProjectStars open={open} /> : <div className={webgl ? "ap-sky" : "ap-sky ap-no-gl"}>
      {webgl && <div className="ap-stage">
        <GraphCanvas ref={canvas} graph={graph} onClick={select} onHover={hit => setHover(hit?.index ?? null)}
          onProgress={p => setReady(p === 1)} />
        <div className="atlas-zoom glass">
          <button aria-label={t('atlas.zoomIn')} onClick={() => canvas.current?.zoomBy(1.4)}>+</button>
          <button aria-label={t('atlas.zoomOut')} onClick={() => canvas.current?.zoomBy(1 / 1.4)}>−</button>
          <button aria-label={t('atlas.fit')} onClick={reset}>⤢</button>
        </div>
      </div>}
      <aside>
        <div className="ap-key"><span style={{color: innerColor}}>● {inner}</span>
          <span style={{color: view === 'shared' ? 'var(--ev-claim)' : 'var(--accent)'}}>● {zh ? '资产' : 'Assets'} · {reserves.length}</span>
          {view === 'all' && <span style={{color:'var(--ev-claim)'}}>● {zh ? '跨市场' : 'Shared'}</span>}
        </div>
        <h2>{node?.band === 0 && marketView ? <ProjectName id="aave-v3" name={node.label} size={24} variant="ring" />
          : node?.band === 1 && view === 'projects' ? affiliation(list[0], 'ring') : node?.label ?? tabs[view]}</h2>
        {focus === null || focus === 0 ? <>
          <p>{zh ? '选择资产，查看各市场的价格源。' : 'Select a reserve to compare price sources.'}</p>
          <div className="ap-picks">
            {reserves.map(([asset, ...rest], i) => <button key={asset.address} onClick={() => select(i + 1)}>
              {asset.symbol}<small>{marketView ? `${rest.length + 1} ${zh ? '个市场' : 'markets'}` : view === 'prices' ? short(asset.oracle) : affiliation(asset)}</small>
            </button>)}
          </div>
        </> : <>
          <p>{zh ? '按市场查看储备与一级价格源' : 'Reserve and price source by market'}</p>
          <div className="ap-picks">
            {list.map(row => <button key={row.market.name + row.address} onClick={() => open(row.market, row.address)}>
              {node?.band === 2 ? marketNames[row.market.name] : row.symbol}<small>{short(row.oracle)} ↓</small>
            </button>)}
          </div>
        </>}
        {selected !== null && <button className="ap-reset" onClick={reset}>← {zh ? '返回全图' : 'Show all'}</button>}
      </aside>
    </div>}
  </section>
}
