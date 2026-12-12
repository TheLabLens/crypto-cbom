import { useEffect, useMemo, useRef, useState } from 'react'
import { componentLabel, loadProject, type ProjectDetail } from '../data'
import { GraphCanvas, type CanvasGraph, type GraphHandle } from '../graph/GraphCanvas'
import { SHAPE } from '../graph/renderer'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import snapshot from './aave.json'

const core = snapshot.markets.find(m => m.name === 'core')!
const hub = 'Aave V3'
const projectIds = new Map([[hub, 'aave-v3'], ['Lido', 'lido']])
const affiliations = new Map<string, typeof core.assets>()
for (const asset of core.assets) {
  for (const party of [asset.asset, asset.price]) {
    if (!party) continue
    if (!affiliations.has(party)) affiliations.set(party, [])
    affiliations.get(party)!.push(asset)
  }
}
const parties = [hub, ...[...affiliations.keys()].sort((a,b) => a.localeCompare(b))]
type Item = { kind: 'project' | 'repo' | 'library'; key: string; title: string; url?: string }

function topology(details: ProjectDetail[], p: Palette) {
  const graph: CanvasGraph = { rings: [0, 119, 232, 364].map(radius => ({ radius, label: '' })), nodes: [], links: [] }
  const items: Item[] = []
  const neighbors: number[][] = []
  function add(item: Item, band: number, label: string, color: string, size: number, sector?: number) {
    const index = items.length
    items.push(item)
    neighbors.push([])
    graph.nodes.push({ label, band, sector, size, fill: color, rim: color,
      labelPriority: [5, 5, 4, 1][band], shape: [SHAPE.ring, SHAPE.outline, SHAPE.halo, SHAPE.dot][band] })
    return index
  }
  function link(s: number, t: number, color: string, alpha: number) {
    graph.links.push({ s, t, color, alpha })
    neighbors[s].push(t)
    neighbors[t].push(s)
  }
  for (const [i, name] of parties.entries()) {
    const angle = (i - parties.indexOf('Lido')) * 2 * Math.PI / (parties.length - 1)
    add({ kind: 'project', key: name, title: name }, i ? 1 : 0, name, i ? p.ev.search : p.accent, i ? 15 : 26, angle)
    if (i) link(0, i, p.ev.search, .58)
  }
  const libraries = new Map<string, number>()
  for (const detail of details) {
    const owner = parties.findIndex(name => projectIds.get(name) === detail.project.project_id)
    const repos = new Map<string, number>()
    detail.repos.forEach((repo, i) => {
      const title = repo.url.replace('https://github.com/', '')
      const angle = (owner === 0 ? Math.PI : 0) + (i - (detail.repos.length - 1) / 2) * .64
      const index = add({ kind: 'repo', title, key: repo.id, url: repo.commit ? repo.url + '/tree/' + repo.commit : repo.url },
        2, title.split('/').pop()!, p.ev.dep, 12, angle)
      repos.set(repo.id, index)
      link(owner, index, p.ev.dep, .8)
    })
    for (const c of detail.components) {
      if (c.kind !== 'library') continue
      const title = componentLabel(c).name
      if (!libraries.has(c.id)) {
        libraries.set(c.id, add({ kind: 'library', key: c.id, title }, 3, title, p.accent, 5))
      }
      const index = libraries.get(c.id)!
      for (const repo of c.repos) link(repos.get(repo)!, index, p.accent, .075)
    }
  }
  const shared = new Set<number>()
  for (const index of libraries.values()) {
    const owners = new Set(neighbors[index].map(repo => neighbors[repo][0]))
    if (owners.size > 1) {
      shared.add(index)
      graph.nodes[index].fill = graph.nodes[index].rim = p.ev.claim
      graph.nodes[index].size = 7
    }
  }
  return { graph, items, neighbors, shared, libraries }
}

