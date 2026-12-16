import { useEffect, useRef, useState } from 'react'
import { CopyButton } from './CopyButton'

/** Code with a copy button; a right-edge fade marks blocks that scroll sideways until scrolled to the end. */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const pre = useRef<HTMLPreElement>(null)
  const [scrolls, setScrolls] = useState(false)
  const [atEnd, setAtEnd] = useState(false)
  useEffect(() => {
    const el = pre.current
    if (!el) return
    const check = () => {
      setScrolls(el.scrollWidth > el.clientWidth + 1)
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
    }
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => { ro.disconnect(); el.removeEventListener('scroll', check) }
  }, [code])
  return (
    <div className={`code-wrap${scrolls ? ' scrolls' : ''}${atEnd ? ' at-end' : ''}`}>
      <pre ref={pre} className="code-block" tabIndex={0} aria-label={label}><code>{code}</code></pre>
      <CopyButton text={code} selectTarget={() => pre.current} />
    </div>
  )
}
