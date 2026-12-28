// WebGL graph renderer on three.js: instanced point sprites for nodes, additive line batches for
// links, fat animated lines for the highlighted neighbourhood, bloom on dark backgrounds, and a
// pooled DOM layer for labels. Pan, zoom-to-cursor and fly-to use an orthographic camera.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { labelWidth } from './labels'

export const SHAPE = { ring: 0, halo: 1, dot: 2, outline: 3 } as const

export interface RNode { label: string; size: number; fill: string; rim: string; shape: number; labelPriority: number }
export interface RLink { s: number; t: number; color: string; alpha: number }
export interface RRing { radius: number; label: string }
export interface Hit { index: number; sx: number; sy: number }
export interface HighlightStyle {
  linewidth?: number
  opacity?: number
  color?: string
  dim?: number
  contextLinks?: Set<number>
}
/** maxDpr caps the pixel ratio; bloom: false never runs the post-processing passes (home hero). */
/** scrollZoom: false leaves plain wheel events to the page and zooms only with Ctrl/⌘ (embedded hero). */
export interface RendererOptions { overview?: boolean; maxDpr?: number; bloom?: boolean; fixed?: boolean; scrollZoom?: boolean }
/** While the camera moves, only this many of the strongest links are drawn (design §12.2). */
export const MOTION_LINK_LIMIT = 4000
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const NODE_VS = /* glsl */ `
  attribute vec3 aFill; attribute vec3 aRing; attribute float aSize; attribute float aShape; attribute float aState; attribute float aPrevious; uniform float uMix;
  uniform float uZoom; uniform float uPixelRatio; uniform float uTime;
  varying vec3 vFill; varying vec3 vRing; varying float vShape; varying float vState; varying float vPx;
  void main() {
    vFill = aFill; vRing = aRing; vShape = aShape; vState = mix(aPrevious, aState, uMix);
    float pulse = aState > 0.5 ? 1.0 + 0.08 * sin(uTime * 3.0 + position.x * 0.01) : 1.0;
    float px = max(aShape == 2.0 ? 2.5 : 4.0, aSize * 2.0 * uZoom * pulse) * uPixelRatio;
    vPx = px;
    gl_PointSize = min(px * 1.6, 520.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const NODE_FS = /* glsl */ `
  varying vec3 vFill; varying vec3 vRing; varying float vShape; varying float vState; varying float vPx;
  uniform float uDim; uniform float uGlow;
  void main() {
    // Sprite is 1.6x the node so a soft halo fits around it.
    float d = length(gl_PointCoord * 2.0 - 1.0) * 1.6;
    float aa = 1.6 / max(vPx, 1.0);
    float body = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
    vec3 col; float alpha;
    if (vShape < 0.5) {            // ring: hollow, thick stroke, faint fill
      float stroke = smoothstep(0.80 - aa, 0.84, d) * (1.0 - smoothstep(0.96, 0.96 + aa, d));
      col = mix(vFill * 0.25, vRing, stroke); alpha = max(stroke, 0.10 * body);
    } else if (vShape < 1.5) {     // halo: filled disc with a coloured outer ring
      float stroke = smoothstep(0.68 - aa, 0.72, d);
      col = mix(vFill, vRing, stroke); alpha = body;
    } else if (vShape < 2.5) {     // dot
      col = vFill; alpha = body;
    } else {                       // outline: dark core, bright rim
      float rim = smoothstep(0.62 - aa, 0.70, d);
      col = mix(vFill * 0.35, vRing, rim); alpha = body;
    }
    float halo = (1.0 - smoothstep(1.0, 1.6, d)) * (d > 1.0 ? 1.0 : 0.0);
    float glow = uGlow * (vState > 0.5 ? 0.45 : 0.05);
    col += vRing * halo * glow;
    alpha = max(alpha, halo * glow);
    alpha *= mix(1.0, uDim, max(-vState, 0.0));
    col *= mix(1.0, 0.6, max(-vState, 0.0));
    if (vState > 0.5) col *= 1.25;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }`
const LINK_VS = /* glsl */ `
  attribute vec4 aColor; attribute float aPrevious; uniform float uMix; varying vec4 vColor;
  void main() { vColor = vec4(aColor.rgb, mix(aPrevious, aColor.a, uMix)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const LINK_FS = /* glsl */ `
  varying vec4 vColor; uniform float uAlpha;
  void main() { if (vColor.a * uAlpha < 0.002) discard; gl_FragColor = vec4(vColor.rgb, vColor.a * uAlpha); }`

export class GraphRenderer {
  readonly el: HTMLElement
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10)
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private points?: THREE.Points
  private lines?: THREE.LineSegments
  private hiLines?: LineSegments2
  private ringGroup = new THREE.Group()
  private labelLayer: HTMLDivElement
  private labelPool: HTMLDivElement[] = []
  private ringLabels: HTMLDivElement[] = []
  private nodes: RNode[] = []
  private links: RLink[] = []
  private rings: RRing[] = []
  private pos = new Float32Array(0)
  private state = new Float32Array(0)
  private linkVisible = new Uint8Array(0)
  private grid = new Map<number, number[]>()
  private cell = 80
  private w = 1; private h = 1; private dpr = 1
  private cx = 0; private cy = 0; private zoom = 0.3
  private tz = 0.3; private tx = 0; private ty = 0
  private vx = 0; private vy = 0
  private time = 0
  // On-demand scheduler (design §12.1): frames are drawn only when something changes.
  private opts: RendererOptions
  private dirty = true
  private pending = 0
  private lastDraw = performance.now()
  private wheelUntil = 0
  private lastInteractive = false
  /** Total drawn frames, mirrored to data-frames on the host element. */
  frames = 0
  /** Geometry slot -> link index (links sorted by alpha, strongest first) and its inverse. */
  private order = new Uint32Array(0)
  private slotOf = new Uint32Array(0)
  private onVisibility = () => { if (!document.hidden) this.invalidate() }
  private dark = true
  private drag: { x: number; y: number; moved: boolean } | null = null
  private hover = -1
  private layerActive = false
  private fade = { value: 1 }
  private focus = new Set<number>()
  private highlightLinks: number[] = []
  private highlightStyle?: HighlightStyle
  private ro: ResizeObserver
  private visible = true
  private io: IntersectionObserver
  private ambient = false
  onHover?: (hit: Hit | null) => void
  onClick?: (index: number | null) => void
  onFrame?: () => void

  constructor(el: HTMLElement, opts: RendererOptions = {}) {
    this.el = el
    this.opts = opts
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setClearColor(0x000000, 0)
    el.appendChild(this.renderer.domElement)
    Object.assign(this.renderer.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', touchAction: 'none' })
    this.labelLayer = document.createElement('div')
    this.labelLayer.className = 'gl-labels'
    el.appendChild(this.labelLayer)
    this.scene.add(this.ringGroup)
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.35, 0.4)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(el)
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.invalidate() })
    this.io.observe(el)
    document.addEventListener('visibilitychange', this.onVisibility)
    if (opts.fixed) this.zoom = this.tz = 1
    else this.bindInput()
    this.resize()
    this.invalidate()
  }

  /** Request a frame. */
  invalidate() { this.dirty = true; this.schedule() }
  private schedule() { if (!this.pending && this.visible && !document.hidden) this.pending = requestAnimationFrame(this.tick) }
  private inertia() { return !this.drag && (this.vx !== 0 || this.vy !== 0) }
  private tick = (now: number) => {
    this.pending = 0
    const interactive = !!this.drag || this.flying || this.inertia() || this.wheelUntil > now
    const animating = interactive || this.fade.value < 1
    if (this.lastInteractive && !interactive) this.dirty = true // settled frame: every link, bloom
    const reduce = reducedMotion()
    const ambient = this.ambient && !reduce
    const pulsing = !this.opts.fixed && (this.focus.size > 0 || this.hover >= 0) && !reduce
    const throttled = (ambient || pulsing) && !animating
    if (this.dirty || animating || (throttled && now - this.lastDraw >= 33)) this.draw(now, interactive, reduce)
    if (animating || ambient || pulsing || this.wheelUntil > now) this.schedule()
  }

  /** Slow decorative rotation. Picking, labels and flyTo follow the rotated scene. */
  setAmbient(on: boolean) { this.ambient = on; this.invalidate() }

  setTheme(dark: boolean) {
    this.dark = dark
    this.bloom.enabled = dark && this.opts.bloom !== false
    const blend = dark ? THREE.AdditiveBlending : THREE.NormalBlending
    if (this.lines) (this.lines.material as THREE.ShaderMaterial).blending = blend
    if (this.points) (this.points.material as THREE.ShaderMaterial).uniforms.uGlow.value = dark ? 1 : 0.4
    this.buildRings()
    this.invalidate()
  }

  setGraph(nodes: RNode[], links: RLink[], rings: RRing[]) {
    this.nodes = nodes; this.links = links; this.rings = rings
    const n = nodes.length
    this.pos = new Float32Array(n * 3)
    this.state = new Float32Array(n)
    this.linkVisible = new Uint8Array(links.length).fill(1)
    this.points?.geometry.dispose(); if (this.points) this.scene.remove(this.points)
    this.lines?.geometry.dispose(); if (this.lines) this.scene.remove(this.lines)
    const g = new THREE.BufferGeometry()
    const fill = new Float32Array(n * 3), ring = new Float32Array(n * 3), size = new Float32Array(n), shape = new Float32Array(n)
    const c = new THREE.Color()
    // The fixed light view renders directly, without the composer's sRGB output pass.
    const color = (value: string) => this.opts.fixed && !this.dark
      ? c.setStyle(value, THREE.LinearSRGBColorSpace) : c.set(value)
    nodes.forEach((nd, i) => {
      color(nd.fill).toArray(fill, i * 3); color(nd.rim).toArray(ring, i * 3)
      size[i] = nd.size; shape[i] = nd.shape
    })
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    g.setAttribute('aFill', new THREE.BufferAttribute(fill, 3))
    g.setAttribute('aRing', new THREE.BufferAttribute(ring, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    g.setAttribute('aShape', new THREE.BufferAttribute(shape, 1))
    g.setAttribute('aPrevious', new THREE.BufferAttribute(new Float32Array(n), 1))
    g.setAttribute('aState', new THREE.BufferAttribute(this.state, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: NODE_VS, fragmentShader: NODE_FS, transparent: true, depthTest: false,
      uniforms: { uMix: this.fade, uZoom: { value: this.zoom }, uPixelRatio: { value: this.dpr }, uTime: { value: 0 }, uDim: { value: 0.16 }, uGlow: { value: this.dark ? 1 : 0.4 } },
    })
    this.points = new THREE.Points(g, m)
    this.points.frustumCulled = false
    this.points.renderOrder = 2

    // Geometry holds links strongest first, so a draw range can keep only the strongest while moving.
    this.order = Uint32Array.from(links.map((_, i) => i).sort((a, b) => links[b].alpha - links[a].alpha || a - b))
    this.slotOf = new Uint32Array(links.length)
    this.order.forEach((li, slot) => { this.slotOf[li] = slot })
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(links.length * 6), 3))
    const col = new Float32Array(links.length * 8)
    this.order.forEach((li, slot) => {
      const l = links[li]
      c.set(l.color)
      for (const k of [0, 4]) { col[slot * 8 + k] = c.r; col[slot * 8 + k + 1] = c.g; col[slot * 8 + k + 2] = c.b; col[slot * 8 + k + 3] = l.alpha }
    })
    lg.setAttribute('aPrevious', new THREE.BufferAttribute(new Float32Array(links.length * 2), 1))
    lg.setAttribute('aColor', new THREE.BufferAttribute(col, 4))
    this.lines = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      vertexShader: LINK_VS, fragmentShader: LINK_FS, transparent: true, depthTest: false,
      blending: this.dark ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uMix: this.fade, uAlpha: { value: 1 } },
    }))
    this.lines.frustumCulled = false
    this.lines.renderOrder = 0
    this.scene.add(this.lines, this.points)
    this.buildRings()
    this.layerActive = false; this.fade.value = 1
    this.focus = new Set(); this.hover = -1; this.highlightLinks = []; this.highlightStyle = undefined
    this.applyHighlight()
    this.invalidate()
  }

  /** Update node positions (flat x,y pairs) as the layout converges. */
  setPositions(xy: Float32Array) {
    for (let i = 0; i < this.nodes.length; i++) { this.pos[i * 3] = xy[i * 2]; this.pos[i * 3 + 1] = xy[i * 2 + 1] }
    this.points!.geometry.attributes.position.needsUpdate = true
    this.updateLinkPositions()
    this.rebuildGrid()
    if (this.highlightLinks.length) this.buildHighlightLines()
    this.invalidate()
  }

  setLinkVisibility(visible: (l: RLink, i: number) => boolean) {
    this.links.forEach((l, i) => { this.linkVisible[i] = visible(l, i) ? 1 : 0 })
    this.updateLinkAlpha()
  }

  private updateLinkAlpha() {
    const col = this.lines!.geometry.attributes.aColor as THREE.BufferAttribute
    const context = this.highlightStyle?.contextLinks
    this.links.forEach((l, i) => {
      let alpha = l.alpha
      if (this.layerActive && (!this.opts.fixed || alpha > 0)) {
        const incident = this.focus.has(l.s) || this.focus.has(l.t)
        alpha = incident ? Math.min(0.52, alpha * 2 + (this.opts.overview ? 0.02 : 0.08)) : alpha * 0.16
      } else if (context) {
        alpha = context.has(i) ? Math.min(0.28, l.alpha * 1.8 + 0.06) : l.alpha * 0.12
      }
      if (!this.linkVisible[i]) alpha = 0
      const slot = this.slotOf[i]
      col.setW(slot * 2, alpha)
      col.setW(slot * 2 + 1, alpha)
    })
    col.needsUpdate = true
    this.invalidate()
  }

  // Start from the currently displayed values, including during a rapid second click.
  private beginLayerFade() {
    if (!this.points || !this.lines) return
    const previous = this.points.geometry.attributes.aPrevious as THREE.BufferAttribute
    for (let i = 0; i < this.state.length; i++) {
      previous.setX(i, THREE.MathUtils.lerp(previous.getX(i), this.state[i], this.fade.value))
    }
    previous.needsUpdate = true
    const { aPrevious, aColor } = this.lines.geometry.attributes
    for (let i = 0; i < aColor.count; i++) {
      aPrevious.setX(i, THREE.MathUtils.lerp(aPrevious.getX(i), aColor.getW(i), this.fade.value))
    }
    aPrevious.needsUpdate = true
    this.fade.value = reducedMotion() ? 1 : 0
  }

  highlightLayer(nodes: Set<number>) {
    this.beginLayerFade()
    this.layerActive = true
    this.focus = nodes
    this.highlightLinks = []
    this.highlightStyle = undefined
    this.updateLinkAlpha()
    this.applyHighlight()
    this.invalidate()
  }

  /** Highlight a set of nodes and the links between them; others dim. Null clears. */
  highlight(nodes: Set<number> | null, links: number[] = [], style?: HighlightStyle) {
    const restoreAlpha = this.layerActive || !!this.highlightStyle?.contextLinks
    if (this.layerActive) this.beginLayerFade()
    this.layerActive = false
    this.focus = nodes ?? new Set()
    this.highlightLinks = this.focus.size ? links : []
    this.highlightStyle = this.focus.size ? style : undefined
    if (this.lines && (restoreAlpha || this.highlightStyle?.contextLinks)) this.updateLinkAlpha()
    this.applyHighlight()
    this.invalidate()
  }

  flyTo(index: number, zoom?: number) {
    const { x, y } = this.rotate(this.pos[index * 3], this.pos[index * 3 + 1], 1)
    this.tx = x; this.ty = y
    if (zoom) this.tz = zoom
    this.vx = this.vy = 0
    this.startFlight()
  }
  private fullRadius() {
    let r = 1
    for (let i = 0; i < this.nodes.length; i++) r = Math.max(r, Math.hypot(this.pos[i * 3], this.pos[i * 3 + 1]) + this.nodes[i].size)
    return r
  }
  fit(padding = 0.9) {
    if (this.opts.overview && this.h < 400) padding = Math.min(padding, 0.865)
    this.tx = 0; this.ty = 0; this.tz = (Math.min(this.w, this.h) / 2 / this.fullRadius()) * padding
    this.startFlight()
  }
  focusNodes(indices: number[], opts?: { maxZoomFactor?: number; minZoomFactor?: number; padding?: number }) {
    if (!indices.length) return
    const fitZoom = (Math.min(this.w, this.h) / 2 / this.fullRadius()) * 0.9
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const i of indices) {
      if (!this.nodes[i]) continue
      const { x, y } = this.rotate(this.pos[i * 3], this.pos[i * 3 + 1], 1)
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    if (minX === Infinity) return
    this.tx = (minX + maxX) / 2
    this.ty = (minY + maxY) / 2
    const rawZoom = Math.min(this.w / Math.max(1, maxX - minX), this.h / Math.max(1, maxY - minY)) * (opts?.padding ?? 0.9)
    this.tz = clamp(rawZoom, fitZoom * (opts?.minZoomFactor ?? 1.15), fitZoom * (opts?.maxZoomFactor ?? 1.4))
    this.vx = this.vy = 0
    this.startFlight('nodes')
  }
  zoomBy(f: number) { this.tz = clamp(this.tz * f, 0.02, 8); this.tx = this.cx; this.ty = this.cy; this.startFlight() }
  position(i: number) { return { x: this.pos[i * 3], y: this.pos[i * 3 + 1] } }
  screenOf(i: number) { return this.toScreen(this.pos[i * 3], this.pos[i * 3 + 1]) }

  dispose() {
    cancelAnimationFrame(this.pending); this.pending = 0; this.ro.disconnect(); this.io.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.points?.geometry.dispose(); this.lines?.geometry.dispose(); this.hiLines?.geometry.dispose()
    this.composer.dispose(); this.renderer.dispose()
    this.el.innerHTML = ''
  }

  // ---------- internals ----------
  private flying = false
  private flightMode: 'default' | 'nodes' = 'default'
  private startFlight(mode: 'default' | 'nodes' = 'default') {
    this.flightMode = mode
    this.flying = true
    this.invalidate()
  }

  private applyHighlight() {
    const any = this.layerActive || this.focus.size > 0
    for (let i = 0; i < this.state.length; i++) this.state[i] = any ? (this.focus.has(i) ? 1 : -1) : 0
    if (this.hover >= 0 && !any) this.state[this.hover] = 1
    if (this.points) {
      this.points.geometry.attributes.aState.needsUpdate = true
      const uniforms = (this.points.material as THREE.ShaderMaterial).uniforms
      uniforms.uDim.value = this.highlightStyle?.dim ?? 0.16
    }
    if (this.lines) {
      // Context links already carry their final alpha in aColor.
      const dimLinks = any && !this.layerActive && !this.highlightStyle?.contextLinks
      const uniforms = (this.lines.material as THREE.ShaderMaterial).uniforms
      uniforms.uAlpha.value = dimLinks ? 0.25 : 1
    }
    this.buildHighlightLines()
  }
  private buildHighlightLines() {
    if (this.hiLines) {
      this.scene.remove(this.hiLines)
      this.hiLines.geometry.dispose()
      this.hiLines.material.dispose()
    }
    this.hiLines = undefined
    if (!this.highlightLinks.length) return
    const pos: number[] = [], col: number[] = []
    const style = this.highlightStyle
    const c = new THREE.Color(style?.color)
    for (const li of this.highlightLinks) {
      const l = this.links[li]
      if (!this.linkVisible[li]) continue
      pos.push(this.pos[l.s * 3], this.pos[l.s * 3 + 1], 0, this.pos[l.t * 3], this.pos[l.t * 3 + 1], 0)
      if (style?.color === undefined) c.set(l.color)
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
    const g = new LineSegmentsGeometry()
    g.setPositions(pos); g.setColors(col)
    const denseOverview = this.opts.overview && this.highlightLinks.length > 80
    const m = new LineMaterial(style?.linewidth !== undefined
      ? { linewidth: style.linewidth, vertexColors: true, dashed: true, dashSize: 12, gapSize: 8, transparent: true, opacity: style.opacity ?? 0.92, worldUnits: false }
      : denseOverview
      ? { linewidth: 1, vertexColors: true, transparent: true, opacity: style?.opacity ?? 0.28 }
      : this.opts.fixed
      ? { linewidth: 1.2, vertexColors: true, transparent: true, opacity: style?.opacity ?? 0.72 }
      : { linewidth: 1.8, vertexColors: true, dashed: true, dashSize: 14, gapSize: 9, transparent: true, opacity: style?.opacity ?? 0.95, worldUnits: false })
    m.resolution.set(this.w, this.h)
    this.hiLines = new LineSegments2(g, m)
    this.hiLines.computeLineDistances()
    this.hiLines.frustumCulled = false
    this.hiLines.renderOrder = 1
    this.scene.add(this.hiLines)
  }
  private updateLinkPositions() {
    const p = this.lines!.geometry.attributes.position as THREE.BufferAttribute
    const a = p.array as Float32Array
    this.order.forEach((li, slot) => {
      const l = this.links[li]
      a[slot * 6] = this.pos[l.s * 3]; a[slot * 6 + 1] = this.pos[l.s * 3 + 1]
      a[slot * 6 + 3] = this.pos[l.t * 3]; a[slot * 6 + 4] = this.pos[l.t * 3 + 1]
    })
    p.needsUpdate = true
  }
  private buildRings() {
    this.ringGroup.clear()
    this.ringLabels.forEach((e) => e.remove()); this.ringLabels = []
    const color = this.dark ? 0x2a3a52 : 0xb9c4d4
    for (const r of this.rings) {
      if (r.radius <= 0) continue
      const pts = Array.from({ length: 257 }, (_, i) => new THREE.Vector3(Math.cos(i / 256 * Math.PI * 2) * r.radius, Math.sin(i / 256 * Math.PI * 2) * r.radius, 0))
      const geo = new THREE.BufferGeometry().setFromPoints(pts)
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: 6, gapSize: 10, transparent: true, opacity: 0.8 }))
      line.computeLineDistances()
      this.ringGroup.add(line)
      const lab = document.createElement('div')
      lab.className = 'gl-ring-label'
      lab.textContent = r.label
      this.labelLayer.appendChild(lab)
      this.ringLabels.push(lab)
    }
  }
  private rebuildGrid() {
    this.grid.clear()
    for (let i = 0; i < this.nodes.length; i++) {
      const k = this.key(Math.floor(this.pos[i * 3] / this.cell), Math.floor(this.pos[i * 3 + 1] / this.cell))
      ;(this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(i)
    }
  }
  private key(x: number, y: number) { return (x + 4096) * 8192 + (y + 4096) }
  private pick(sx: number, sy: number): number {
    const w = this.toWorld(sx, sy)
    const { x, y } = this.rotate(w.x, w.y, -1)
    const gx = Math.floor(x / this.cell), gy = Math.floor(y / this.cell)
    let best = -1, bestD = Infinity
    const reach = Math.ceil((8 / this.zoom) / this.cell) + 1
    for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) {
      for (const i of this.grid.get(this.key(gx + dx, gy + dy)) ?? []) {
        const d = Math.hypot(this.pos[i * 3] - x, this.pos[i * 3 + 1] - y)
        const r = Math.max(this.nodes[i].size, 6 / this.zoom)
        if (d < r && d - r < bestD) { best = i; bestD = d - r }
      }
    }
    return best
  }
  private toWorld(sx: number, sy: number) { return { x: this.cx + (sx - this.w / 2) / this.zoom, y: this.cy - (sy - this.h / 2) / this.zoom } }
  /** Scene (graph) coordinates to camera coordinates for sign 1, and back for sign -1. */
  private rotate(x: number, y: number, sign: 1 | -1) {
    const a = this.scene.rotation.z * sign
    if (!a) return { x, y }
    const c = Math.cos(a), s = Math.sin(a)
    return { x: x * c - y * s, y: x * s + y * c }
  }
  private toScreen(gx: number, gy: number) {
    const { x, y } = this.rotate(gx, gy, 1)
    return { sx: (x - this.cx) * this.zoom + this.w / 2, sy: -(y - this.cy) * this.zoom + this.h / 2 }
  }

  private bindInput() {
    const c = this.renderer.domElement
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); this.drag = { x: e.clientX, y: e.clientY, moved: false }; this.vx = this.vy = 0; this.flying = false; this.invalidate() })
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect()
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y
        if (Math.abs(dx) + Math.abs(dy) > 3) this.drag.moved = true
        this.cx -= dx / this.zoom; this.cy += dy / this.zoom
        this.vx = -dx / this.zoom; this.vy = dy / this.zoom
        this.drag.x = e.clientX; this.drag.y = e.clientY
        this.invalidate()
        return
      }
      const i = this.pick(e.clientX - r.left, e.clientY - r.top)
      if (i !== this.hover) {
        this.hover = i
        c.style.cursor = i >= 0 ? 'pointer' : 'grab'
        if (!this.focus.size) this.applyHighlight()
        this.invalidate()
      }
      this.onHover?.(i >= 0 ? { index: i, sx: e.clientX - r.left, sy: e.clientY - r.top } : null)
    })
    c.addEventListener('pointerup', (e) => {
      const d = this.drag; this.drag = null
      this.invalidate()
      if (d && !d.moved) {
        const r = c.getBoundingClientRect()
        const i = this.pick(e.clientX - r.left, e.clientY - r.top)
        this.onClick?.(i >= 0 ? i : null)
      }
    })
    c.addEventListener('pointerleave', () => { this.hover = -1; this.onHover?.(null); if (!this.focus.size) this.applyHighlight(); this.invalidate() })
    c.addEventListener('wheel', (e) => {
      if (this.opts.scrollZoom === false && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const r = c.getBoundingClientRect()
      const sx = e.clientX - r.left, sy = e.clientY - r.top
      const before = this.toWorld(sx, sy)
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))
      this.zoom = clamp(this.zoom * f, 0.02, 8); this.tz = this.zoom
      const after = this.toWorld(sx, sy)
      this.cx += before.x - after.x; this.cy += before.y - after.y
      this.flying = false
      // performance.now shares its time origin with the rAF timestamp that tick() compares against.
      this.wheelUntil = performance.now() + 150
      this.invalidate()
    }, { passive: false })
  }

  private resize() {
    const previous = Math.min(this.w, this.h)
    const r = this.el.getBoundingClientRect()
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height)
    if (this.opts.overview && previous > 1 && this.w > 1 && this.h > 1) {
      const scale = Math.min(this.w, this.h) / previous
      this.zoom *= scale
      this.tz *= scale
    }
    this.dpr = Math.min(this.opts.maxDpr ?? 2, window.devicePixelRatio || 1)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(this.w, this.h, false)
    this.composer.setPixelRatio(this.dpr)
    this.composer.setSize(this.w, this.h)
    this.bloom.resolution.set(this.w / 2, this.h / 2)
    if (this.hiLines) (this.hiLines.material as LineMaterial).resolution.set(this.w, this.h)
    this.invalidate()
  }

  private draw(now: number, interactive: boolean, reduce: boolean) {
    const dt = Math.min(0.05, Math.max(0, now - this.lastDraw) / 1000)
    this.fade.value = Math.min(1, this.fade.value + dt / 0.18)
    this.lastDraw = now
    if (!reduce) this.time += dt
    if (this.flying) {
      const k = 1 - Math.pow(0.0015, dt)
      this.cx += (this.tx - this.cx) * k; this.cy += (this.ty - this.cy) * k
      this.zoom *= Math.pow(this.tz / this.zoom, k)
      // Two node sets may have the same zoom and horizontal centre but different heights.
      const settledY = this.flightMode !== 'nodes' || Math.abs(this.ty - this.cy) < 0.5
      if (settledY && Math.abs(this.tx - this.cx) < 0.5 && Math.abs(this.tz / this.zoom - 1) < 0.002) this.flying = false
    } else if (!this.drag && (this.vx || this.vy)) {
      this.cx += this.vx; this.cy += this.vy
      this.vx *= 0.9; this.vy *= 0.9
      if (Math.abs(this.vx) + Math.abs(this.vy) < 0.01) this.vx = this.vy = 0
    }
    const hw = this.w / 2 / this.zoom, hh = this.h / 2 / this.zoom
    Object.assign(this.camera, { left: this.cx - hw, right: this.cx + hw, top: this.cy + hh, bottom: this.cy - hh })
    this.camera.updateProjectionMatrix()
    if (this.points) {
      const u = (this.points.material as THREE.ShaderMaterial).uniforms
      u.uZoom.value = this.zoom; u.uPixelRatio.value = this.dpr; u.uTime.value = this.time
    }
    if (this.hiLines && !reduce) (this.hiLines.material as LineMaterial).dashOffset -= dt * 40
    if (this.ambient && !reduce) this.scene.rotation.z += dt * 0.025
    // While moving: no bloom and only the strongest links; the settled frame after motion draws everything.
    const limited = interactive && this.links.length > MOTION_LINK_LIMIT
    this.lines?.geometry.setDrawRange(0, limited ? 2 * MOTION_LINK_LIMIT : Infinity)
    const useComposer = this.opts.bloom !== false && this.dark && !interactive
    if (useComposer) this.composer.render(dt)
    else this.renderer.render(this.scene, this.camera)
    if (!this.opts.fixed) this.drawLabels()
    this.dirty = false
    this.lastInteractive = interactive
    this.frames++
    const ds = this.el.dataset
    ds.frames = String(this.frames)
    ds.interactive = String(interactive)
    ds.bloom = useComposer ? 'on' : 'off'
    ds.dpr = String(this.dpr)
    ds.linkLimit = limited ? String(MOTION_LINK_LIMIT) : 'all'
    this.onFrame?.()
  }

  private drawLabels() {
    // Ring labels at the top of each ring.
    this.rings.filter((r) => r.radius > 0).forEach((r, i) => {
      const { sx, sy } = this.toScreen(0, r.radius)
      const el = this.ringLabels[i]
      if (this.opts.overview && el) el.hidden = this.layerActive || this.focus.size > 0
      if (el) el.style.transform = `translate3d(${sx}px, ${sy - 8}px, 0) translate(-50%, -100%)`
    })
    const picks: number[] = []
    const n = this.nodes.length
    const any = this.layerActive || this.focus.size > 0
    for (let i = 0; i < n; i++) {
      if (this.layerActive && !this.focus.has(i)) continue
      const nd = this.nodes[i]
      const px = nd.size * this.zoom
      const important = this.focus.has(i) || i === this.hover
      if (any && !important && px < 22) continue
      if (!important && px * nd.labelPriority < 16) continue
      const { sx, sy } = this.toScreen(this.pos[i * 3], this.pos[i * 3 + 1])
      if (sx < -80 || sy < -20 || sx > this.w + 80 || sy > this.h + 20) continue
      picks.push(i)
    }
    picks.sort((a, b) => this.nodes[b].size * this.nodes[b].labelPriority - this.nodes[a].size * this.nodes[a].labelPriority)
    const labelLimit = this.opts.overview ? Math.max(6, Math.floor(this.w / 36)) : 70
    // Greedy placement: drop labels that would overlap one already placed.
    const placed: [number, number, number, number][] = []
    const keep: number[] = []
    for (const i of picks) {
      const { sx, sy } = this.toScreen(this.pos[i * 3], this.pos[i * 3 + 1])
      const r = Math.max(4, this.nodes[i].size * this.zoom)
      const w = labelWidth(this.nodes[i].label), x0 = sx - w / 2, y0 = sy + r + 2
      if (this.opts.overview && (x0 < 4 || x0 + w > this.w - 4 || y0 + 18 > this.h)) continue
      if (placed.some(([a, b, c, d]) => x0 < c && x0 + w > a && y0 < d && y0 + 15 > b)) continue
      placed.push([x0, y0, x0 + w, y0 + 15]); keep.push(i)
      if (keep.length >= labelLimit) break
    }
    picks.length = 0; picks.push(...keep)
    const max = picks.length
    while (this.labelPool.length < max) {
      const el = document.createElement('div'); el.className = 'gl-label'; this.labelLayer.appendChild(el); this.labelPool.push(el)
    }
    for (let k = 0; k < this.labelPool.length; k++) {
      const el = this.labelPool[k]
      if (k >= max) { if (el.style.display !== 'none') el.style.display = 'none'; continue }
      const i = picks[k]
      const { sx, sy } = this.toScreen(this.pos[i * 3], this.pos[i * 3 + 1])
      const r = Math.max(4, this.nodes[i].size * this.zoom)
      if (el.textContent !== this.nodes[i].label) el.textContent = this.nodes[i].label
      el.style.display = ''
      el.dataset.state = this.focus.has(i) || i === this.hover ? 'hi' : ''
      el.style.transform = `translate3d(${sx}px, ${sy + r + 3}px, 0) translateX(-50%)`
    }
  }
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