export function ProjectStars({ open }: { open: (market: typeof core, address: string) => void }) {
  const { lang, t } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const canvas = useRef<GraphHandle>(null)
  const [details, setDetails] = useState<ProjectDetail[]>([])
  const [loaded, setLoaded] = useState(false)
  const [selected, setSelected] = useState(0)
  const [hover, setHover] = useState<number | null>(null)
  const [query, search] = useState('')
  const [ready, setReady] = useState(false)
  const [webgl] = useState(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  useEffect(() => {
    let active = true
    Promise.allSettled([...projectIds.values()].map(loadProject)).then(results => {
      if (!active) return
      setDetails(results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []))
      setLoaded(true)
    })
    return () => { active = false }
  }, [])
  const { graph, items, neighbors, shared, libraries } = useMemo(() => topology(details, palette(theme)), [details, theme])
  const item = items[selected]
  const focus = hover ?? selected
  const nearby = neighbors[selected]
  const projects = nearby.filter(i => items[i].kind === 'project' && i !== 0)
  const repos = nearby.filter(i => items[i].kind === 'repo')
  const libs = nearby.filter(i => items[i].kind === 'library')
  const assets = affiliations.get(item.key) ?? []
  const related = parties.flatMap((name, i) => {
    if (i === selected) return []
    const common = assets.filter(a => a.asset === name || a.price === name)
    return common.length ? [{ i, name, common }] : []
  })
  const otherProjects = parties.flatMap((_, i) => i && i !== selected && !related.some(r => r.i === i) ? [i] : [])
  const id = projectIds.get(item.key)
  useEffect(() => {
    const renderer = canvas.current?.renderer
    if (!renderer || !ready) return
    if (!focus) { renderer.highlight(null); return }
    const highlighted = new Set([focus, ...neighbors[focus]])
    if (items[focus].kind === 'project') {
      for (const repo of neighbors[focus]) {
        if (items[repo].kind === 'repo') neighbors[repo].forEach(i => highlighted.add(i))
      }
    } else {
      for (const i of [...highlighted]) {
        if (items[i].kind === 'repo') highlighted.add(neighbors[i][0])
      }
      highlighted.add(0)
    }
    const links = graph.links.flatMap(({ s, t }, i) => highlighted.has(s) && highlighted.has(t) ? [i] : [])
    renderer.highlight(highlighted, links)
  }, [graph, items, neighbors, focus, ready])
  function choose(index: number) {
    search('')
    setSelected(index)
    setHover(null)
  }
  const results = items.flatMap((entry, i) => {
    const terms = [entry.title, entry.key, ...(affiliations.get(entry.key) ?? []).map(r => r.symbol)]
    return terms.join(' ').toLowerCase().includes(query.trim().toLowerCase()) ? [i] : []
  })
  const kinds = { project: zh ? '项目 / 服务' : 'Project / service', repo: 'GitHub', library: zh ? '密码库' : 'Library' }
  function pick(i: number) {
    const entry = items[i]
    return <button key={entry.key} onClick={() => choose(i)}>{entry.title}
      <small>{entry.kind === 'repo' ? `${neighbors[i].length - 1} ${kinds.library}` : kinds[entry.kind]} →</small>
    </button>
  }
  return <><div className={'ap-sky ap-code' + (webgl ? '' : ' ap-no-gl')}>
    {webgl && <div className="ap-stage">
      <GraphCanvas graph={graph} ref={canvas} onHover={hit => setHover(hit?.index ?? null)}
        onProgress={p => setReady(p === 1)} onClick={i => choose(i ?? 0)} />
      <div className="ap-key ap-code-key">
        <span style={{color:'var(--ev-search)'}}>● {kinds.project} {parties.length}</span>
        <span style={{color:'var(--ev-dep)'}}>● GitHub {details.reduce((n, d) => n + d.repos.length, 0)}</span>
        <span>● {kinds.library} {libraries.size}</span>
        <span style={{color:'var(--ev-claim)'}}>● {zh ? '跨项目共享' : 'Shared'} {shared.size}</span>
      </div>
      <div className="atlas-zoom glass">
        <button aria-label={t('atlas.zoomIn')} onClick={() => canvas.current?.zoomBy(1.4)}>+</button>
        <button aria-label={t('atlas.zoomOut')} onClick={() => canvas.current?.zoomBy(1 / 1.4)}>−</button>
        <button aria-label={t('atlas.fit')} onClick={() => { choose(0); canvas.current?.fit() }}>⤢</button>
      </div>
    </div>}
    <aside>
      <input type="search" aria-label={zh ? '星图搜索' : 'Search graph'} placeholder={zh ? '搜索项目、资产、仓库或密码库' : 'Project, asset, repo or library'} value={query} onChange={e => search(e.target.value)} />
      {loaded && details.length < projectIds.size && <p>{zh ? '部分项目数据缺失，请先运行 cbom export site。' : 'Missing project data. Run cbom export site.'}</p>}
      <div className="ap-picks" key={query || selected}>
        {query ? (results.length ? results.map(pick) : <p>{zh ? '没有匹配节点' : 'No matches'}</p>) : <>
          {selected !== 0 && <button onClick={() => choose(0)}>← {zh ? '返回全图' : 'Overview'}</button>}
          <h2>{item.title}</h2>
          {id && <a href={href(lang, 'project', id)}>{zh ? '项目档案' : 'Project profile'} ↗</a>}
          {item.url && <a href={item.url} target="_blank" rel="noreferrer">GitHub ↗</a>}
          {item.kind === 'library' && <a href={href(lang, 'library', item.key)}>{zh ? '密码库与原语' : 'Library and primitives'} ↗</a>}
          {item.kind === 'project' && !id && <p>{zh ? '该项目尚未对齐 CBOM 仓库。' : 'No verified CBOM repository mapping.'}</p>}
          {item.kind === 'repo' && <p>{zh ? '所属项目' : 'Project'} · {items[nearby[0]].title}</p>}
          {item.kind === 'library' && <p>{[...new Set(repos.map(i => items[neighbors[i][0]].title))].join(' · ')}</p>}
          {repos.length > 0 && <><h3>GitHub · {repos.length}</h3>{repos.map(pick)}</>}
          {selected === 0 && projects.length > 0 && <><h3>{zh ? '关联项目与服务' : 'Connected projects and services'}</h3>{projects.map(pick)}</>}
          {item.kind === 'repo' && <><h3>{kinds.library} · {libs.length}</h3>{libs.map(pick)}</>}
          {related.length > 0 && <><h3>{zh ? '经同一储备关联' : 'Via the same reserve'}</h3>
            {related.map(({i, name, common}) => <button key={name} onClick={() => choose(i)}>{name}
              <small>{common[0].symbol}{common.length > 1 ? ' +' + (common.length - 1) : ''} →</small></button>)}</>}
          {assets.length > 0 && <button onClick={() => choose(0)}>{zh ? '接入市场 · Aave V3 Core' : 'Listed on Aave V3 Core'} →</button>}
          {assets.length > 0 && <><h3>Core · {zh ? '关联储备' : 'Reserves'} {assets.length}</h3>
            {assets.map(a => <button key={a.address} onClick={() => open(core, a.address)}>{a.symbol}
              <small>{a.price === item.key ? (zh ? '价格服务' : 'Feed') : (zh ? '资产归属' : 'Affiliation')} ↓</small></button>)}</>}
          {assets.length > 0 && otherProjects.length > 0 && <details>
            <summary>{zh ? '同市场其他项目与服务' : 'Others in this market'} · {otherProjects.length}</summary>
            {otherProjects.map(pick)}
          </details>}
        </>}
      </div>
    </aside>
  </div>
    <p className="ap-note">{zh ? '项目关联来自 Core 的资产归属与价格配置。仓库层包含开发和生产依赖，仅表示代码中可见的密码库。' :
      'Core links reflect asset and pricing configuration. Repository scans include development and production dependencies. Runtime use is unverified.'}</p>
  </>
}
