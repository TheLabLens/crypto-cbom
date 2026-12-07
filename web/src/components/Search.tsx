import { Command } from 'cmdk'
import { useEffect, useState } from 'react'
import { loadIndexed, loadLibs, type Indexed, type Library } from '../data'
import { useT } from '../i18n'
import { ALL_PAGES } from '../nav'
import { href, navigate } from '../router'
import { useStore } from '../store'

/** ⌘K command palette over pages, projects, primitives and libraries (cmdk). */
export function SearchPalette() {
  const open = useStore((s) => s.searchOpen)
  const setOpen = useStore((s) => s.setSearchOpen)
  const { t, lang, category, family } = useT()
  const [data, setData] = useState<{ idx: Indexed; libs: Library[] }>()
  const [q, setQ] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!useStore.getState().searchOpen) }
      if (e.key === '/' && !(e.target as HTMLElement).closest('input, textarea, [contenteditable]')) { e.preventDefault(); setOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])
  useEffect(() => {
    if (open && !data) Promise.all([loadIndexed(), loadLibs()]).then(([idx, libs]) => setData({ idx, libs }))
    if (open) setQ('')
  }, [open, data])

  const go = (url: string) => { setOpen(false); navigate(url) }
  const libs = data ? data.libs.filter((l) => l.projects.length).sort((a, b) => b.projects.length - a.projects.length) : []
  const showLibs = q.trim().length >= 2
  return (
    <Command.Dialog open={open} onOpenChange={setOpen} label={t('nav.search')} className="cmdk" overlayClassName="cmdk-veil"
      filter={(value, search) => (value.toLowerCase().includes(search.toLowerCase()) ? (value.toLowerCase().startsWith(search.toLowerCase()) ? 1 : 0.6) : 0)}>
      <div className="cmdk-input-wrap">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
        <Command.Input value={q} onValueChange={setQ} placeholder={t('nav.searchHint')} />
        <kbd>esc</kbd>
      </div>
      <Command.List className="cmdk-list">
        <Command.Empty className="cmdk-empty">{data ? t('common.noResults') : t('common.loading')}</Command.Empty>
        <Command.Group heading={t('nav.pages')}>
          {ALL_PAGES.map((pg) => (
            <Command.Item key={pg.key} value={`${t(pg.title)} ${pg.key}`} onSelect={() => go(href(lang, pg.page, pg.id))}>
              <span className="cmdk-kind">{t('kind.page')}</span><span>{t(pg.title)}</span><span className="cmdk-sub">{t(pg.desc)}</span>
            </Command.Item>
          ))}
        </Command.Group>
        {data && (
          <Command.Group heading={t('nav.entities')}>
            {data.idx.summary.projects.map((p) => (
              <Command.Item key={`p${p.id}`} value={`${p.name} ${p.id}`} onSelect={() => go(href(lang, 'project', p.id))}>
                <span className="cmdk-kind">{t('kind.project')}</span><span>{p.name}</span><span className="cmdk-sub">{category(p.category)}</span>
              </Command.Item>
            ))}
            {data.idx.summary.algorithms.filter((a) => a.projects).map((a) => (
              <Command.Item key={`a${a.id}`} value={`${a.name} ${a.id}`} onSelect={() => go(href(lang, 'primitive', a.id))}>
                <span className="cmdk-kind">{t('kind.primitive')}</span><span>{a.name}</span><span className="cmdk-sub">{family(a.family)}</span>
              </Command.Item>
            ))}
            {showLibs && libs.map((l) => (
              <Command.Item key={`l${l.id}`} value={`${l.name} ${l.id}`} onSelect={() => go(href(lang, 'library', l.id))}>
                <span className="cmdk-kind">{t('kind.library')}</span><span>{l.name}</span><span className="cmdk-sub">{l.eco}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  )
}
