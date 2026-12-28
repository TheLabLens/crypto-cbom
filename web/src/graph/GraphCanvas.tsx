import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useStore } from '../store'
import { GraphRenderer, type Hit, type RLink, type RNode, type RRing } from './renderer'
import { layoutRings, type LayoutInput } from './layout'

export interface CanvasGraph {
  nodes: (RNode & { band: number; sector?: number })[]
  links: RLink[]
  rings: RRing[]
  /** Fixed, centred pixel coordinates for an embedded graph with its own accessible controls. */
  positions?: Float32Array
}
export interface GraphHandle {
  renderer: GraphRenderer | null
  fit: () => void
  zoomBy: (f: number) => void
  flyTo: (i: number, zoom?: number) => void
  focusNodes: GraphRenderer['focusNodes']
}

/** Lays out a ring graph in a worker and renders it with GraphRenderer. */
export const GraphCanvas = forwardRef<GraphHandle, {
  graph: CanvasGraph
  onHover?: (hit: Hit | null) => void
  onClick?: (index: number | null) => void
  onProgress?: (p: number) => void
  onFrame?: () => void
  onUnavailable?: () => void
  className?: string
  ticks?: number
  ambient?: boolean
  /** Interactive home overview keeps the normal pixel ratio without bloom. */
  quality?: 'full' | 'hero'
  /** false: plain wheel scrolls the page; Ctrl/⌘ + wheel zooms. */
  scrollZoom?: boolean
}>(function GraphCanvas({ graph, onHover, onClick, onProgress, onFrame, onUnavailable, className, ticks, ambient, quality = 'full', scrollZoom = true }, ref) {
  const host = useRef<HTMLDivElement>(null)
  const [r, setR] = useState<GraphRenderer | null>(null)
  const theme = useStore((s) => s.theme)
  const handlers = useRef({ onHover, onClick, onProgress, onFrame })
  handlers.current = { onHover, onClick, onProgress, onFrame }

  useEffect(() => {
    const options = graph.positions ? { fixed: true }
      : { maxDpr: graph.links.length > 5000 ? 1.5 : 2, scrollZoom, overview: quality === 'hero', bloom: quality !== 'hero' }
    let renderer: GraphRenderer
    try {
      renderer = new GraphRenderer(host.current!, options)
    } catch (error) {
      if (!onUnavailable) throw error
      onUnavailable()
      return
    }
    renderer.onHover = (h) => handlers.current.onHover?.(h)
    renderer.onClick = (i) => handlers.current.onClick?.(i)
    renderer.onFrame = () => handlers.current.onFrame?.()
    setR(renderer)
    return () => renderer.dispose()
    // The renderer is created once per mount; quality and the first graph's size pick its options.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { r?.setTheme(theme === 'dark') }, [r, theme])
  useEffect(() => { r?.setAmbient(Boolean(ambient)) }, [r, ambient])

  useEffect(() => {
    if (!r) return
    r.setGraph(graph.nodes, graph.links, graph.rings)
    if (graph.positions) {
      r.setPositions(graph.positions)
      handlers.current.onProgress?.(1)
      return
    }
    const n = graph.nodes.length
    const input: LayoutInput = {
      ring: Uint8Array.from(graph.nodes.map((x) => x.band)),
      radius: Float32Array.from(graph.nodes.map((x) => x.size)),
      sector: Float32Array.from(graph.nodes.map((x) => x.sector ?? NaN)),
      links: Uint32Array.from(graph.links.flatMap((l) => [l.s, l.t])),
      radii: graph.rings.map((x) => x.radius),
      ticks,
    }
    // First frame: nodes on their rings at seeded angles, so something is visible at once.
    const seed = new Float32Array(n * 2)
    graph.nodes.forEach((x, i) => {
      const a = x.sector ?? (i * 2.399963) // golden angle spread until the worker answers
      seed[i * 2] = Math.cos(a) * graph.rings[x.band].radius; seed[i * 2 + 1] = Math.sin(a) * graph.rings[x.band].radius
    })
    r.setPositions(seed)
    r.fit(0.92)
    const done = () => {
      performance.mark('cbom:layout:done')
      performance.measure('cbom:layout', 'cbom:layout:start', 'cbom:layout:done')
    }
    const worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ positions: Float32Array; done: boolean; progress: number }>) => {
      r.setPositions(e.data.positions)
      handlers.current.onProgress?.(e.data.progress)
      if (e.data.done) { done(); worker.terminate() }
    }
    // If the worker cannot start or crashes, lay out once on the main thread without animation.
    worker.onerror = (e) => {
      e.preventDefault()
      worker.terminate()
      console.warn('cbom: layout worker failed, laying out on the main thread', e.message || e.type)
      r.setPositions(layoutRings(input))
      handlers.current.onProgress?.(1)
      done()
    }
    performance.mark('cbom:layout:start')
    worker.postMessage(input)
    return () => worker.terminate()
  }, [r, graph, ticks])

  useImperativeHandle(ref, () => ({
    renderer: r,
    fit: () => r?.fit(0.92),
    zoomBy: (f) => r?.zoomBy(f),
    flyTo: (i, z) => r?.flyTo(i, z),
    focusNodes: (indices, opts) => r?.focusNodes(indices, opts),
  }), [r])

  return <div ref={host} className={`gl-host ${className ?? ''}`} />
})
