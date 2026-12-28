import { ProjectLogo, ProjectName } from '../components/ProjectLogo'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Icon } from '../components/Icons'
import { EvidenceTicks, GradeBadge, RiskMicroBars, RiskTag } from '../components/Metrics'
import { Notice, useAsync, useMedia } from '../components/ui'
import { loadAtlas, watchedMathPrimitives, type Indexed } from '../data'
import { atlasGraph, neighbourhood, NODE_TYPE, type Atlas, type AtlasGraph } from '../graph/atlas'
import type { HighlightStyle, Hit } from '../graph/renderer'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { featuredAtlas, orbitLayout, orbits, trace } from '../graph/homeAtlas'
import { useT } from '../i18n'
import { corePrimitives } from '../lib/home'
import { href } from '../router'
import { useStore } from '../store'
import { palette, type Palette } from '../theme'
import { PrimitiveLinks, type HeroLens } from './Home'
import type { AnchorQuery } from './HeroBridge'

function NodeCard({ idx, atlas, meta, name, close }: {
  idx: Indexed; atlas: Atlas; meta: AtlasGraph['meta'][number]; name: string; close: () => void
}) {
  const { t, lang, category, family, num } = useT()
  const zh = lang === 'zh'
  const detailRef = useRef<HTMLElement>(null)
  useEffect(() => {
    detailRef.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const { type, id, extra } = meta
  const p = type === 'project' && idx.projectById.get(id)
  const a = type === 'primitive' && idx.algoById.get(id)
  const score = p ? idx.scores.get(id) : undefined
  const sp = type === 'library' && idx.summary.single_points.find(row => row.lib === id)
  const primitives = () => {
    if (p) return corePrimitives(idx, p).slice(0, 5)
    if (type === 'family') return idx.summary.algorithms.filter(x => x.family === id).sort((x, y) => y.projects - x.projects).slice(0, 5)
    const library = atlas.nodes.findIndex(n => n[0] === 2 && n[1] === id)
    const implemented = new Set<string>()
    for (let i = 0; i < atlas.links.length; i += 3) {
      if (atlas.links[i] === library && atlas.links[i + 2] === 0) implemented.add(atlas.nodes[atlas.links[i + 1]][1])
    }
    return idx.summary.algorithms.filter(x => implemented.has(x.id))
  }
  const url = type === 'family' ? href(lang, 'primitives') : href(lang, type, id)
  return <aside ref={detailRef} className="home-detail" aria-label={name}>
    <header>
      <span>{t(`kind.${type}`)}</span>
      <button type="button" className="tool-btn icon" autoFocus aria-label={t('common.close')} onClick={close}>×</button>
    </header>
    <h2 className="project-heading">{p && <ProjectLogo id={id} name={name} size={24} variant="ring" />}{name}</h2>
    {p && <>
      <div className="home-detail-line">
        {category(p.category)}
        <GradeBadge grade={score?.grade ?? null} risk={score?.status === 'scored' ? score.r : undefined} />
      </div>
      <div className="home-detail-line">
        <RiskMicroBars score={score} />
        <EvidenceTicks mask={p.e.reduce((all, [, m]) => all | m, 0)} scope={score?.scope} />
      </div>
    </>}
    {sp && <div className="home-detail-line">
      <strong>{extra}</strong>
      {zh ? `${num(sp.n)} 个项目单点依赖` : `Sole dependency for ${num(sp.n)} projects`}
    </div>}
    {a ? <>
      <div className="home-detail-line">{family(a.family)} <span>{zh ? `${num(a.projects)} 个项目在用` : `Used by ${num(a.projects)} projects`}</span></div>
      <div className="home-tags">
        {a.quantum !== 'unknown' && <RiskTag kind={a.quantum} />}
        {(a.ai_math_status === 'parameter_sensitive' || a.ai_math_status === 'exploratory_watch') && <RiskTag kind={a.ai_math_status} />}
      </div>
    </> : <div>
      {sp ? (zh ? '实现原语' : 'Implemented primitives') : (zh ? '核心原语' : 'Core primitives')}
      <PrimitiveLinks items={primitives()} />
    </div>}
    <a className="btn primary" href={url}>{zh ? '查看档案' : 'View profile'} →</a>
  </aside>
}

interface HeroProps {
  idx: Indexed
  lens: HeroLens
  onLensChange: (next: HeroLens) => void
  hoverPrim: string | null
  quantumAnchors: string[]
  mathAnchors: string[]
  onSelectionChange?: (hasSelection: boolean) => void
  bridgeAnchors: string[]
  anchorQueryRef: RefObject<AnchorQuery | null>
  onFrame: () => void
}
type ViewProps = HeroProps & { atlas: Atlas; compact: boolean }

function useAnchorQuery(graph: AtlasGraph, { bridgeAnchors, anchorQueryRef, onFrame }: HeroProps,
  stage: RefObject<HTMLDivElement | null>, canvas: RefObject<GraphHandle | null>, points?: { x: number; y: number }[]) {
  useLayoutEffect(() => {
    if (!bridgeAnchors.length) return
    // Resolve IDs only when the graph or the requested anchors change.
    const indices = bridgeAnchors.map(id => graph.meta.findIndex(m => m.type === 'primitive' && m.id === id))
    anchorQueryRef.current = () => {
      const rect = stage.current?.getBoundingClientRect()
      const renderer = canvas.current?.renderer
      if (!rect || !rect.width || !rect.height || (!points && !renderer)) return []
      return indices.flatMap(i => {
        if (i < 0) return []
        const { sx, sy } = points ? { sx: points[i].x, sy: points[i].y } : renderer!.screenOf(i)
        return [{ id: graph.meta[i].id, x: rect.left + sx, y: rect.top + sy,
          inBounds: sx >= 0 && sx <= rect.width && sy >= 0 && sy <= rect.height }]
      })
    }
    // The static map has no render loop to signal a new layout.
    onFrame()
    return () => { anchorQueryRef.current = null }
  }, [graph, bridgeAnchors, anchorQueryRef, onFrame, stage, canvas, points])
}

interface Focus {
  nodes: Set<number>
  links: number[]
  layer?: boolean
  style?: HighlightStyle
}
interface RiskFocus extends Focus {
  shouldMoveCamera: boolean
  cameraTargets: number[]
}

function buildRiskFocus(graph: AtlasGraph, idx: Indexed, lens: HeroLens, hoverPrim: string | null,
  anchors: string[], pal: Palette): RiskFocus | null {
  const { meta, links } = graph
  const primitive = (id: string) => meta.findIndex(m => m.type === 'primitive' && m.id === id)
  const other = (li: number, i: number) => links[li].s === i ? links[li].t : links[li].s
  const math = lens === 'ai-math'
  const color = math ? pal.ev.search : pal.q.vulnerable_shor
  if (hoverPrim !== null) {
    const pi = primitive(hoverPrim)
    if (pi < 0) return null
    const nearby = neighbourhood(graph, pi, () => true)
    nearby.links.sort((a, b) => meta[other(b, pi)].weight - meta[other(a, pi)].weight)
    return {
      nodes: nearby.nodes, links: nearby.links.slice(0, 35), shouldMoveCamera: false, cameraTargets: [],
      style: { linewidth: 2.4, opacity: 0.92, color, dim: 0.08, contextLinks: new Set(nearby.links.slice(35)) },
    }
  }
  if (lens === 'all') return null
  if (lens === 'single-points') {
    const sole = new Map(idx.summary.single_points.map(sp => [sp.lib, { n: sp.n, projects: new Set(sp.projects) }]))
    const nodes = new Set<number>(), matches: { li: number; n: number }[] = []
    links.forEach(({ s, t }, li) => {
      const [project, lib] = meta[s].type === 'project' ? [s, t] : [t, s]
      if (meta[project].type !== 'project' || meta[lib].type !== 'library') return
      const sp = sole.get(meta[lib].id)
      if (!sp?.projects.has(meta[project].id)) return
      nodes.add(project); nodes.add(lib)
      matches.push({ li, n: sp.n })
    })
    const ranked = matches.sort((a, b) => b.n - a.n).map(m => m.li)
    return {
      nodes, links: ranked.slice(0, 60), shouldMoveCamera: false, cameraTargets: [],
      style: { linewidth: 2, opacity: 0.85, dim: 0.10, contextLinks: new Set(ranked.slice(60)) },
    }
  }

  const watched = math ? new Set(watchedMathPrimitives(idx.summary).map(a => a.id)) : null
  const primNodes = meta.flatMap((m, i) => m.type === 'primitive' &&
    (watched ? watched.has(m.id) : m.extra === 'vulnerable_shor') ? [i] : [])
  const anchorIndices = anchors.map(primitive).filter(i => i >= 0)
  const top = [...primNodes].sort((a, b) => meta[b].weight - meta[a].weight).slice(0, 6)
  const seedPrims = new Set([...anchorIndices, ...top])
  const nodes = new Set(primNodes)
  const contextLinks = new Set(primNodes.flatMap(i => graph.linkIndex[i]))
  const candidates: { li: number; weight: number }[] = []
  for (const i of seedPrims) {
    for (const li of graph.linkIndex[i]) {
      const neighbour = meta[other(li, i)]
      if (neighbour.type !== 'family') candidates.push({ li, weight: neighbour.weight })
    }
  }
  const fatLinks = candidates.sort((a, b) => b.weight - a.weight).slice(0, math ? 45 : 50).map(c => c.li)
  for (const li of fatLinks) {
    nodes.add(links[li].s); nodes.add(links[li].t)
    contextLinks.delete(li)
  }
  return {
    nodes, links: fatLinks, shouldMoveCamera: true, cameraTargets: primNodes,
    style: { linewidth: 2.4, opacity: 0.92, color, dim: 0.08, contextLinks },
  }
}

function useAtlasFocus(graph: AtlasGraph, props: ViewProps, mapHover?: number | null) {
  const { idx, lens, hoverPrim, quantumAnchors, mathAnchors, onLensChange, onSelectionChange } = props
  const theme = useStore(s => s.theme)
  const [selected, setSelected] = useState<number | null>(null)
  const [layer, setLayer] = useState<number | null>(null)
  const hasSelection = selected !== null
  useLayoutEffect(() => { onSelectionChange?.(hasSelection) }, [hasSelection, onSelectionChange])
  // A change from a risk card also dismisses a local selection or legend filter.
  useEffect(() => {
    setSelected(null)
    if (lens !== 'all') setLayer(null)
  }, [lens])
  const chooseLens = (next: HeroLens) => {
    setSelected(null); setLayer(null); onLensChange(next)
  }
  const toggleLayer = (i: number) => {
    setSelected(null); setLayer(layer === i ? null : i); onLensChange('all')
  }
  const anchors = lens === 'ai-math' ? mathAnchors : quantumAnchors
  // Keep the camera target independent of transient previews and node selection.
  const risk = useMemo(() => buildRiskFocus(graph, idx, lens, null, anchors, palette(theme)),
    [graph, idx, lens, anchors, theme])
  const active = mapHover ?? selected
  const focus = useMemo<Focus | null>(() => {
    if (active !== null) return mapHover === undefined ? neighbourhood(graph, active, () => true) : trace(graph, [active])
    if (hoverPrim) return buildRiskFocus(graph, idx, lens, hoverPrim, anchors, palette(theme)) ?? risk
    if (layer !== null) return { nodes: new Set(graph.nodes.flatMap((n, i) => n.band === layer ? [i] : [])), links: [], layer: true }
    return risk
  }, [active, mapHover, graph, hoverPrim, idx, lens, anchors, theme, layer, risk])
  return { selected, setSelected, layer, chooseLens, toggleLayer, risk, focus }
}

const lenses: HeroLens[] = ['all', 'quantum', 'ai-math', 'single-points']
const atlasLenses = { quantum: 'quantum_shor', 'ai-math': 'ai_math_watch', 'single-points': 'single_point_libs' }
function MapTools({ lens, compact, chooseLens }: Pick<ViewProps, 'lens' | 'compact'> & { chooseLens: (next: HeroLens) => void }) {
  const { lang } = useT()
  const zh = lang === 'zh'
  const names = zh ? ['完整星图', '量子风险', 'AI 数学', '单点依赖'] : ['Full atlas', 'Quantum', 'AI math', 'Single points']
  return <>
    <div className="home-switch">
      {lenses.map((key, i) => <button key={key} type="button" aria-pressed={lens === key}
        onClick={() => chooseLens(key)}>{names[i]}</button>)}
    </div>
    <a className="btn primary" href={lens === 'all' ? href(lang, 'atlas') : href(lang, 'atlas', '', { lens: atlasLenses[lens] })}>
      <Icon name="atlas" />{compact ? (zh ? '全屏' : 'Full') : (zh ? '全屏星图' : 'Fullscreen atlas')}
    </a>
  </>
}

function MapHint({ lens, hoverPrim, count, children }: Pick<HeroProps, 'lens' | 'hoverPrim'> & { count: number; children: ReactNode }) {
  const { lang, num } = useT()
  const zh = lang === 'zh'
  const label = lens === 'ai-math' ? (zh ? 'AI 数学关注' : 'AI math watch') : (zh ? '量子风险' : 'Quantum risk')
  const text = hoverPrim
    ? (zh ? `预览 ${hoverPrim} 的关联节点` : `Previewing neighbours of ${hoverPrim}`)
    : lens === 'single-points' ? (zh ? '单点依赖库及相关项目' : 'Single-point libraries and dependent projects')
    : lens !== 'all' ? (zh ? `${label} · 图中命中 ${num(count)} 个原语` : `${label} · ${num(count)} primitives on the map`) : null
  return <div className="home-map-hint" role="status">
    {text ? <>{text} · {zh ? '按 Esc 返回' : 'Esc to return'}</> : children}
  </div>
}

// Keep all card links traceable even if an anchor was omitted from the curated map.
function mapSubset(atlas: Atlas, idx: Indexed, compact: boolean, anchors: string[]) {
  const subset = featuredAtlas(atlas, idx, compact)
  const remap = new Map(subset.nodes.map((node, i) => [node, i]))
  const initial = subset.nodes.length
  for (const node of atlas.nodes) {
    if (node[0] === 1 && anchors.includes(node[1]) && !remap.has(node)) {
      remap.set(node, subset.nodes.length)
      subset.nodes.push(node)
    }
  }
  if (initial === subset.nodes.length) return subset
  for (let i = 0; i < atlas.links.length; i += 3) {
    const s = remap.get(atlas.nodes[atlas.links[i]]), t = remap.get(atlas.nodes[atlas.links[i + 1]])
    const kind = atlas.links[i + 2]
    if (s !== undefined && t !== undefined && (s >= initial || t >= initial) && kind !== 2) subset.links.push(s, t, kind)
  }
  return subset
}

function MapView(props: ViewProps) {
  const { atlas, idx, compact, lens, hoverPrim, quantumAnchors, mathAnchors } = props
  const { t, lang, family } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<GraphHandle>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [hover, setHover] = useState<number | null>(null)
  const [webgl, setWebgl] = useState(true)
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
  const subset = useMemo(() => mapSubset(atlas, idx, compact, [...quantumAnchors, ...mathAnchors]),
    [atlas, idx, compact, quantumAnchors, mathAnchors])
  const base = useMemo(() => {
    const pal = palette(theme)
    const g = atlasGraph(subset, pal, [], family)
    const colors = [pal.ev.claim, pal.ev.search, pal.ev.dep, pal.accent]
    g.rings = []
    g.nodes.forEach((node, i) => {
      node.size = (compact ? [6, 4, 4, 3.5] : [12, 7, 5, 5])[node.band]
      node.rim = node.fill = colors[node.band]
      if (node.band === 1) node.label = g.meta[i].id.replace('bls12-381-signature', 'BLS12-381 Sig').replace('-pairing', '').toUpperCase()
    })
    g.links.forEach((edge, i) => {
      edge.color = colors[g.nodes[edge.t].band]
      edge.alpha = g.linkKind[i] === 7 ? 0.35 : g.linkKind[i] === 0 ? 0.26 : 0.20
    })
    return g
  }, [subset, theme, lang, compact])
  const layout = useMemo(() => orbitLayout(base, size.width, size.height), [base, size])
  const staticMap = reduced || !webgl
  const graph = useMemo(() => {
    // Keep all edges available for tracing. Draw only nearby project links at rest.
    const distance = ({ s, t }: AtlasGraph['links'][number]) => {
      const a = layout.points[s], b = layout.points[t]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const visible = new Set(base.linkIndex.flatMap((list, i) => base.nodes[i].band === 3
      ? [...list].sort((a, b) => distance(base.links[a]) - distance(base.links[b])).slice(0, 2) : []))
    const links = base.links.map((edge, i) => {
      const show = base.nodes[edge.s].band !== 3 || visible.has(i)
      // The dark WebGL output pass converts linear values to sRGB.
      const alpha = !show ? 0 : theme === 'dark' && !staticMap ? edge.alpha ** 2 : edge.alpha
      return { ...edge, alpha }
    })
    return { ...base, links, positions: layout.positions }
  }, [base, layout, theme, staticMap])
  const { selected, setSelected, layer, chooseLens, toggleLayer, risk, focus } = useAtlasFocus(graph, props, hover)
  const highlight = () => {
    const r = canvas.current?.renderer
    if (focus?.layer) r?.highlightLayer(focus.nodes)
    else r?.highlight(focus?.nodes ?? null, focus?.links, focus?.style)
  }
  useEffect(highlight, [focus, graph])
  const bright = useMemo(() => new Set(focus?.links), [focus])
  const trigger = useRef<HTMLButtonElement | null>(null)
  const closeCard = () => {
    trigger.current?.focus({ preventScroll: true })
    setHover(null)
    setSelected(null)
  }
  const clear = () => { setHover(null); chooseLens('all') }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || useStore.getState().searchOpen) return
      if (selected !== null) closeCard()
      else clear()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [selected, props.onLensChange])
  const { points, rx, ry } = layout
  useAnchorQuery(graph, props, stage, canvas, points)
  return <>
    <div className="home-map">
      <div className="home-map-tools">
        <MapTools lens={lens} compact={compact} chooseLens={next => { setHover(null); chooseLens(next) }} />
      </div>
      <div className="home-stage" ref={stage} onClick={e => { if (e.target === stage.current) clear() }}>
        {rx > 0 && ry > 0 && <>
          {orbits.map(scale => <i className="home-orbit" key={scale} style={{ width: 2 * rx * scale, height: 2 * ry * scale }} />)}
          {staticMap ? <svg className="home-static" width="100%" height="100%" aria-hidden="true">
            {graph.links.map(({ s, t, color, alpha }, i) => {
              const style = focus?.style
              const opacity = bright.has(i) ? style?.opacity ?? 0.85
                : style?.contextLinks?.has(i) ? Math.min(0.28, alpha * 1.8 + 0.06)
                : style ? alpha * 0.12 : focus ? alpha * 0.25 : alpha
              return <line key={i} x1={points[s].x} y1={points[s].y} x2={points[t].x} y2={points[t].y}
                stroke={bright.has(i) ? style?.color ?? color : color} strokeWidth={bright.has(i) ? style?.linewidth : undefined}
                opacity={opacity} />
            })}
          </svg> : <GraphCanvas ref={canvas} graph={graph} onFrame={props.onFrame} onProgress={highlight} onUnavailable={() => setWebgl(false)} />}
          {points.map(({ x, y, label, show, above, band, size }, i) =>
            <button key={i} type="button" className="home-node" data-band={band} data-dim={!!focus && !focus.nodes.has(i)}
              aria-label={`${t('kind.' + graph.meta[i].type)} · ${graph.nodes[i].label}`} aria-pressed={selected === i}
              style={{ left: x, top: y, '--radius': `${size}px` } as React.CSSProperties}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setHover(i) }} onBlur={() => setHover(null)}
              onClick={e => {
                trigger.current = e.currentTarget
                setSelected(i === selected ? null : i)
                setHover(null)
              }}>
              {staticMap && <i />}{show && <span data-above={above}>{label}</span>}
            </button>)}
          {hover !== null && hover !== selected && <span className="home-tip" role="tooltip" style={{
            left: Math.max(94, Math.min(size.width - 94, points[hover].x)), top: points[hover].y < 55 ? points[hover].y + 24 : points[hover].y - 49,
          }}>{graph.meta[hover].type === 'project'
            ? <ProjectName id={graph.meta[hover].id} name={graph.nodes[hover].label} />
            : graph.nodes[hover].label}</span>}
        </>}
      </div>
      <div className="home-legend">
        {NODE_TYPE.map((type, i) => <button key={type} data-band={i} aria-pressed={layer === i}
          onClick={() => { setHover(null); toggleLayer(i) }}>
          <i />{t(`kind.${type}`)}
        </button>)}
      </div>
      <MapHint lens={lens} hoverPrim={selected === null ? hoverPrim : null} count={risk?.cameraTargets.length ?? 0}>
        {compact ? (zh ? '点选节点查看详情' : 'Tap a node for details.') : (zh ? '悬停查看依赖链' : 'Hover to trace dependencies.')}
      </MapHint>
    </div>
    {selected !== null && <NodeCard key={selected} atlas={atlas} idx={idx} meta={graph.meta[selected]} name={graph.nodes[selected].label} close={closeCard} />}
  </>
}

