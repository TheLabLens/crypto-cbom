import * as NM from '@radix-ui/react-navigation-menu'
import * as RSwitch from '@radix-ui/react-switch'
import { useEffect, useRef, useState } from 'react'
import { loadIndexed } from '../data'
import { Icon } from './Icons'
import { GccLogo } from './GccLogo'
import { useT } from '../i18n'
import { activePage, DIRECT, GROUPS, NAV_LABELS, REPO } from '../nav'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'

export function Header() {
  const route = useRoute()
  const { t, lang } = useT()
  const { setLang, toggleTheme, setSearchOpen, theme, mode, setMode } = useStore()
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const [project, setProject] = useState<{ id: string; category: string }>()
  useEffect(() => {
    if (route.page !== 'project') return
    let live = true
    loadIndexed().then((idx) => { if (live) setProject(idx.projectById.get(route.id)) }, () => {})
    return () => { live = false }
  }, [route.page, route.id])
  const projectCategory = project?.id === route.id ? project.category : undefined
  const current = activePage(route.page, route.page === 'type' ? route.id : projectCategory)

  // Keep the selected link in view after navigation, language changes and resizing.
  const list = useRef<HTMLUListElement>(null)
  const [atEnd, setAtEnd] = useState(false)
  useEffect(() => {
    const el = list.current
    if (!el) return
    const check = () => setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
    const ro = new ResizeObserver(() => {
      check()
      if (el.scrollWidth <= el.clientWidth) return
      const active = el.querySelector<HTMLElement>('.nm-trigger.on')
      el.scrollTo({ left: active ? active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2 : 0 })
    })
    ro.observe(el)
    el.addEventListener('scroll', check, { passive: true })
    return () => { el.removeEventListener('scroll', check); ro.disconnect() }
  }, [current, lang])

  const switchLang = () => {
    const next = lang === 'zh' ? 'en' : 'zh'
    setLang(next)
    navigate(location.hash.replace(/^#\/(zh|en)/, `#/${next}`), true)
  }
  return (
    <header className="header">
      <div className="header-brand">
        <a className="brand" aria-current={!route.page ? 'page' : undefined} href={href(lang)}>
          <img src="./logo.svg" alt="" width={22} height={22} /><span>crypto-cbom</span>
        </a>
        <a className="brand-credit" aria-label="by GCC" href="https://www.gccofficial.org/" target="_blank" rel="noopener noreferrer">
          by <GccLogo height={13} />
        </a>
      </div>
      <NM.Root className="nm" aria-label={t('nav.main')} delayDuration={100} skipDelayDuration={0}>
        <NM.List ref={list} className={`nm-list${atEnd ? ' at-end' : ''}`}>
          {DIRECT.map((pg) => (
            <NM.Item key={pg.key}>
              <NM.Link asChild active={current === pg.page}>
                <a className={`nm-trigger${current === pg.page ? ' on' : ''}`} href={href(lang, pg.page)}>{t(NAV_LABELS[pg.page] ?? pg.title)}</a>
              </NM.Link>
            </NM.Item>
          ))}
          {GROUPS.map((g) => (
            <NM.Item key={g.key} value={g.key}>
              <NM.Trigger className={`nm-trigger${g.pages.some((pg) => pg.page === current) ? ' on' : ''}`}>
                <span className="nm-full">{t(g.key)}</span>
                <span className="nm-short">{t(`${g.key}.short`)}</span>
                <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
              </NM.Trigger>
              <NM.Content className="nm-content">
                <ul className="nm-grid">
                  {g.pages.map((pg) => (
                    <li key={pg.key}>
                      <NM.Link asChild active={current === pg.page}>
                        <a className="nm-link" href={href(lang, pg.page)}>
                          <Icon name={pg.icon} />
                          <span className="nm-title">{t(NAV_LABELS[pg.icon] ?? pg.title)}</span>
                          <span className="nm-desc">{t(pg.desc)}</span>
                        </a>
                      </NM.Link>
                    </li>
                  ))}
                </ul>
              </NM.Content>
            </NM.Item>
          ))}
          <NM.Indicator className="nm-indicator"><span className="nm-arrow" /></NM.Indicator>
        </NM.List>
        <div className="nm-viewport-wrap"><NM.Viewport className="nm-viewport" /></div>
      </NM.Root>
      <div className="header-tools">
        <button className="tool-btn search-btn" aria-label={t('nav.search')} onClick={() => setSearchOpen(true)}>
          <Icon name="search" size={15} />
          <span className="search-text">{t('nav.search')}</span><kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <label className="mode-switch" title={t(mode === 'plain' ? 'mode.plain.d' : 'mode.expert.d')}>
          <span className="mode-current">{t(mode === 'plain' ? 'mode.plain' : 'mode.expert')}</span>
          <span className={`mode-side${mode === 'plain' ? ' on' : ''}`}>{t('mode.plain')}</span>
          <RSwitch.Root className="k-switch" checked={mode === 'expert'} aria-label={t('mode.label')}
            onCheckedChange={(v) => setMode(v ? 'expert' : 'plain')}>
            <RSwitch.Thumb className="k-switch-thumb" />
          </RSwitch.Root>
          <span className={`mode-side${mode === 'expert' ? ' on' : ''}`}>{t('mode.expert')}</span>
        </label>
        <button className="tool-btn" onClick={switchLang}>{t('nav.lang')}</button>
        <a className="tool-btn icon" href={REPO} target="_blank" rel="noopener noreferrer"
          aria-label={t('nav.github')} title={t('nav.github')}>
          <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.4 7.4 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
        </a>
        <button className="tool-btn icon" onClick={toggleTheme} aria-label={t('nav.theme')} title={t('nav.theme')}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
        </button>
      </div>
    </header>
  )
}
