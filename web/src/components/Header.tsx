import * as NM from '@radix-ui/react-navigation-menu'
import { useT } from '../i18n'
import { GROUPS } from '../nav'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'

export function Header() {
  const route = useRoute()
  const { t, lang } = useT()
  const { setLang, toggleTheme, setSearchOpen, theme } = useStore()
  const isMac = navigator.platform.toLowerCase().includes('mac')
  const switchLang = () => {
    const next = lang === 'zh' ? 'en' : 'zh'
    setLang(next)
    navigate(location.hash.replace(/^#\/(zh|en)/, `#/${next}`), true)
  }
  const active = (page: string, id?: string) => route.page === page && (!id || route.id === id)
  return (
    <header className="header">
      <a className="brand" href={href(lang)}>
        <img src="./logo.svg" alt="" width={22} height={22} /><span>crypto-cbom</span>
      </a>
      <NM.Root className="nm" delayDuration={80}>
        <NM.List className="nm-list">
          {GROUPS.map((g) => (
            <NM.Item key={g.key} value={g.key}>
              <NM.Trigger className={`nm-trigger${g.pages.some((pg) => active(pg.page, pg.id)) ? ' on' : ''}`}>
                {t(g.key)}<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
              </NM.Trigger>
              <NM.Content className="nm-content">
                <ul className="nm-grid">
                  {g.pages.map((pg) => (
                    <li key={pg.key}>
                      <NM.Link asChild active={active(pg.page, pg.id)}>
                        <a className="nm-link" href={href(lang, pg.page, pg.id)}>
                          <span className="nm-title">{t(pg.title)}</span>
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
        <button className="tool-btn search-btn" onClick={() => setSearchOpen(true)}>
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
          <span className="search-text">{t('nav.search')}</span><kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
        </button>
        <button className="tool-btn" onClick={switchLang}>{t('nav.lang')}</button>
        <button className="tool-btn icon" onClick={toggleTheme} aria-label={t('nav.theme')} title={t('nav.theme')}>
          {theme === 'dark'
            ? <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" fill="currentColor" /><g stroke="currentColor" strokeWidth="1.3">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="8" y1="1.2" x2="8" y2="3" transform={`rotate(${a} 8 8)`} />)}</g></svg>
            : <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M12.8 10.4A5.6 5.6 0 0 1 5.6 3.2a5.6 5.6 0 1 0 7.2 7.2z" fill="currentColor" /></svg>}
        </button>
      </div>
    </header>
  )
}
