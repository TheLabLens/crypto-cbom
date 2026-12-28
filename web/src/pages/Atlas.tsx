import { ProjectName } from '../components/ProjectLogo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Chips, Select, Switch, Tip } from '../components/kit'
import { Loading, QuantumChip, useAsync } from '../components/ui'
import { loadAtlas, loadIndexed, type EvidenceKey, type Indexed } from '../data'
import { GraphCanvas, type GraphHandle } from '../graph/GraphCanvas'
import { atlasGraph, LINK_EV, NODE_TYPE, neighbourhood, type AtlasType, type Atlas, type AtlasGraph } from '../graph/atlas'
import type { Hit } from '../graph/renderer'
import { useT } from '../i18n'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'

const KINDS: EvidenceKey[] = ['source', 'onchain', 'search', 'dep', 'path', 'claim']

// These lenses list primitives only. Rank visible evidence by the weight of the other endpoint.
function riskLinks(graph: AtlasGraph, primitives: Set<number>, visible: (li: number) => boolean) {
  const expandedNodes = new Set(primitives)
  const contextLinks = new Set<number>()
  const candidates: { li: number; weight: number }[] = []
  for (const i of primitives) {
    if (graph.meta[i].type !== 'primitive') continue
    for (const li of graph.linkIndex[i]) {
      if (!visible(li)) continue
      contextLinks.add(li)
      const { s, t } = graph.links[li]
      const other = graph.meta[s === i ? t : s]
      if (other.type === 'library' || other.type === 'project') candidates.push({ li, weight: other.weight })
    }
  }
  const fatLinks = candidates.sort((a, b) => b.weight - a.weight || a.li - b.li).slice(0, 60).map(c => c.li)
  for (const li of fatLinks) {
    const { s, t } = graph.links[li]
    expandedNodes.add(s); expandedNodes.add(t)
    contextLinks.delete(li)
  }
  return { expandedNodes, fatLinks, contextLinks }
}

export default function AtlasPage() {
  const atlas = useAsync(loadAtlas, [])
  const idx = useAsync(loadIndexed, [])
  if (!atlas.data || !idx.data) return <Loading error={atlas.error ?? idx.error} />
  return <AtlasView atlas={atlas.data} idx={idx.data} />
}

