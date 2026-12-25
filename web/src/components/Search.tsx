import { ProjectName } from './ProjectLogo'
import { Command } from 'cmdk'
import { useEffect, useMemo, useState } from 'react'
import { loadIndexed, loadLibs, type Indexed, type Library } from '../data'
import { AUDIENCES } from '../audiences'
import { useT } from '../i18n'
import { en } from '../i18n/en'
import { zh } from '../i18n/zh'
import { audienceValue, entityValues, paletteScore, paletteValues } from '../lib/paletteScore'
import { ALL_PAGES, SHORTCUTS } from '../nav'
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
  }, [open, data])
  useEffect(() => { if (!open) setQ('') }, [open])

  const go = (url: string) => { setOpen(false); navigate(url) }
  const dict = (lang === 'zh' ? zh : en) as Record<string, string>
  const pageValues = new Map(paletteValues(dict, ALL_PAGES).map((x) => [x.key, x.value]))
  const libs = useMemo(() => data ? [...data.libs].sort((a, b) => b.projects.length - a.projects.length) : [], [data])
  const ents = useMemo(() => data ? entityValues(data.idx.summary, libs) : null, [data, libs])
  const searching = !!q.trim()
  return (
    <Command.Dialog open={open} onOpenChange={setOpen} label={t('nav.search')} className="cmdk" overlayClassName="cmdk-veil"
      filter={paletteScore}>
      <div className="cmdk-input-wrap">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
        <Command.Input value={q} onValueChange={setQ} placeholder={t('nav.searchHint')} />
        <kbd>esc</kbd>
      </div>
      <Command.List className="cmdk-list">
        <Command.Empty className="cmdk-empty">{data ? t('common.noResults') : t('common.loading')}</Command.Empty>
        <Command.Group heading={t('nav.pages')}>
          {(searching ? ALL_PAGES : SHORTCUTS).map((pg) => (
            <Command.Item key={pg.key} value={pageValues.get(pg.key)!} onSelect={() => go(href(lang, pg.page, pg.id, pg.query))}>
              <span className="cmdk-kind">{t('kind.page')}</span><span>{t(pg.title)}</span><span className="cmdk-sub">{t(pg.desc, { n: data?.idx.summary.projects.length ?? '—' })}</span>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading={t('nav.paths')}>
          {AUDIENCES.map((a) => (
            <Command.Item key={`aud${a.id}`} value={audienceValue(dict, a.id)} onSelect={() => go(href(lang, 'for', a.id))}>
              <span className="cmdk-kind">{t('nav.paths')}</span><span>{t(`aud.${a.id}.title`)}</span><span className="cmdk-sub">{t(`aud.${a.id}.q`)}</span>
            </Command.Item>
          ))}
        </Command.Group>
        {data && ents && (
          <Command.Group heading={t('nav.entities')}>
            {data.idx.summary.projects.map((p, i) => (
              <Command.Item className="cmdk-project" key={`p${p.id}`} value={ents.projects[i].value} onSelect={() => go(href(lang, 'project', p.id))}>
                <ProjectName id={p.id} name={p.name} />
                <span className="cmdk-sub">{t('kind.project')} · {category(p.category)}</span>
              </Command.Item>
            ))}
            {data.idx.summary.algorithms.map((a, i) => (
              <Command.Item key={`a${a.id}`} value={ents.primitives[i].value} onSelect={() => go(href(lang, 'primitive', a.id))}>
                <span className="cmdk-kind">{t('kind.primitive')}</span><span>{a.name}</span><span className="cmdk-sub">{family(a.family)}</span>
              </Command.Item>
            ))}
            {searching && libs.map((l, i) => (
              <Command.Item key={`l${l.id}`} value={ents.libraries[i].value} onSelect={() => go(href(lang, 'library', l.id))}>
                <span className="cmdk-kind">{t('kind.library')}</span><span>{l.name}</span><span className="cmdk-sub">{l.eco}</span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  )
}
