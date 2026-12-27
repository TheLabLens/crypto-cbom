import { ProjectLogo, ProjectName } from '../components/ProjectLogo'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../components/Icons'
import { EvidenceTicks, GradeBadge, RiskMicroBars, RiskTag } from '../components/Metrics'
import { Notice, useAsync, useMedia } from '../components/ui'
import { loadAtlas, type Indexed } from '../data'
import { atlasGraph, neighbourhood, NODE_TYPE, type Atlas, type AtlasGraph } from '../graph/atlas'
import type { Hit } from '../graph/renderer'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { featuredAtlas, orbitLayout, orbits, trace } from '../graph/homeAtlas'
import { useT } from '../i18n'
import { corePrimitives } from '../lib/home'
import { href } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'
import { PrimitiveLinks } from './Home'

function NodeCard({ idx, atlas, meta, name, close }: {
  idx: Indexed; atlas: Atlas; meta: AtlasGraph['meta'][number]; name: string; close: () => void
}) {
  const { t, lang, category, family, num } = useT()
  const zh = lang === 'zh'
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
  return <aside className="home-detail" aria-label={name}>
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
    <a className="btn primary" href={url}>{zh ? '查看完整档案' : 'View full profile'} →</a>
  </aside>
}

function MapView({ atlas, idx, compact }: { atlas: Atlas; idx: Indexed; compact: boolean }) {
  const { t, lang, family } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<GraphHandle>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [hover, setHover] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [layer, setLayer] = useState<number | null>(null)
  const [lens, setLens] = useState(0)
  const [webgl, setWebgl] = useState(true)
  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => setSize({ width, height }))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
  const subset = useMemo(() => featuredAtlas(atlas, idx, compact), [atlas, idx, compact])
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
  const active = hover ?? selected
  const focus = useMemo(() => {
    if (active !== null) return trace(graph, [active])
    if (layer !== null) return { nodes: new Set(graph.nodes.flatMap((n, i) => n.band === layer ? [i] : [])), links: [] }
    if (lens === 1) {
      const shor = graph.meta.flatMap((m, i) => m.extra === 'vulnerable_shor' ? [i] : [])
      return { nodes: new Set(shor), links: [] }
    }
    if (lens === 2) {
      const result = trace(graph, graph.nodes.flatMap((n, i) => n.band === 2 ? [i] : []))
      const libs = new Map(idx.summary.single_points.map(sp => [sp.lib, sp.projects]))
      result.nodes.forEach(i => { if (graph.nodes[i].band === 3) result.nodes.delete(i) })
      result.links = result.links.filter(li => {
        const { s, t } = graph.links[li]
        if (graph.nodes[s].band !== 3) return true
        if (!libs.get(graph.meta[t].id)?.includes(graph.meta[s].id)) return false
        result.nodes.add(s)
        return true
      })
      return result
    }
    return null
  }, [graph, active, layer, lens, idx])
  const highlight = () => {
    const r = canvas.current?.renderer
    if (focus && active === null && (layer !== null || lens === 1)) r?.highlightLayer(focus.nodes)
    else r?.highlight(focus?.nodes ?? null, focus?.links)
  }
  useEffect(highlight, [focus, graph, active, layer, lens])
  const trigger = useRef<HTMLButtonElement | null>(null)
  const closeCard = () => {
    trigger.current?.focus({ preventScroll: true })
    setHover(null)
    setSelected(null)
  }
  const clear = () => { setSelected(null); setHover(null); setLayer(null) }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || useStore.getState().searchOpen) return
      if (selected !== null) closeCard()
      else { clear(); setLens(0) }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [selected])
  const { points, rx, ry } = layout
  return <>
    <div className="home-map-tools">
      <div className="home-legend">
        {NODE_TYPE.map((type, i) => <button key={type} data-band={i} aria-pressed={layer === i}
          onClick={() => { clear(); setLayer(layer === i ? null : i); setLens(0) }}>
          <i />{t(`kind.${type}`)}
        </button>)}
      </div>
      <div className="home-switch">
        {(zh ? ['精选全景', '量子暴露', '单点依赖'] : ['Overview', 'Shor exposure', 'Single points']).map((name, i) =>
          <button key={i} aria-pressed={lens === i} onClick={() => { clear(); setLens(i) }}>{name}</button>)}
      </div>
      <a className="btn primary" href={href(lang, 'atlas')}>
        <Icon name="atlas" />{compact ? (zh ? '全屏' : 'Full') : (zh ? '进入全屏自由探索星图' : 'Explore full atlas')} →
      </a>
    </div>
    <div className="home-stage" ref={stage} onClick={e => { if (e.target === stage.current) clear() }}>
      {rx > 0 && ry > 0 && <>
        {orbits.map(scale => <i className="home-orbit" key={scale} style={{ width: 2 * rx * scale, height: 2 * ry * scale }} />)}
        {staticMap ? <svg className="home-static" width="100%" height="100%" aria-hidden="true">
          {graph.links.map(({ s, t, color, alpha }, i) => <line key={i} x1={points[s].x} y1={points[s].y} x2={points[t].x} y2={points[t].y}
            stroke={color} opacity={focus ? (focus.links.includes(i) ? 0.85 : alpha * 0.25) : alpha} />)}
        </svg> : <GraphCanvas ref={canvas} graph={graph} onProgress={highlight} onUnavailable={() => setWebgl(false)} />}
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
    {!compact && <div className="home-map-hint">{lens === 1
      ? (zh ? '高亮受 Shor 威胁的原语，悬停查看相关项目' : 'Shor-exposed primitives. Hover to trace affected projects.')
      : (zh ? '悬停追踪依赖链路，点击查看节点档案' : 'Hover to trace dependencies. Click for details.')}</div>}
    {selected !== null && <NodeCard key={selected} atlas={atlas} idx={idx} meta={graph.meta[selected]} name={graph.nodes[selected].label} close={closeCard} />}
  </>
}

