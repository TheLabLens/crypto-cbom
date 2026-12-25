import { ProjectLogo, ProjectName } from '../components/ProjectLogo'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Segmented, Select, Switch } from '../components/kit'
import { EvidenceChips, EvidenceLegend, Loading, useAsync } from '../components/ui'
import { EV, loadIndexed, topEvidence, type Indexed } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'
import { useStore } from '../store'
import { palette } from '../theme'

const CELL = 15, ROW_H = 18, LABEL_W = 236, HEAD_H = 150

export default function MatrixPage() {
  const { data, error } = useAsync(loadIndexed, [])
  if (!data) return <Loading error={error} />
  return <MatrixView idx={data} />
}

function MatrixView({ idx }: { idx: Indexed }) {
  const { t, lang, category, family } = useT()
  const theme = useStore((s) => s.theme)
  const [cat, setCat] = useState('all')
  const [sort, setSort] = useState<'count' | 'name' | 'category'>('count')
  const [q, setQ] = useState('')
  const [nonprod, setNonprod] = useState(false)
  const [tip, setTip] = useState<{ x: number; y: number; p: number; a: number } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const logoColumn = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const list = idx.summary.projects.filter((p) => (cat === 'all' || p.category === cat) && (!needle || p.name.toLowerCase().includes(needle)))
    if (sort === 'count') list.sort((a, b) => b.e.length - a.e.length)
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name))
    else list.sort((a, b) => a.category.localeCompare(b.category) || b.e.length - a.e.length)
    return list
  }, [idx, cat, sort, q])
  const logos = useMemo(() => rows.map(p =>
    <ProjectLogo key={p.id} id={p.id} name={p.name} size={18} />), [rows])
  const cols = useMemo(() => {
    const used = new Set(rows.flatMap((p) => p.e.map(([i]) => i)))
    return idx.summary.algorithms.map((a, i) => ({ a, i })).filter(({ i }) => used.has(i))
  }, [idx, rows])
  const cells = useMemo(() => rows.map((p) => new Map(p.e)), [rows])

  const W = LABEL_W + cols.length * CELL, H = HEAD_H + rows.length * ROW_H

  useEffect(() => {
    const sc = scroller.current!, cv = canvas.current!
    const pal = palette(theme)
    const ctx = cv.getContext('2d')!
    let raf = 0
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1)
      const vw = sc.clientWidth, vh = sc.clientHeight
      if (cv.width !== vw * dpr || cv.height !== vh * dpr) { cv.width = vw * dpr; cv.height = vh * dpr; cv.style.width = `${vw}px`; cv.style.height = `${vh}px` }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const sx = sc.scrollLeft, sy = sc.scrollTop
      ctx.clearRect(0, 0, vw, vh)
      const c0 = Math.max(0, Math.floor((sx) / CELL)), c1 = Math.min(cols.length, Math.ceil((sx + vw - LABEL_W) / CELL) + 1)
      const r0 = Math.max(0, Math.floor(sy / ROW_H)), r1 = Math.min(rows.length, Math.ceil((sy + vh - HEAD_H) / ROW_H) + 1)
      for (let r = r0; r < r1; r++) {
        const y = HEAD_H + r * ROW_H - sy
        if (r % 2 === 0) { ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.025)'; ctx.fillRect(LABEL_W, y, vw, ROW_H) }
        for (let c = c0; c < c1; c++) {
          const m = cells[r].get(cols[c].i)
          const x = LABEL_W + c * CELL - sx
          if (!m) continue
          const shown = nonprod ? m : m & ~EV.depNonprod
          const k = topEvidence(shown)
          if (!k) continue
          ctx.fillStyle = pal.ev[k]
          ctx.globalAlpha = tip && (tip.p === r || tip.a === c) ? 1 : 0.85
          ctx.beginPath(); ctx.roundRect(x + 2, y + 3, CELL - 4, ROW_H - 6, 2); ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      if (tip) { // crosshair
        ctx.strokeStyle = pal.accent; ctx.lineWidth = 1
        ctx.strokeRect(LABEL_W + tip.a * CELL - sx + 0.5, HEAD_H - 0.5, CELL - 1, vh)
        ctx.strokeRect(LABEL_W - 0.5, HEAD_H + tip.p * ROW_H - sy + 0.5, vw, ROW_H - 1)
      }
      // frozen header
      ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, vw, HEAD_H)
      let lastFam = ''
      for (let c = c0; c < c1; c++) {
        const { a } = cols[c]
        const x = LABEL_W + c * CELL - sx
        if (a.family !== lastFam) {
          ctx.fillStyle = pal.family(a.family); ctx.fillRect(x, HEAD_H - 6, CELL, 3)
          lastFam = a.family
        } else { ctx.fillStyle = pal.family(a.family); ctx.globalAlpha = 0.5; ctx.fillRect(x, HEAD_H - 6, CELL, 3); ctx.globalAlpha = 1 }
        ctx.save(); ctx.translate(x + CELL / 2 + 4, HEAD_H - 12); ctx.rotate(-Math.PI / 2.6)
        ctx.fillStyle = tip?.a === c ? pal.accent : pal.text2; ctx.font = '11px IBM Plex Sans, sans-serif'
        ctx.fillText(a.name.length > 22 ? a.name.slice(0, 21) + '…' : a.name, 0, 0); ctx.restore()
      }
      // Keep the DOM logo column below the frozen canvas header as rows scroll.
      logoColumn.current!.style.clipPath = `inset(${sy}px 0 0)`
      // frozen labels
      ctx.fillStyle = pal.bg; ctx.fillRect(0, HEAD_H, LABEL_W, vh)
      ctx.font = '12px IBM Plex Sans, PingFang SC, sans-serif'
      for (let r = r0; r < r1; r++) {
        const y = HEAD_H + r * ROW_H - sy
        ctx.fillStyle = pal.category(rows[r].category); ctx.fillRect(10, y + 6, 3, ROW_H - 12)
        ctx.fillStyle = tip?.p === r ? pal.accent : pal.text
        ctx.fillText(rows[r].name.length > 26 ? rows[r].name.slice(0, 25) + '…' : rows[r].name, 46, y + 13)
      }
      ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, LABEL_W, HEAD_H)
      ctx.fillStyle = pal.text3; ctx.font = '11px IBM Plex Mono, monospace'
      ctx.fillText(`${rows.length} × ${cols.length}`, 20, HEAD_H - 14)
      ctx.strokeStyle = pal.line; ctx.beginPath(); ctx.moveTo(0, HEAD_H + 0.5); ctx.lineTo(vw, HEAD_H + 0.5); ctx.moveTo(LABEL_W + 0.5, 0); ctx.lineTo(LABEL_W + 0.5, vh); ctx.stroke()
    }
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw) }
    schedule()
    sc.addEventListener('scroll', schedule, { passive: true })
    const ro = new ResizeObserver(schedule); ro.observe(sc)
    return () => { sc.removeEventListener('scroll', schedule); ro.disconnect(); cancelAnimationFrame(raf) }
  }, [rows, cols, cells, theme, tip, nonprod])

  const locate = (e: React.MouseEvent) => {
    const sc = scroller.current!, rect = sc.getBoundingClientRect()
    const x = e.clientX - rect.left, y = e.clientY - rect.top
    if (x < LABEL_W || y < HEAD_H) return null
    const c = Math.floor((x - LABEL_W + sc.scrollLeft) / CELL), r = Math.floor((y - HEAD_H + sc.scrollTop) / ROW_H)
    return r >= 0 && r < rows.length && c >= 0 && c < cols.length ? { x: e.clientX, y: e.clientY, p: r, a: c } : null
  }
  const tipMask = tip && cells[tip.p] && cols[tip.a] ? cells[tip.p].get(cols[tip.a].i) ?? 0 : 0
  return (
    <div className="matrix-page">
      <div className="matrix-bar">
        <div><span className="kicker">{t('nav.tools')}</span><h1>{t('page.matrix')}</h1></div>
        <input className="k-input" type="search" placeholder={t('filter.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('filter.search')} />
        <Select label={t('tbl.category')} value={cat} onChange={setCat} options={[{ value: 'all', label: t('filter.all') }, ...idx.categories.map((c) => ({ value: c, label: category(c) }))]} />
        <Segmented label={t('tbl.name')} value={sort} onChange={setSort} options={[{ value: 'count', label: t('tbl.primitives') }, { value: 'name', label: t('tbl.name') }, { value: 'category', label: t('tbl.category') }]} />
        <Switch checked={nonprod} onChange={setNonprod} label={t('filter.nonprod')} />
        <a className="btn sm" href={href(lang, 'flow')}>{t('page.flow')} →</a>
        <EvidenceLegend compact kinds={['onchain', 'source', 'dep', 'path', 'claim']} />
      </div>
      <div className="matrix-scroll" ref={scroller}
        onMouseMove={(e) => { const l = locate(e); setTip((old) => (l && old && l.p === old.p && l.a === old.a ? { ...old, x: l.x, y: l.y } : l)) }}
        onMouseLeave={() => setTip(null)}
        onClick={(e) => { const l = locate(e); if (l) navigate(href(lang, 'project', rows[l.p].id)) }}>
        <div style={{ position: 'relative', width: W, height: H, minHeight: '100%' }}>
          <canvas ref={canvas} />
          <div style={{ position: 'absolute', inset: 0, top: HEAD_H, pointerEvents: 'none' }}>
            <div className="matrix-logos" ref={logoColumn} style={{ gridAutoRows: ROW_H }}>{logos}</div>
          </div>
        </div>
      </div>
      {tip && rows[tip.p] && cols[tip.a] && (
        <div className="tooltip glass" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          <strong><ProjectName id={rows[tip.p].id} name={rows[tip.p].name} /></strong>
          <span>{cols[tip.a].a.name} <span className="faint">· {family(cols[tip.a].a.family)}</span></span>
          {tipMask ? <EvidenceChips mask={tipMask} /> : <span className="faint">—</span>}
        </div>
      )}
    </div>
  )
}
