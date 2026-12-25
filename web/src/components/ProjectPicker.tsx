import { ProjectName } from './ProjectLogo'
import { Command } from 'cmdk'
import { useEffect, useId, useRef, useState } from 'react'
import type { Indexed } from '../data'
import { useT } from '../i18n'

/** Button that opens an inline cmdk list of projects (design §7.3). Escape, a click outside or a choice closes it
 *  and returns focus to the button; projects in `disabled` are listed but cannot be chosen. */
export function ProjectPicker({ idx, label, onPick, disabled = [], off }: {
  idx: Indexed; label: string; onPick: (id: string) => void; disabled?: string[]; off?: boolean
}) {
  const { t, category } = useT()
  const [open, setOpen] = useState(false)
  const id = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const close = () => { setOpen(false); toggle.current?.focus() }
  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => input.current?.focus())
    const onDown = (e: PointerEvent) => {
      const n = e.target as Node
      if (!panel.current?.contains(n) && !toggle.current?.contains(n)) close()
    }
    document.addEventListener('pointerdown', onDown)
    return () => { cancelAnimationFrame(raf); document.removeEventListener('pointerdown', onDown) }
  }, [open])
  const projects = [...idx.summary.projects].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <span className="picker">
      <button ref={toggle} type="button" className="btn" aria-expanded={open} aria-controls={id} disabled={off} onClick={() => (open ? close() : setOpen(true))}>
        <span aria-hidden="true">＋</span> {label}
      </button>
      {open && (
        <div ref={panel} id={id} className="picker-panel" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
          <Command label={label}>
            <Command.Input ref={input} className="k-input picker-input" placeholder={t('cmp.search')} />
            <Command.List className="picker-list">
              <Command.Empty className="cmdk-empty">{t('common.noResults')}</Command.Empty>
              {projects.map((p) => {
                const used = disabled.includes(p.id)
                return (
                  <Command.Item key={p.id} value={`${p.name} ${p.id}`} disabled={used} aria-disabled={used || undefined}
                    onSelect={() => { if (used) return; onPick(p.id); close() }}>
                    <ProjectName id={p.id} name={p.name} /><span className="cmdk-sub">{category(p.category)}{used ? ` · ${t('cmp.selected')}` : ''}</span>
                  </Command.Item>
                )
              })}
            </Command.List>
          </Command>
        </div>
      )}
    </span>
  )
}