/** The full evidence atlas (every family, primitive, library and project) as the home hero. */
function StarView({ atlas, idx, compact, unavailable }: { atlas: Atlas; idx: Indexed; compact: boolean; unavailable: () => void }) {
  const { t, lang, family, num } = useT()
  const zh = lang === 'zh'
  const theme = useStore(s => s.theme)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const canvas = useRef<GraphHandle>(null)
  const [hover, setHover] = useState<Hit | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [layer, setLayer] = useState<number | null>(null)
  const [lens, setLens] = useState(0)
  const [inside, setInside] = useState(false)
  const [progress, setProgress] = useState(0)
  const ringLabels = [t('layer.family'), t('layer.primitive'), t('layer.library'), t('layer.project')]
  const graph = useMemo(() => {
    const g = atlasGraph(atlas, palette(theme), ringLabels, family)
    // 22k additive links wash the dark centre out under bloom; thin them so the rings stay readable.
    if (theme === 'dark') g.links.forEach(edge => { edge.alpha *= 0.5 })
    return g
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [atlas, theme, lang])
  const counts = useMemo(() => NODE_TYPE.map((_, band) => graph.nodes.filter(n => n.band === band).length), [graph])
  const focus = useMemo(() => {
    if (selected !== null) return { ...neighbourhood(graph, selected, () => true), layer: false }
    if (layer !== null) return { nodes: new Set(graph.nodes.flatMap((n, i) => n.band === layer ? [i] : [])), links: [], layer: true }
    if (lens === 1) return { nodes: new Set(graph.meta.flatMap((m, i) => m.type === 'primitive' && m.extra === 'vulnerable_shor' ? [i] : [])), links: [], layer: true }
    if (lens === 2) {
      const sole = new Map(idx.summary.single_points.map(sp => [sp.lib, new Set(sp.projects)]))
      const nodes = new Set<number>(), links: number[] = []
      graph.links.forEach(({ s, t: d }, li) => {
        const [project, lib] = graph.nodes[s].band === 3 ? [s, d] : [d, s]
        if (graph.nodes[project].band !== 3 || graph.nodes[lib].band !== 2) return
        if (!sole.get(graph.meta[lib].id)?.has(graph.meta[project].id)) return
        nodes.add(project); nodes.add(lib); links.push(li)
      })
      return { nodes, links, layer: false }
    }
    return null
  }, [graph, selected, layer, lens, idx])
  useEffect(() => {
    const r = canvas.current?.renderer
    if (!r) return
    if (focus?.layer) r.highlightLayer(focus.nodes)
    else r.highlight(focus?.nodes ?? null, focus?.links)
  }, [focus, progress >= 1])
  // The worker's settled layout spreads past the seeded rings; refit once it is done.
  useEffect(() => { if (progress >= 1) canvas.current?.fit() }, [progress >= 1])
  const clear = () => { setSelected(null); setLayer(null) }
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || useStore.getState().searchOpen) return
      if (selected !== null) setSelected(null)
      else { clear(); setLens(0) }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [selected])
  const meta = hover ? graph.meta[hover.index] : null
  const ambient = !reduced && !inside && selected === null
  return <>
    <div className="home-map-tools">
      <div className="home-legend">
        {NODE_TYPE.map((type, i) => <button key={type} data-band={i} aria-pressed={layer === i}
          onClick={() => { setSelected(null); setLayer(layer === i ? null : i); setLens(0) }}>
          <i />{t(`kind.${type}`)}{!compact && <b className="num">{num(counts[i])}</b>}
        </button>)}
      </div>
      <div className="home-switch">
        {(zh ? ['全景星图', '量子暴露', '单点依赖'] : ['Full atlas', 'Shor exposure', 'Single points']).map((name, i) =>
          <button key={i} aria-pressed={lens === i} onClick={() => { clear(); setLens(i) }}>{name}</button>)}
      </div>
      <a className="btn primary" href={href(lang, 'atlas')}>
        <Icon name="atlas" />{compact ? (zh ? '全屏' : 'Full') : (zh ? '进入全屏自由探索星图' : 'Explore full atlas')} →
      </a>
    </div>
    <div className="home-stage home-stars" onPointerEnter={() => setInside(true)} onPointerLeave={() => setInside(false)}>
      <GraphCanvas ref={canvas} graph={graph} ambient={ambient} scrollZoom={false}
        onHover={setHover} onProgress={setProgress} onUnavailable={unavailable}
        onClick={i => { setSelected(i); setLayer(null); if (i === null) setLens(0) }} />
      {progress < 1 && <div className="home-stars-progress" style={{ width: `${Math.round(progress * 100)}%` }} />}
      {hover && meta && hover.index !== selected && <span className="home-tip" role="tooltip" style={{ left: hover.sx, top: hover.sy - 30 }}>
        {meta.type === 'project' ? <ProjectName id={meta.id} name={graph.nodes[hover.index].label} /> : graph.nodes[hover.index].label}
      </span>}
    </div>
    {!compact && <div className="home-map-hint">{lens === 1
      ? (zh ? '高亮受 Shor 威胁的原语 · 点击节点追踪依赖' : 'Shor-exposed primitives · click a node to trace it')
      : lens === 2 ? (zh ? '高亮唯一密码学来源的库及依赖它的项目' : 'Libraries that are a project\'s only crypto source, and those projects')
      : (zh ? `${num(graph.nodes.length)} 个节点 · ${num(graph.links.length)} 条证据连线 · 拖动平移，Ctrl/⌘ + 滚轮缩放，点击查看档案`
        : `${num(graph.nodes.length)} nodes · ${num(graph.links.length)} evidence links · drag to pan, Ctrl/⌘ + wheel to zoom, click for details`)}</div>}
    {selected !== null && <NodeCard key={selected} atlas={atlas} idx={idx} meta={graph.meta[selected]} name={graph.nodes[selected].label} close={() => setSelected(null)} />}
  </>
}
export default function HeroAtlas({ idx, fallback }: { idx: Indexed; fallback: ReactNode }) {
  const { data, error } = useAsync(loadAtlas, [])
  const compact = useMedia('(max-width: 700px)')
  const [webgl, setWebgl] = useState(true)
  const { t } = useT()
  if (error) return <Notice>{t('common.error')} · {error.message}</Notice>
  if (!data) return fallback
  // Without WebGL the curated orbit map still renders as SVG.
  return webgl ? <StarView key={String(compact)} atlas={data} idx={idx} compact={compact} unavailable={() => setWebgl(false)} />
    : <MapView key={String(compact)} atlas={data} idx={idx} compact={compact} />
}
