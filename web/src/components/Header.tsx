import * as RSwitch from '@radix-ui/react-switch'
import { libName, type ProjectSummary } from '../data'
import { useT } from '../i18n'
import { GROUPS } from '../nav'
import { href, navigate, useRoute } from '../router'
import { useStore } from '../store'
import { Icon } from './Icons'

export function Brand() {
  const { lang } = useT()
  return (
    <a className="brand" href={href(lang)} aria-label="crypto-cbom" title="crypto-cbom">
      <img src="./logo.svg" alt="" width={22} height={22} /><span>crypto-cbom</span>
    </a>
  )
}

export function Preferences({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useT()
  const { setLang, toggleTheme, theme } = useStore()
  const switchLang = () => {
    const next = lang === 'zh' ? 'en' : 'zh'
    setLang(next)
    navigate(location.hash.replace(/^#\/(zh|en)/, `#/${next}`), true)
  }
  return (
    <div className="preferences">
      <button className="nav-button language" onClick={switchLang} aria-label={t('nav.lang')} title={t('nav.lang')}>
        {compact ? t('nav.lang') : <><span className={lang === 'zh' ? 'accent' : ''}>中</span> / <span className={lang === 'en' ? 'accent' : ''}>EN</span></>}
      </button>
      <button className="nav-button" onClick={toggleTheme} aria-label={t('nav.theme')} title={t('nav.theme')}>
        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      </button>
    </div>
  )
}

export function ModeSwitch() {
  const { t } = useT()
  const { mode, setMode } = useStore()
  return (
    <label className="mode-switch" title={t(mode === 'plain' ? 'mode.plain.d' : 'mode.expert.d')}>
      <span className={mode === 'plain' ? 'on' : ''}>{t('mode.plain')}</span>
      <RSwitch.Root className="k-switch" checked={mode === 'expert'} aria-label={t('mode.label')}
        onCheckedChange={v => setMode(v ? 'expert' : 'plain')}>
        <RSwitch.Thumb className="k-switch-thumb" />
      </RSwitch.Root>
      <span className={mode === 'expert' ? 'on' : ''}>{t('mode.expert')}</span>
    </label>
  )
}

function Breadcrumb({ project }: { project?: ProjectSummary }) {
  const { page, query, id } = useRoute()
  const { t, category } = useT()
  const group = GROUPS.find(g => g.pages.some(p => p.page === page))
  const item = group?.pages.find(p => p.page === page)
  let parent = group && t(group.key)
  let label = t(item?.title ?? `page.${page}`)
  if (page === 'chains') {
    parent = label
    label = (query.get('tab') ?? query.get('type')) === 'L2' ? 'L2' : 'L1'
  } else if (page === 'project' || page === 'primitive' || page === 'library') {
    parent = t(`kind.${page}`)
    label = page === 'library' ? libName(id) : project?.name ?? id
  } else if (page === 'type') {
    parent = t('kind.category')
    label = category(id)
  } else if (label === `page.${page}`) label = t('page.home')
  return (
    <div className="breadcrumb">
      {parent && <><span>{parent}</span><span aria-hidden="true">/</span></>}
      <strong className="ellipsis" title={label}>{label}</strong>
    </div>
  )
}

export function TopBar({ desktop, onOpen, project }: { desktop: boolean; onOpen: () => void; project?: ProjectSummary }) {
  const { t } = useT()
  const setSearchOpen = useStore(s => s.setSearchOpen)
  const isMac = navigator.platform.toLowerCase().includes('mac')
  return (
    <header className="header topbar">
      {desktop ? <Breadcrumb project={project} /> : <>
        <button className="nav-button" onClick={onOpen} aria-label={t('nav.menu')} aria-haspopup="dialog" aria-controls="nav-drawer">
          <Icon name="menu" size={22} />
        </button>
        <Brand />
      </>}
      <div className="topbar-tools">
        <button className="tool-btn search-btn" aria-label={t('nav.search')} onClick={() => setSearchOpen(true)}>
          <Icon name="search" size={15} />
          {desktop && <><span>{t('nav.search')}</span><kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd></>}
        </button>
        {desktop ? <ModeSwitch /> : <Preferences compact />}
      </div>
    </header>
  )
}
