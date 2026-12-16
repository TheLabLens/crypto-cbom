import { useEffect, useState } from 'react'
import { useT } from '../i18n'

/** Sticky in-page navigator; the section in view is marked aria-current (design §6.3). */
export function SectionNav({ items }: { items: { id: string; label: string }[] }) {
  const { t } = useT()
  const [current, setCurrent] = useState(items[0]?.id)
  const key = items.map((i) => i.id).join(',')
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id)
    }, { rootMargin: '-40% 0px -55% 0px' })
    for (const it of items) { const el = document.getElementById(it.id); if (el) io.observe(el) }
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const go = (id: string) => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }
  return (
    <nav className="section-nav" aria-label={t('rc.nav')}>
      {items.map((it, i) => (
        <button key={it.id} type="button" className="section-chip" aria-current={current === it.id ? 'true' : undefined} onClick={() => go(it.id)}>
          <span className="mono faint">{String(i + 1).padStart(2, '0')}</span> {it.label}
        </button>
      ))}
    </nav>
  )
}
