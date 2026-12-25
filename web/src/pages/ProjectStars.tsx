import { ProjectName } from '../components/ProjectLogo'
import { useEffect, useMemo, useRef, useState } from 'react'
import { GraphCanvas, type CanvasGraph, type GraphHandle } from '../graph/GraphCanvas'
import { SHAPE } from '../graph/renderer'
import { loadIndexed } from '../data'
import { useAsync } from '../components/ui'
import { useT } from '../i18n'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import { affiliations, atlas, connections, core, hub, items, parties, protocol, scopes, type Kind } from './applicationData'

const kind = (id: string) => items.get(id)!.kind
const title = (id: string) => items.get(id)!.title
const shards = import.meta.glob<Record<string, string[][]>>('./atlas-data/????????????.json', { import: 'default' })

function Manifest({ repo, lib, zh }: {repo: string; lib: string; zh: boolean}) {
  const r = atlas.repos[repo]
  const [rows, set] = useState<string[][]>()
  useEffect(() => {
    let active = true
    const load = shards['./atlas-data/' + r.shard + '.json']
    load().then(data => { if (active) set(data[lib]) }).catch(() => { if (active) set([]) })
    return () => { active = false }
  }, [r, lib])
  return <div className="ax-proof">
    {!rows ? '…' : !rows.length ? (zh ? '明细加载失败' : 'Details unavailable') :
      rows.map(([file, version, type, scope], i) => <div key={i}>
        <a href={`https://github.com/${r.name}/blob/${r.commit}/${file}`} target="_blank" rel="noreferrer">{file} ↗</a>
        <div>{version || '—'} · {type} · {scopes[scope][zh ? 0 : 1]}</div>
      </div>)}
  </div>
}

// Follow only the next meaningful layer. Never imply links between siblings.
function topology(root: string, adj: Map<string,string[]>, p: Palette) {
  const colors = { project: p.ev.search, repo: p.ev.dep, library: p.accent, primitive: p.ev.claim }
  const graph: CanvasGraph = { rings: [], nodes: [], links: [] }
  const ids = [root]
  const levels = new Map([[root, 0]])
  const pairs: [string,string][] = []
  for (const source of ids) {
    const level = levels.get(source)!
    for (const target of adj.get(source)!) {
      if (level && !(
        (root === hub && ((level === 1 && kind(target) === 'repo') || (level === 2 && kind(target) === 'library'))) ||
        (level === 1 && kind(root) === 'project' && kind(source) === 'repo' && kind(target) === 'library') ||
        (level === 1 && kind(root) === 'library' && kind(source) === 'repo' && kind(target) === 'project') ||
        (level === 1 && kind(root) === 'repo' && kind(source) === 'library' && kind(target) === 'primitive') ||
        (level === 1 && kind(root) === 'primitive' && kind(target) === 'repo')
      )) continue
      if (!levels.has(target)) { levels.set(target, level + 1); ids.push(target) }
      if (levels.get(target) === level + 1) pairs.push([source,target])
    }
  }
  const positions = new Map(ids.map((id,i) => [id,i]))
  const depth = Math.max(...levels.values())
  graph.rings = [0, ...(depth === 3 ? [167,275,389] : depth === 2 ? [165,310] : [200])]
    .map(radius => ({ radius, label: '' }))
  const counts = { project: 0, repo: 0, library: 0, primitive: 0 }
  const lane = graph.rings.map((_,i) => ids.filter(id => levels.get(id) === i))
  ids.forEach(id => {
    const band = levels.get(id)!
    const k = kind(id)
    if (id !== hub) counts[k]++
    const color = band ? colors[k] : p.accent
    const text = k === 'repo' ? title(id).split('/').pop()! : title(id)
    graph.nodes.push({ label: text.length > 29 ? text.slice(0,26) + '…' : text,
      band, sector: (lane[band].indexOf(id) + .25) * Math.PI * 2 / lane[band].length, size: !band ? 24 : band === 1 ? (k === 'library' ? 7 : 13) : k === 'repo' ? 10 : 5,
      shape: !band ? SHAPE.ring : k === 'project' ? SHAPE.outline : k === 'repo' ? SHAPE.halo : SHAPE.dot,
      fill: color, rim: color, labelPriority: !band ? 8 : 5 - band })
  })
  for (const [from,to] of pairs) graph.links.push({ s: positions.get(from)!, t: positions.get(to)!,
    color: colors[kind(to)], alpha: levels.get(to) === 1 ? .62 : pairs.length > 150 ? .13 : .35 })
  return { graph, ids, counts, colors }
}

