import { useLayoutEffect, useRef, type RefObject } from 'react'

export type AnchorQuery = () => { id: string; x: number; y: number; inBounds: boolean }[]

interface BridgeProps {
  source: 'quantum' | 'ai-math'
  anchors: string[]
  heroRef: RefObject<HTMLElement | null>
  cardRef: RefObject<HTMLElement | null>
  queryRef: RefObject<AnchorQuery | null>
  updaterRef: RefObject<(() => void) | null>
}

function attr(el: SVGElement, name: string, value: string | number) {
  const next = String(value)
  if (el.getAttribute(name) !== next) el.setAttribute(name, next)
}

function position(circle: SVGCircleElement, x: number, y: number) {
  attr(circle, 'cx', x)
  attr(circle, 'cy', y)
}

export function HeroBridge({ source, anchors, heroRef, cardRef, queryRef, updaterRef }: BridgeProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const single = anchors.length === 1
  useLayoutEffect(() => {
    const hero = heroRef.current, card = cardRef.current, svg = svgRef.current
    if (!hero || !card || !svg) return
    const glow = svg.querySelector<SVGPathElement>('.home-bridge-glow')!
    const trunk = svg.querySelector<SVGPathElement>('.home-bridge-trunk')!
    const branches = svg.querySelector<SVGPathElement>('.home-bridge-branches')!
    const beam = svg.querySelector<SVGPathElement>('.home-bridge-beam')!
    const port = svg.querySelector<SVGCircleElement>('.home-bridge-port')!
    const targets = Array.from(svg.querySelectorAll<SVGGElement>('[data-anchor]'), group => ({
      group, id: group.dataset.anchor, circles: group.querySelectorAll('circle'),
    }))

    // Read all viewport geometry before writing SVG attributes. No React work per frame.
    const update = () => {
      const visible = queryRef.current?.().filter(p => p.inBounds) ?? []
      const rect = hero.getBoundingClientRect(), origin = card.getBoundingClientRect()
      // Absolute children start inside the hero's border.
      const left = rect.left + hero.clientLeft, top = rect.top + hero.clientTop
      if (!visible.length || !origin.width) {
        attr(svg, 'opacity', 0)
        return
      }
      const x0 = origin.left - left, y0 = origin.top + origin.height / 2 - top
      const avgY = visible.reduce((sum, p) => sum + p.y - top, 0) / visible.length
      const xm = single ? x0 : x0 - 52, ym = single ? y0 : y0 * 0.8 + avgY * 0.2
      const stem = single ? '' : `M${x0} ${y0} L${xm} ${ym}`
      const rays = visible.map(p => {
        const tx = p.x - left, ty = p.y - top, dx = xm - tx
        return `M${xm} ${ym} C${xm - dx * 0.45} ${ym} ${tx + dx * 0.35} ${ty} ${tx} ${ty}`
      }).join(' ')
      const path = `${stem} ${rays}`
      attr(glow, 'd', path)
      attr(trunk, 'd', stem)
      attr(branches, 'd', rays)
      attr(beam, 'd', path)
      position(port, x0, y0)
      for (const { group, id, circles } of targets) {
        const point = visible.find(p => p.id === id)
        attr(group, 'opacity', point ? 1 : 0)
        if (point) circles.forEach(circle => position(circle, point.x - left, point.y - top))
      }
      attr(svg, 'opacity', 1)
    }
    updaterRef.current = update
    update()
    const observer = new ResizeObserver(update)
    observer.observe(hero)
    observer.observe(card)
    window.addEventListener('scroll', update, { passive: true, capture: true })
    window.addEventListener('resize', update)
    return () => {
      updaterRef.current = null
      observer.disconnect()
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [anchors, heroRef, cardRef, queryRef, updaterRef, single])

  return <svg ref={svgRef} className={`home-bridge home-${source}`} aria-hidden="true" focusable="false"
    opacity="0" fill="none" stroke="currentColor" strokeLinecap="round">
    <g key={single ? 'single' : 'fan'} className={single ? undefined : 'home-bridge-fan'}>
      <path className="home-bridge-glow" strokeWidth="8" />
      <path className="home-bridge-trunk" strokeWidth="4" />
      <path className="home-bridge-branches" strokeWidth={single ? 3.5 : 2.4} opacity="0.88" />
      <path className="home-bridge-beam" strokeWidth="1.6" strokeDasharray="10 16" />
      {anchors.map(id => <g key={id} data-anchor={id}>
        <circle className="home-bridge-pulse" r="7" strokeWidth="1.5" />
        <circle className="home-bridge-core" r="6" strokeWidth="2" />
      </g>)}
    </g>
    <circle className="home-bridge-port" r="5" fill="currentColor" strokeWidth="2" />
  </svg>
}
