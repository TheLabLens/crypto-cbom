import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'

/** Copies `text`; falls back to execCommand, then asks for Ctrl+C with the code selected (design §13.1). */
export function CopyButton({ text, selectTarget, label }: { text: string; selectTarget?: () => HTMLElement | null; label?: string }) {
  const { t } = useT()
  const [state, setState] = useState<'idle' | 'done' | 'manual'>('idle')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const show = (s: 'done' | 'manual') => {
    setState(s)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), s === 'done' ? 1600 : 4000)
  }
  const fallback = () => {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    ta.remove()
    if (ok) return show('done')
    const el = selectTarget?.()
    if (el) {
      const range = document.createRange()
      range.selectNodeContents(el)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
    }
    show('manual')
  }
  const copy = () => {
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => show('done'), fallback)
    else fallback()
  }
  return (
    <button type="button" className={`copy-btn${state !== 'idle' ? ' on' : ''}`} data-testid="copy-button" aria-label={label ?? t('copy.label')} onClick={copy}>
      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M11 3.5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      <span aria-live="polite">{state === 'done' ? t('copy.done') : state === 'manual' ? t('copy.manual') : label ?? t('copy.label')}</span>
    </button>
  )
}
