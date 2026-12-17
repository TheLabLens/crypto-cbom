// Master–detail layout (design §3.6): a sticky list pane and a detail pane; below 860 px the detail opens under its row.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useMedia } from './ui'

export function SplitView({ toolbar, rows, groupLabel, selected, detail, empty }: {
  /** Above the list (search box). */
  toolbar?: ReactNode
  /** List rows, already rendered as links or buttons. */
  rows: { key: string; node: ReactNode; group?: string }[]
  groupLabel?: (g: string) => ReactNode
  selected: string | null
  /** Detail of `selected`. */
  detail: ReactNode
  empty?: ReactNode
}) {
  const phone = useMedia('(max-width: 859px)')
  const pane = useRef<HTMLDivElement>(null)
  // Set by a tap inside the list, so the selection effect knows not to move the page.
  const fromTap = useRef(false)
  // Phones: where the tapped row sat on screen, so it can be put back if a detail above it closes.
  const anchor = useRef<{ key: string; top: number } | null>(null)
  const [collapsed, setCollapsed] = useState<string | null>(null)
  useLayoutEffect(() => {
    const a = anchor.current
    anchor.current = null
    if (!a || a.key !== selected || !pane.current) return
    const row = [...pane.current.querySelectorAll<HTMLElement>('.split-row')].find((r) => r.dataset.key === a.key)
    const shift = row ? row.getBoundingClientRect().top - a.top : 0
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: 'instant' })
  }, [selected])
  useEffect(() => {
    const tapped = fromTap.current
    fromTap.current = false
    setCollapsed(null)
    const el = pane.current
    if (!el || selected == null) return
    const row = [...el.querySelectorAll<HTMLElement>('.split-row')].find((r) => r.dataset.key === selected)
    if (!row) return
    if (!phone) {
      // Scroll the pane only; scrollIntoView could move the page as well.
      const top = row.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop
      if (top < el.scrollTop || top + row.offsetHeight > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, top - el.clientHeight / 3)
      return
    }
    if (tapped) return
    const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 60
    window.scrollTo({ top: row.getBoundingClientRect().top + window.scrollY - headerH - 8 })
    row.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true })
    // `phone` is read for the current layout only; a resize does not re-run the selection behaviour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected])
  const onRowClick = (key: string) => (e: MouseEvent) => {
    if (phone && key === selected) {
      // Tapping the open row folds its detail and keeps the URL.
      e.preventDefault()
      e.stopPropagation()
      setCollapsed((c) => (c === key ? null : key))
      return
    }
    fromTap.current = true
    if (phone) anchor.current = { key, top: (e.currentTarget as HTMLElement).getBoundingClientRect().top }
  }
  let group: string | undefined
  return (
    <div className="split">
      {toolbar && <div className="split-toolbar">{toolbar}</div>}
      <div className="split-grid">
        <div className="split-list" ref={pane}>
          {!rows.length && empty}
          {rows.map((r) => {
            const head = r.group !== undefined && r.group !== group ? r.group : undefined
            group = r.group
            const open = r.key === selected
            return (
              <Fragment key={r.key}>
                {head !== undefined && <div className="split-group">{groupLabel ? groupLabel(head) : head}</div>}
                <div className={`split-row${open ? ' selected' : ''}`} data-key={r.key} onClickCapture={onRowClick(r.key)}>{r.node}</div>
                {phone && open && collapsed !== r.key && <div className="split-detail">{detail}</div>}
              </Fragment>
            )
          })}
        </div>
        {!phone && <div className="split-detail">{detail}</div>}
      </div>
    </div>
  )
}