function AtlasView({ atlas, idx }: { atlas: Atlas; idx: Indexed }) {
  const { t, lang, category, family, num } = useT()
  const theme = useStore((s) => s.theme)
  const nonprod = useStore((s) => s.includeNonprod)
  const setNonprod = useStore((s) => s.setIncludeNonprod)
  const route = useRoute()
  const canvas = useRef<GraphHandle>(null)
  const [kinds, setKinds] = useState<EvidenceKey[]>(KINDS)
  const [cat, setCat] = useState('all')
  const requestedLens = route.query.get('lens')
  const [legend, setLegend] = useState<AtlasType | 'vulnerable_shor' | null>(null)
  // Only the initial layout depends on width. Keep the user's choice on resize.
  const [panel, setPanel] = useState(() => (document.getElementById('main')?.clientWidth ?? window.innerWidth) > 860)
  const [lens, setLens] = useState('none')
  useEffect(() => {
    setLens(idx.summary.lenses.find((l) => l.id === requestedLens)?.id ?? 'none')
    setSelected(null)
    setLegend(null)
  }, [requestedLens, idx])
  const [selected, setSelected] = useState<number | null>(null)
  const [hover, setHover] = useState<Hit | null>(null)
  const [layout, setLayout] = useState<{ graph: AtlasGraph; progress: number }>()
  const focusedLens = useRef<string | null>(null)

  const ringLabels = [t('layer.family'), t('layer.primitive'), t('layer.library'), t('layer.project')]
  const graph: AtlasGraph = useMemo(() => atlasGraph(atlas, palette(theme), ringLabels, family),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [atlas, theme, lang])
  const progress = layout?.graph === graph ? layout.progress : 0
  const ready = progress >= 1
  const byKey = useMemo(() => new Map(atlas.nodes.map(([type, id], i) => [`${NODE_TYPE[type]}:${id}`, i])), [atlas])

  const visible = useCallback((li: number) => {
    const kind = graph.linkKind[li]
    if (kind === 0 || kind === 7) return true
    const ev = LINK_EV[kind]
    if (ev === 'depNonprod') return nonprod && kinds.includes('dep')
    return kinds.includes(ev)
  }, [graph, kinds, nonprod])

  useEffect(() => { canvas.current?.renderer?.setLinkVisibility((_, i) => visible(i)) }, [visible, graph, progress === 0])

  const legendNodes = useMemo(() => {
    if (!legend) return null
    const nodes = new Set<number>()
    graph.meta.forEach((m, i) => {
      if (m.type === legend || (legend === 'vulnerable_shor' && m.type === 'primitive' && m.extra === legend)) nodes.add(i)
    })
    return nodes
  }, [legend, graph])

  useEffect(() => {
    if (!legend) return
    const clear = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !useStore.getState().searchOpen) setLegend(null)
    }
    window.addEventListener('keydown', clear)
    return () => window.removeEventListener('keydown', clear)
  }, [legend])

  useEffect(() => {
    const r = canvas.current?.renderer
    if (!r) return
    const riskLens = lens === 'quantum_shor' || lens === 'ai_math_watch'
    if (!riskLens || !ready) focusedLens.current = null
    if (legendNodes) {
      r.highlightLayer(legendNodes)
      return
    }
    if (selected !== null) {
      const n = neighbourhood(graph, selected, visible)
      r.highlight(n.nodes, n.links)
      return
    }
    let set: Set<number> | null = null
    if (lens !== 'none') {
      const l = idx.summary.lenses.find((x) => x.id === lens)
      set = new Set()
      const typeOf = { project: 'project', crypto_lib: 'library', algorithm: 'primitive' } as const
      for (const [k, hits] of Object.entries(l?.nodes ?? {})) for (const [id] of hits ?? []) {
        const i = byKey.get(`${typeOf[k as keyof typeof typeOf]}:${id}`)
        if (i !== undefined) set.add(i)
      }
    } else if (cat !== 'all') {
      set = new Set()
      graph.meta.forEach((m, i) => { if (m.type === 'project' && m.group === cat) set!.add(i) })
    }
    if (!set) { r.highlight(null); return }
    if (riskLens) {
      const { expandedNodes, fatLinks, contextLinks } = riskLinks(graph, set, visible)
      const pal = palette(theme)
      const color = lens === 'quantum_shor' ? pal.q.vulnerable_shor : pal.ev.search
      r.highlight(expandedNodes, fatLinks, { linewidth: 2.2, opacity: 0.9, color, dim: 0.10, contextLinks })
      // Preserve manual pan and zoom when evidence filters change or a legend is dismissed.
      if (ready && focusedLens.current !== lens) {
        canvas.current?.focusNodes([...set], { maxZoomFactor: 1.3 })
        focusedLens.current = lens
      }
      return
    }
    const links: number[] = []
    for (const i of set) for (const li of graph.linkIndex[i]) {
      const l = graph.links[li]
      if (visible(li) && set.has(l.s) && set.has(l.t)) links.push(li)
    }
    if (lens === 'none') { // category: also light the primitives its projects reach
      for (const i of [...set]) for (const li of graph.linkIndex[i]) if (visible(li) && graph.linkKind[li] >= 3) { set.add(graph.links[li].s === i ? graph.links[li].t : graph.links[li].s); links.push(li) }
    }
    r.highlight(set, links)
  }, [legendNodes, selected, lens, cat, graph, visible, idx, byKey, ready, theme])

  // Deep link: #/zh/atlas?focus=project:ethereum
  const focusParam = route.query.get('focus')
  useEffect(() => {
    if (!focusParam) return
    const i = byKey.get(focusParam)
    if (i !== undefined) { setLegend(null); setSelected(i) }
  }, [focusParam, byKey])
  useEffect(() => {
    if (ready && selected !== null && selected === byKey.get(focusParam ?? '')) canvas.current?.flyTo(selected, 0.65)
  }, [focusParam, ready, selected, byKey])

  const onClick = (i: number | null) => {
    setLegend(null)
    setSelected(i)
    if (i !== null) canvas.current?.flyTo(i, 0.7)
  }
  const meta = selected !== null ? graph.meta[selected] : null
  const hoverMeta = hover ? graph.meta[hover.index] : null
  const pageOf = (m: AtlasGraph['meta'][number]) =>
    m.type === 'project' ? href(lang, 'project', m.id) : m.type === 'primitive' ? href(lang, 'primitive', m.id)
      : m.type === 'library' ? href(lang, 'library', m.id) : href(lang, 'primitives')
  const typeLabel = (type: string) => t(`kind.${type}`)
  const nameOf = (i: number) => (graph.meta[i].type === 'family' ? family(graph.meta[i].id) : graph.nodes[i].label)
  const nodeTitle = (i: number, variant: 'plain' | 'ring' = 'plain') => graph.meta[i].type === 'project'
    ? <ProjectName id={graph.meta[i].id} name={nameOf(i)} variant={variant} /> : nameOf(i)
  const subOf = (m: AtlasGraph['meta'][number]) =>
    m.type === 'project' ? category(m.group) : m.type === 'library' ? `${m.extra} · ${family(m.group)}` : m.type === 'primitive' ? family(m.group) : `${num(m.weight)}`

  const neighbours = useMemo(() => {
    if (selected === null) return null
    const n = neighbourhood(graph, selected, visible)
    const groups = new Map<string, number[]>()
    for (const i of n.nodes) if (i !== selected) {
      const k = graph.meta[i].type
      ;(groups.get(k) ?? groups.set(k, []).get(k)!).push(i)
    }
    for (const list of groups.values()) list.sort((a, b) => graph.meta[b].weight - graph.meta[a].weight)
    return { total: n.nodes.size - 1, groups: ['family', 'primitive', 'library', 'project'].filter((k) => groups.has(k)).map((k) => [k, groups.get(k)!] as const) }
  }, [selected, graph, visible])

  const counts = idx.summary.counts
  return (
    <div className="atlas">
      <GraphCanvas ref={canvas} graph={graph} onHover={setHover} onClick={onClick} onProgress={progress => setLayout({ graph, progress })} />
      <motion.div className="atlas-progress" initial={false} animate={{ scaleX: progress, opacity: progress >= 1 ? 0 : 1 }} transition={{ duration: 0.3 }} />

      <div className="atlas-top">
        <div className="atlas-counts mono">
          {num(counts.projects)} {t('stat.projects')} · {num(graph.meta.filter((m) => m.type === 'library').length)} {t('stat.libraries')} · {num(graph.meta.filter((m) => m.type === 'primitive').length)} {t('stat.primitives')} · {num(graph.links.length)} {t('stat.links')}
        </div>
      </div>

      <button type="button" className="glass atlas-filters-btn" aria-expanded={panel} aria-controls="atlas-controls" data-testid="atlas-filters"
        onClick={() => setPanel(!panel)}>
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" strokeWidth="1.6" /></svg>
        {t('atlas.filters')}
      </button>
      <div className="atlas-controls glass" id="atlas-controls" hidden={!panel}>
        <div className="ctl-label">{t('atlas.filters')}</div>
        <Chips label={t('atlas.filters')} value={kinds} onChange={setKinds}
          options={KINDS.filter((k) => graph.linkKind.some((kind) => LINK_EV[kind] === k && kind !== 0 && kind !== 7)).map((k) => ({ value: k, label: t(`ev.${k}`), color: `var(--ev-${k})`, title: t(`ev.${k}.d`) }))} />
        <div className="ctl-row">
          <Select label={t('atlas.category')} value={cat} onChange={(v) => { setCat(v); setLegend(null); setSelected(null) }}
            options={[{ value: 'all', label: t('atlas.all') }, ...idx.categories.map((c) => ({ value: c, label: category(c) }))]} />
          <Select label={t('atlas.lens')} value={lens} onChange={(v) => { setLens(v); setLegend(null); setSelected(null) }}
            options={[{ value: 'none', label: t('atlas.noLens') }, ...idx.summary.lenses.map((l) => ({ value: l.id, label: l.title[lang] }))]} />
        </div>
        <Switch checked={nonprod} onChange={setNonprod} label={t('filter.nonprod')} />
      </div>

      <div className="atlas-legend glass">
        {([...NODE_TYPE, 'vulnerable_shor'] as const).map((key, i) => (
          <button key={key} type="button" className="ring-key" aria-pressed={legend === key}
            title={lang === 'zh' ? '点击高亮，再次点击取消' : 'Click to highlight. Click again to clear.'}
            onClick={() => { setSelected(null); setLegend(legend === key ? null : key) }}>
            <span className={key === 'vulnerable_shor' ? 'qdot' : `shape s${i}`} />
            {t(key === 'vulnerable_shor' ? 'q.vulnerable_shor' : `layer.${key}`)}
          </button>
        ))}
        {legendNodes && <span className="legend-result">
          <output>{num(legendNodes.size)}</output> ·
          <button type="button" aria-label={lang === 'zh' ? '清除图例高亮' : 'Clear legend highlight'}
            onClick={() => setLegend(null)}>×</button>
        </span>}
      </div>

      <div className="atlas-zoom glass">
        <Tip content={t('atlas.zoomIn')}><button onClick={() => canvas.current?.zoomBy(1.5)} aria-label={t('atlas.zoomIn')}>+</button></Tip>
        <Tip content={t('atlas.zoomOut')}><button onClick={() => canvas.current?.zoomBy(1 / 1.5)} aria-label={t('atlas.zoomOut')}>−</button></Tip>
        <Tip content={t('atlas.fit')}><button onClick={() => { setLegend(null); setSelected(null); canvas.current?.fit() }} aria-label={t('atlas.fit')}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
        </button></Tip>
      </div>
      <div className="atlas-hint faint">{t('atlas.hint')}</div>

      <AnimatePresence>
        {hover && hoverMeta && hover.index !== selected && (
          <motion.div className="atlas-tip glass" key="tip" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }} style={{ left: hover.sx + 14, top: hover.sy + 14 }}>
            <span className="tag">{typeLabel(hoverMeta.type)}</span>
            <strong>{nodeTitle(hover.index)}</strong>
            <span className="faint small">{subOf(hoverMeta)} · {t('atlas.weight')} {num(hoverMeta.weight)}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {meta && selected !== null && neighbours && (
          <motion.aside className="atlas-drawer glass" key={selected} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }} aria-label={nameOf(selected)}>
            <div className="drawer-top">
              <span className="tag">{typeLabel(meta.type)}</span>
              <button className="tool-btn icon" onClick={() => setSelected(null)} aria-label={t('common.close')}>×</button>
            </div>
            <h2>{nodeTitle(selected, 'ring')}</h2>
            <p className="faint small">{subOf(meta)}</p>
            {meta.type === 'primitive' && meta.extra && <QuantumChip q={meta.extra} />}
            <div className="drawer-actions">
              <a className="btn primary" href={pageOf(meta)}>{t('atlas.open')} <span className="arrow">→</span></a>
              <button className="btn" onClick={() => canvas.current?.flyTo(selected, 1.3)}>{t('atlas.focus')}</button>
            </div>
            <p className="small muted">{t('atlas.neighbours', { n: num(neighbours.total) })}</p>
            <div className="drawer-groups">
              {neighbours.groups.map(([k, list]) => (
                <section key={k}>
                  <h3 className="tag">{t(`layer.${k}`)} · {num(list.length)}</h3>
                  <ul>
                    {list.slice(0, 40).map((i) => (
                      <li key={i}>
                        <button className="link-btn" onClick={() => onClick(i)}>
                          <span className="dotc" style={{ background: graph.nodes[i].rim }} />{nodeTitle(i)}
                          <span className="faint num">{num(graph.meta[i].weight)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
      <button className="sr-only" onClick={() => navigate(href(lang, 'projects'))}>{t('page.projects')}</button>
    </div>
  )
}
