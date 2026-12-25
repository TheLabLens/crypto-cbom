import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'

export function SectionNav({ items }: { items: { id: string; label: string; number: string }[] }) {
  const { t } = useT()
  const nav = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState(items[0]?.id)
  const ids = items.map((item) => item.id).join(',')
  useEffect(() => {
    const sections = ids.split(',').map((id) => document.getElementById(id)).filter((el) => el != null)
    if (!sections.length) return
    const descending = sections.slice().reverse()
    let frame = 0
    // Use the same offset as scrollIntoView, including the compact navigation bar.
    const update = () => {
      frame = 0
      const top = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 12
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const active = atEnd ? sections.at(-1) : descending.find((s) => s.getBoundingClientRect().top <= top)
      setCurrent((active ?? sections[0]).id)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    const resize = new ResizeObserver(schedule)
    sections.forEach((section) => resize.observe(section))
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [ids])

  useEffect(() => {
    const el = nav.current
    const button = el?.querySelector<HTMLElement>('[aria-current]')
    if (!el || !button) return
    // Scroll only the TOC itself. scrollIntoView here would also move the report.
    if (el.scrollWidth > el.clientWidth) el.scrollLeft = button.offsetLeft + (button.offsetWidth - el.clientWidth) / 2
    if (el.scrollHeight > el.clientHeight) el.scrollTop = button.offsetTop + (button.offsetHeight - el.clientHeight) / 2
  }, [current])

  const go = (id: string) => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <nav ref={nav} className="section-nav" aria-label={t('rc.nav')}>
      <strong>{t('rc.nav')}</strong>
      {items.map((it) => (
        <button key={it.id} type="button" className="section-chip" aria-controls={it.id}
          aria-current={current === it.id ? 'true' : undefined} onClick={() => go(it.id)}>
          <span className="mono">{it.number}</span> {it.label}
        </button>
      ))}
    </nav>
  )
}