/** The full evidence atlas (every family, primitive, library and project) as the home hero. */
function StarView(props: ViewProps & { unavailable: () => void }) {
  const { atlas, idx, compact, unavailable, lens, hoverPrim } = props
  const { t, lang, family, num } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const toolbar = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<GraphHandle>(null)
  const [hover, setHover] = useState<Hit | null>(null)
  const [layout, setLayout] = useState<{ graph: AtlasGraph; progress: number }>()
  const ringLabels = [t('layer.family'), t('layer.primitive'), t('layer.library'), t('layer.project')]
  const graph = useMemo(() => {
    const g = atlasGraph(atlas, palette(theme), ringLabels, family)
    // Dense overview edges remain traceable at full strength when a node is selected.
    g.links.forEach(edge => { edge.alpha *= theme === 'dark' ? 0.28 : 0.24 })
    return g
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [atlas, theme, lang])
  const counts = useMemo(() => NODE_TYPE.map((_, band) => graph.nodes.filter(n => n.band === band).length), [graph])
  const { selected, setSelected, layer, chooseLens, toggleLayer, risk, focus } = useAtlasFocus(graph, props)
  useAnchorQuery(graph, props, stage, canvas)
  const progress = layout?.graph === graph ? layout.progress : 0
  const ready = progress >= 1
  useEffect(() => {
    const r = canvas.current?.renderer
    if (!r) return
    if (focus?.layer) r.highlightLayer(focus.nodes)
    else r.highlight(focus?.nodes ?? null, focus?.links, focus?.style)
  }, [focus, ready])
  // Refit the settled worker layout, or fly directly to the requested lens.
  useEffect(() => {
    if (!ready) return
    if (risk?.shouldMoveCamera) canvas.current?.focusNodes(risk.cameraTargets, { maxZoomFactor: 1.38 })
    else canvas.current?.fit()
  }, [ready, risk])
  const closeCard = () => {
    setSelected(null)
    toolbar.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    toolbar.current?.scrollIntoView({ block: 'nearest' })
  }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || useStore.getState().searchOpen) return
      if (selected !== null) closeCard()
      else chooseLens('all')
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [selected, props.onLensChange])
  const meta = hover ? graph.meta[hover.index] : null
  return <>
    <div className="home-map">
      <div className="home-map-tools" ref={toolbar}>
        <MapTools lens={lens} compact={compact} chooseLens={chooseLens} />
      </div>
      <div className="home-stage home-stars" ref={stage}>
        <GraphCanvas ref={canvas} graph={graph} quality="hero" scrollZoom={false}
          onFrame={props.onFrame}
          onHover={setHover} onProgress={progress => setLayout({ graph, progress })} onUnavailable={unavailable}
          onClick={i => { if (i === null) chooseLens('all'); else setSelected(i) }} />
        {progress < 1 && <div className="home-stars-progress" style={{ width: `${Math.round(progress * 100)}%` }} />}
        {hover && meta && hover.index !== selected && <span className="home-tip" role="tooltip" style={{ left: `clamp(98px, ${hover.sx}px, 100% - 98px)`, top: hover.sy < 46 ? hover.sy + 16 : hover.sy - 42 }}>
          {meta.type === 'project' ? <ProjectName id={meta.id} name={graph.nodes[hover.index].label} /> : graph.nodes[hover.index].label}
        </span>}
      </div>
      <div className="home-legend" role="group" aria-label={zh ? '图中节点' : 'Nodes in atlas'}>
        {!compact && <span>{zh ? '图中节点' : 'Nodes'}</span>}
        {NODE_TYPE.map((type, i) => <button key={type} data-band={i} aria-pressed={layer === i}
          onClick={() => toggleLayer(i)}>
          <i />{t(`kind.${type}`)}{!compact && <b className="num">{num(counts[i])}</b>}
        </button>)}
      </div>
      <MapHint lens={lens} hoverPrim={selected === null ? hoverPrim : null} count={risk?.cameraTargets.length ?? 0}>
        {compact ? (zh ? '点选节点查看详情' : 'Tap a node for details.')
          : (zh ? `${num(graph.links.length)} 条证据连线 · Ctrl/⌘ + 滚轮缩放` : `${num(graph.links.length)} evidence links · Ctrl/⌘ + wheel to zoom`)}
      </MapHint>
    </div>
    {selected !== null && <NodeCard key={selected} atlas={atlas} idx={idx} meta={graph.meta[selected]} name={graph.nodes[selected].label} close={closeCard} />}
  </>
}
export default function HeroAtlas({ fallback, ...props }: HeroProps & { fallback: ReactNode }) {
  const { data, error } = useAsync(loadAtlas, [])
  const compact = useMedia('(max-width: 700px)')
  const [webgl, setWebgl] = useState(true)
  const { t } = useT()
  if (error) return <Notice>{t('common.error')} · {error.message}</Notice>
  if (!data) return fallback
  // Without WebGL the curated orbit map still renders as SVG.
  return webgl ? <StarView key={String(compact)} atlas={data} {...props} compact={compact} unavailable={() => setWebgl(false)} />
    : <MapView key={String(compact)} atlas={data} {...props} compact={compact} />
}
