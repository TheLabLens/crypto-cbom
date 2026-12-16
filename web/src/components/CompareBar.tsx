import * as RCheckbox from '@radix-ui/react-checkbox'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useT } from '../i18n'
import { MAX_COMPARE } from '../lib/compare'
import { href, navigate } from '../router'

/** Selection for the compare view (component state, not URL); a fifth tick is refused with a hint. */
export function useCompareSelection() {
  const [ids, setIds] = useState<string[]>([])
  const [refused, setRefused] = useState(false)
  const toggle = (id: string, on: boolean) => {
    if (!on) { setIds((s) => s.filter((x) => x !== id)); setRefused(false); return }
    if (ids.includes(id)) return
    if (ids.length >= MAX_COMPARE) { setRefused(true); return }
    setRefused(false)
    setIds([...ids, id])
  }
  return { ids, refused, toggle, clear: () => { setIds([]); setRefused(false) } }
}

export function CompareCheck({ id, name, sel, className }: { id: string; name: string; sel: ReturnType<typeof useCompareSelection>; className?: string }) {
  const { t } = useT()
  return (
    <RCheckbox.Root className={`k-check-box${className ? ` ${className}` : ''}`} checked={sel.ids.includes(id)}
      onCheckedChange={(v) => sel.toggle(id, v === true)} aria-label={t('cmp.select', { name })} data-testid="pcard-check">
      <RCheckbox.Indicator className="k-check-ind">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.2l2.4 2.4 4.6-5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
      </RCheckbox.Indicator>
    </RCheckbox.Root>
  )
}

/** Floating bar shown while at least one project is selected. */
export function CompareBar({ sel }: { sel: ReturnType<typeof useCompareSelection> }) {
  const { t, lang } = useT()
  const n = sel.ids.length
  const ok = n >= 2 && n <= MAX_COMPARE
  return (
    <AnimatePresence>
      {n > 0 && (
        <motion.div className="compare-bar" role="region" aria-label={t('page.compare')}
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }} transition={{ duration: 0.22 }}>
          <span className="small muted" aria-live="polite">{sel.refused ? t('cmp.max') : t('cmp.hint')}</span>
          <button type="button" className="btn primary" data-testid="compare-button" disabled={!ok}
            onClick={() => navigate(href(lang, 'compare', '', { ids: sel.ids.join(',') }))}>{t('cmp.button', { n })}</button>
          <button type="button" className="btn" onClick={sel.clear}>{t('cmp.clear')}</button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
