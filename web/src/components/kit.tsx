// Styled wrappers around Radix UI primitives. Radix handles focus, keyboard and ARIA; we style.
import * as RSelect from '@radix-ui/react-select'
import * as RSwitch from '@radix-ui/react-switch'
import * as RToggle from '@radix-ui/react-toggle-group'
import * as RTabs from '@radix-ui/react-tabs'
import * as RTooltip from '@radix-ui/react-tooltip'
import * as RAccordion from '@radix-ui/react-accordion'
import type { ReactNode } from 'react'

export function Select<T extends string>({ value, onChange, options, label, width }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; width?: number
}) {
  return (
    <RSelect.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <RSelect.Trigger className="k-select" aria-label={label} style={{ minWidth: width }}>
        <span className="k-select-label">{label}</span>
        <RSelect.Value />
        <RSelect.Icon className="k-chevron">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content className="k-menu" position="popper" sideOffset={6}>
          <RSelect.Viewport>
            {options.map((o) => (
              <RSelect.Item key={o.value} value={o.value} className="k-menu-item">
                <RSelect.ItemText>{o.label}</RSelect.ItemText>
                <RSelect.ItemIndicator className="k-check">●</RSelect.ItemIndicator>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="k-switch-wrap">
      <RSwitch.Root className="k-switch" checked={checked} onCheckedChange={onChange}>
        <RSwitch.Thumb className="k-switch-thumb" />
      </RSwitch.Root>
      <span>{label}</span>
    </label>
  )
}

export function Chips<T extends string>({ value, onChange, options, label }: {
  value: T[]; onChange: (v: T[]) => void; options: { value: T; label: ReactNode; color?: string; title?: string }[]; label: string
}) {
  return (
    <RToggle.Root type="multiple" className="k-chips" value={value} onValueChange={(v) => onChange(v as T[])} aria-label={label}>
      {options.map((o) => (
        <RToggle.Item key={o.value} value={o.value} className="k-chip" title={o.title} style={{ ['--c' as string]: o.color ?? 'var(--accent)' }}>
          <span className="k-chip-dot" />{o.label}
        </RToggle.Item>
      ))}
    </RToggle.Root>
  )
}

export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string
}) {
  return (
    <RToggle.Root type="single" className="k-seg" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {options.map((o) => <RToggle.Item key={o.value} value={o.value} className="k-seg-item">{o.label}</RToggle.Item>)}
    </RToggle.Root>
  )
}

export function Tabs({ tabs, defaultValue }: { tabs: { value: string; label: ReactNode; content: ReactNode }[]; defaultValue?: string }) {
  return (
    <RTabs.Root className="k-tabs" defaultValue={defaultValue ?? tabs[0]?.value}>
      <RTabs.List className="k-tab-list">
        {tabs.map((t) => <RTabs.Trigger key={t.value} value={t.value} className="k-tab">{t.label}</RTabs.Trigger>)}
      </RTabs.List>
      {tabs.map((t) => <RTabs.Content key={t.value} value={t.value} className="k-tab-panel">{t.content}</RTabs.Content>)}
    </RTabs.Root>
  )
}

export function Tip({ content, children, side }: { content: ReactNode; children: ReactNode; side?: 'top' | 'right' }) {
  return (
    <RTooltip.Root delayDuration={150}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content className="k-tip" side={side} sideOffset={6}>{content}<RTooltip.Arrow className="k-tip-arrow" /></RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  )
}
export const TipProvider = RTooltip.Provider

export function Accordion({ items, defaultValue }: {
  items: { value: string; head: ReactNode; body: () => ReactNode; id?: string }[]; defaultValue?: string[]
}) {
  return (
    <RAccordion.Root type="multiple" className="k-acc" defaultValue={defaultValue}>
      {items.map((it) => (
        <RAccordion.Item key={it.value} value={it.value} className="k-acc-item" id={it.id}>
          <RAccordion.Header asChild>
            <div>
              <RAccordion.Trigger className="k-acc-trigger">
                {it.head}
                <svg className="k-acc-caret" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5l3.5 3.5L4 9.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
              </RAccordion.Trigger>
            </div>
          </RAccordion.Header>
          <RAccordion.Content className="k-acc-content"><div className="k-acc-inner">{it.body()}</div></RAccordion.Content>
        </RAccordion.Item>
      ))}
    </RAccordion.Root>
  )
}