export function ProjectStars({ open }: { open: (market: typeof core, address: string) => void }) {
  const { lang, t } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const canvas = useRef<GraphHandle>(null)
  const [webgl] = useState(() => Boolean(document.createElement('canvas').getContext('webgl2')))
  const [query, search] = useState('')
  const [hover, setHover] = useState<string>()
  const [proof, inspect] = useState('')
  const route = useRoute()
  const { data: index } = useAsync(loadIndexed, [])
  const node = route.query.get('node') || hub
  const root = items.has(node) ? node : hub
  const requested = route.query.get('scope') || 'all'
  const scope = Object.hasOwn(scopes, requested) ? requested : 'all'
  useEffect(() => { search(''); inspect(''); setHover(undefined) }, [root, scope])
  const adj = useMemo(() => connections(scope), [scope])
  const { graph, ids, counts, colors } = useMemo(() => topology(root, adj, palette(theme)), [root, adj, theme])
  const neighbors = adj.get(root)!
  const assets = affiliations.get(root) ?? []
  const project = atlas.projects[root]
  const repo = atlas.repos[root]
  const labels = { project: zh ? '项目与服务' : 'Projects', repo: 'GitHub',
    library: zh ? '密码库' : 'Libraries', primitive: zh ? '原语' : 'Primitives' }
  const kinds = Object.keys(labels) as Kind[]
  function choose(id: string, filter = scope) {
    search('')
    if (id === root && filter === scope) return
    navigate(href(lang, 'applications', '', { node: id, scope: filter }))
  }
  useEffect(() => {
    const renderer = canvas.current?.renderer
    if (!renderer) return
    const i = hover ? ids.indexOf(hover) : -1
    if (i <= 0) { renderer.highlight(null); return }
    const nodes = new Set([i])
    const edges: number[] = []
    graph.links.forEach(({s,t},j) => {
      if (s === i || t === i) { nodes.add(s); nodes.add(t); edges.push(j) }
    })
    renderer.highlight(nodes, edges)
  }, [hover, graph, ids])
  const term = query.trim().toLowerCase()
  const matches = (text: string) => text.toLowerCase().includes(term)
  const exact = (id: string) => Number([title(id), id].some(s => s.toLowerCase() === term))
  const results = term ? [...items.keys()].filter(id => matches(title(id)+' '+id))
    .sort((a,b) => exact(b) - exact(a)) : []
  const catalog = term ? Object.entries(atlas.catalog).filter(([id,name]) => index?.projectById.has(id) && matches(name+' '+id)) : []
  const reserves = term ? core.assets.filter(a => matches(a.symbol+' '+a.address)) : assets
  function nodeTitle(id: string, variant: 'plain' | 'ring' = 'plain') {
    const formal = id === hub ? 'aave-v3' : atlas.projects[id]?.formal
    return formal ? <ProjectName id={formal} name={title(id)} variant={variant} /> : title(id)
  }
  function pick(id: string, hint?: string) {
    return <button key={id} onClick={() => choose(id)} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(undefined)}>
      {nodeTitle(id)}<small>{hint ?? labels[kind(id)]} →</small>
    </button>
  }
  function entry(id: string) {
    const pair = repo && kind(id) === 'library' ? [root,id] : kind(root) === 'library' && kind(id) === 'repo' ? [id,root] : null
    if (pair) {
      const [r,l] = pair
      return <div className="ax-edge" key={id}>
        {pick(id, scopes[atlas.repos[r].libs[l]][zh ? 0 : 1])}
        <button className="ax-toggle" aria-expanded={proof === id} onClick={() => inspect(proof === id ? '' : id)}>
          {proof === id ? '−' : '+'} {zh ? '版本与清单' : 'Versions & manifests'}
        </button>
        {proof === id && <Manifest repo={r} lib={l} zh={zh} />}
      </div>
    }
    if (root === hub) return pick(id, id === protocol ? (zh ? '市场协议' : 'Protocol') :
      (affiliations.get(id)?.length ?? 0) + (id.startsWith('svc:') ? (zh ? ' 项定价' : ' feeds') : (zh ? ' 项资产' : ' assets')))
    if (id === hub) return pick(id, zh ? '关联市场' : 'Market')
    if (project?.parent === id) return pick(id, zh ? '上级项目' : 'Parent')
    if (atlas.projects[id]?.parent === root) return pick(id, zh ? '产品 / 版本' : 'Product')
    if (kind(id) === 'primitive') return pick(id, atlas.libs[root][id])
    if (kind(root) === 'primitive') return pick(id, atlas.libs[id][root])
    if (kind(id) === 'repo' && atlas.repos[id].status === 'deferred') return pick(id, zh ? '暂缓扫描' : 'Deferred')
    if (kind(id) === 'repo') return pick(id, adj.get(id)!.filter(x => kind(x) === 'library').length + ' ' + labels.library)
    return pick(id)
  }
  const reverseProjects = new Set<string>()
  if (kind(root) === 'primitive' || kind(root) === 'library') {
    for (const id of ids) {
      if (kind(id) === 'repo') for (const owner of Object.keys(atlas.repos[id].owners)) reverseProjects.add(owner)
    }
  }
  const reserveButtons = reserves.map(a => <button key={a.address} onClick={() => { search(''); open(core,a.address) }}>
    {a.symbol}<small>{zh ? '储备路径' : 'Reserve'} ↓</small></button>)
  const groups = (root === hub ? ['project'] as Kind[] :
    kind(root) === 'library' ? ['primitive','repo'] as Kind[] : kinds)
  const related = parties.filter(id => id !== root && affiliations.get(id)!.some(a => assets.includes(a)))
  return <>
    <div className="ax-bar">
      <button onClick={() => choose(hub,'all')}>{zh ? '全图' : 'Overview'}</button>
      <span> / {nodeTitle(root)}</span>
      <select aria-label={zh ? '仓库依赖作用域' : 'Repository dependency scope'} value={scope} onChange={e => choose(root,e.target.value)}>
        {Object.entries(scopes).map(([k,v]) => <option key={k} value={k}>{v[zh ? 0 : 1]}</option>)}
      </select>
    </div>
    <div className={'ap-sky ap-code' + (webgl ? '' : ' ap-no-gl')}>
      {webgl && <div className="ap-stage">
        <GraphCanvas graph={graph} ref={canvas} onHover={hit => setHover(hit ? ids[hit.index] : undefined)}
          onClick={i => { if (i != null && ids[i]) choose(ids[i]) }} />
        <div className="ap-key ap-code-key">{kinds.map(k => counts[k] > 0 &&
          <span key={k} style={{color:colors[k]}}>● {labels[k]} {counts[k]}</span>)}</div>
        {hover && items.has(hover) && <div className="ax-hover">{nodeTitle(hover)}</div>}
        <div className="atlas-zoom glass">
          <button aria-label={t('atlas.zoomIn')} onClick={() => canvas.current?.zoomBy(1.4)}>+</button>
          <button aria-label={t('atlas.zoomOut')} onClick={() => canvas.current?.zoomBy(1 / 1.4)}>−</button>
          <button aria-label={t('atlas.fit')} onClick={() => canvas.current?.fit()}>⤢</button>
        </div>
      </div>}
      <aside>
        <input type="search" aria-label={zh ? '星图搜索' : 'Search graph'} placeholder={zh ? '项目、资产、仓库、库或原语' : 'Projects, assets, repos, primitives'} value={query} onChange={e => search(e.target.value)} />
        <div className="ap-picks" key={term || root + scope}>
          {term ? <>
            {!results.length && !catalog.length && !reserves.length && <p>{zh ? '没有匹配节点' : 'No matches'}</p>}
            {reserveButtons}{results.map(id => pick(id))}
            {catalog.length > 0 && <h3>{zh ? 'CBOM 档案 · 未接入本图' : 'CBOM profiles outside this graph'}</h3>}
            {catalog.map(([id,name]) => <p key={id}><a href={href(lang,'project',id)}><ProjectName id={id} name={name} /> ↗</a></p>)}
          </> : <>
            <h2>{nodeTitle(root, 'ring')}</h2>
            {root === hub && <p>{zh ? '按储备数量排列，选择节点展开代码依赖。' : 'Ordered by reserve count. Select a node to explore its dependencies.'}</p>}
            {project?.formal && index?.projectById.has(project.formal) && <a href={href(lang,'project',project.formal)}>{zh ? '项目档案' : 'Project profile'} ↗</a>}
            {project && project.parent && <p>{zh ? '产品与上级项目分别登记，仓库归属不自动继承。' : 'Products and parents have separate repository bindings.'}</p>}
            {project && !neighbors.some(id => kind(id) === 'repo') && <p>{zh ? '暂无直接关联的仓库。' : 'No direct repository binding.'}</p>}
            {project && !assets.length && root !== protocol && <p>{zh ? '尚无直接的 Core 储备关联。' : 'No direct Core reserve association.'}</p>}
            {repo && <>
              <a target="_blank" rel="noreferrer" href={'https://github.com/'+repo.name+(repo.commit ? '/tree/'+repo.commit : '')}>GitHub · {repo.commit.slice(0,8)} ↗</a>
              <p>{Object.values(repo.owners).join(' · ')} · {repo.status}</p>
            </>}
            {kind(root) === 'library' && <>
              <a href={href(lang,'library',root)}>{zh ? '密码库档案' : 'Library profile'} ↗</a>
              <p>{root}</p>
            </>}
            {kind(root) === 'primitive' && <a href={href(lang,'primitive',root)}>{zh ? '原语档案' : 'Primitive profile'} ↗</a>}
            {root === hub && <div className="ax-shortcuts">
              {['wstETH','USDC'].map(symbol => <button key={symbol} onClick={() => open(core, core.assets.find(a => a.symbol === symbol)!.address)}>{symbol} ↓</button>)}
              <button onClick={() => choose('pkg:npm/tweetnacl')}>tweetnacl →</button>
            </div>}
            {reverseProjects.size > 0 && <details>
              <summary>{zh ? '通过仓库反查项目' : 'Projects via repositories'} · {reverseProjects.size}</summary>
              {[...reverseProjects].map(id => pick(id))}
            </details>}
            {groups.map(k => {
              const list = neighbors.filter(id => kind(id) === k)
              if (!list.length) return null
              return <section key={k}><h3>{labels[k]} · {list.length}</h3>{list.map(entry)}</section>
            })}
            {kind(root) !== 'project' && !neighbors.some(id => kind(id) === (repo || kind(root) === 'primitive' ? 'library' : 'repo')) &&
              <p>{zh ? '当前范围内没有依赖记录。' : 'No dependency observations in this scope.'}</p>}
            {related.length > 0 && <details><summary>{zh ? '同一储备关联' : 'Same reserve'} · {related.length}</summary>
              {related.map(id => pick(id, affiliations.get(id)!.filter(a => assets.includes(a)).map(a => a.symbol).slice(0,1).join('')))}
            </details>}
            {assets.length > 0 && <><h3>Core · {assets.length}</h3>{reserveButtons}</>}
          </>}
        </div>
      </aside>
    </div>
    <p className="ap-note">{zh ? '图例统计当前视图。作用域按单仓、单库归类，未知表示清单缺少开发标记。库支持某个原语，不代表部署合约实际执行了它。' :
      'Counts reflect this view. Scope is per repository and package. Unknown means a missing dev flag. Algorithm support does not establish execution on chain.'}</p>
  </>
}
