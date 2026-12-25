import { Fragment, useEffect, useRef, useState, type ReactElement } from 'react'
import type { ProjectSummary } from '../data'
import { useT } from '../i18n'
import { activePage, GROUPS, REPO, TWITTER_URL } from '../nav'
import { href, useRoute } from '../router'
import { GccEmblem, GccLogo } from './GccLogo'
import { Brand, ModeSwitch, Preferences } from './Header'
import { Icon, SocialIcon } from './Icons'
import { Tip } from './kit'
import { ProjectLogo } from './ProjectLogo'

const SOCIALS = [
  { name: 'twitter', label: 'Twitter / X', url: TWITTER_URL },
  { name: 'github', label: 'GitHub', url: REPO },
] as const
const external = { target: '_blank', rel: 'noopener noreferrer' }

function SidebarFooter({ compact }: { compact: boolean }) {
  const { t } = useT()
  const support = t('nav.support')
  return (
    <div className="sidebar-footer">
      <a className="sidebar-gcc" href="https://www.gccofficial.org/" {...external} title="GCC" aria-label={`GCC · ${support}`}>
        {compact ? <GccEmblem /> : <><span>{support}</span><GccLogo height={28} /></>}
      </a>
      <div className="sidebar-links">
        {SOCIALS.map(({ name, url, label }) => url
          ? <a key={name} className="nav-button" href={url} {...external} title={label} aria-label={label}><SocialIcon name={name} /></a>
          : <span key={name} className="nav-button" role="link" aria-disabled="true" title={t('nav.twitterPending')} aria-label={label}><SocialIcon name={name} /></span>
        )}
        <a className="sidebar-utility" href={`${REPO}/releases`} {...external} title={t('common.download')} aria-label={t('common.download')}>
          {compact ? <Icon name="export" /> : t('use.download')}
        </a>
        <a className="sidebar-utility" href={`${REPO}/blob/main/NOTICE`} {...external} title="NOTICE" aria-label="NOTICE">
          {compact ? <Icon name="notice" /> : 'NOTICE'}
        </a>
      </div>
    </div>
  )
}

function readRecent(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem('cbom.recent') ?? '[]')
    if (Array.isArray(ids)) return ids.filter(id => typeof id === 'string').slice(0, 3)
  } catch { /* Storage may be unavailable. */ }
  return []
}

function useRecent(id?: string) {
  const [ids, setIds] = useState(readRecent)
  useEffect(() => {
    if (!id || id === ids[0]) return
    const next = [id, ...ids.filter(other => other !== id)].slice(0, 3)
    setIds(next)
    try { localStorage.setItem('cbom.recent', JSON.stringify(next)) } catch { /* session only */ }
  }, [id, ids])
  return ids
}

function useCollapsed(desktop: boolean) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('cbom.sidebarCollapsed') === 'true' } catch { return false }
  })
  useEffect(() => {
    try { localStorage.setItem('cbom.sidebarCollapsed', String(collapsed)) } catch { /* session only */ }
  }, [collapsed])
  useEffect(() => {
    if (!desktop) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '[' || event.altKey || event.metaKey || event.ctrlKey || event.repeat || event.isComposing || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable],[role="textbox"],[role="dialog"]')) return
      event.preventDefault()
      setCollapsed(value => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [desktop])
  return { compact: desktop && collapsed, toggle: () => setCollapsed(!collapsed) }
}

interface SidebarProps {
  desktop: boolean
  open: boolean
  onClose: () => void
  project?: ProjectSummary
  projects?: ProjectSummary[]
}

export function Sidebar({ desktop, open, onClose, project, projects }: SidebarProps) {
  const { t, lang } = useT()
  const { page, id } = useRoute()
  const current = activePage(page, page === 'type' ? id : project?.category)
  const { compact, toggle } = useCollapsed(desktop)
  const recent = useRecent(project?.id).flatMap(key => projects?.find(p => p.id === key) ?? [])
  const drawer = useRef<HTMLDialogElement>(null)
  const nav = useRef<HTMLElement>(null)
  const action = desktop ? (compact ? 'expand' : 'collapse') : 'close'
  const actionLabel = action === 'close' ? t('common.close') : t(`nav.${action}`)
  const link = (key: string, label: string, child: ReactElement) => compact
    ? <Tip key={key} content={label} side="right">{child}</Tip>
    : <Fragment key={key}>{child}</Fragment>

  useEffect(() => {
    if (open) drawer.current?.showModal()
    else drawer.current?.close()
  }, [open])

  // Limit scrolling to the menu so selecting a destination never moves the report.
  useEffect(() => {
    const menu = nav.current
    if (!menu || (!desktop && !open)) return
    const active = menu.querySelector<HTMLElement>('[aria-current]')
    if (!active) return
    const reveal = () => {
      const top = active.getBoundingClientRect().top - menu.getBoundingClientRect().top
      if (top < 0 || top + active.offsetHeight > menu.clientHeight) menu.scrollTop += top - menu.clientHeight / 2
    }
    const observer = new ResizeObserver(reveal)
    observer.observe(menu)
    return () => observer.disconnect()
  }, [current, desktop, open, compact, recent.length])

  const sidebar = (
    <aside className={`sidebar${compact ? ' compact' : ''}`} onClick={e => {
      if (!desktop && e.target instanceof Element && e.target.closest('a')) onClose()
    }}>
      <div className="sidebar-head">
        <div className="sidebar-brand">
          <Brand />
          <button className="nav-button" aria-label={actionLabel} title={desktop ? `${actionLabel}  [` : actionLabel}
            aria-keyshortcuts={desktop ? '[' : 'Escape'} aria-expanded={desktop ? !compact : undefined}
            onClick={desktop ? toggle : onClose}>
            <Icon name={action} />
          </button>
        </div>
        {desktop ? <Preferences compact={compact} /> : <ModeSwitch />}
      </div>
      <nav className="sidebar-nav" ref={nav} aria-label={t('nav.main')}>
        {GROUPS.map(group => (
          <Fragment key={group.key}>
            <div className="sidebar-group" role="group" aria-label={t(group.key)}>
              {!compact && <h2>{t(group.key)}</h2>}
              {group.pages.map(item => {
                const label = t(item.title)
                const categories = item.categories
                const count = !compact && categories ? projects?.filter(p => categories.includes(p.category)).length : undefined
                return link(item.key, label,
                  <a className="sidebar-item" href={href(lang, item.page)} aria-label={label}
                    aria-current={current === item.page ? (page === current ? 'page' : 'location') : undefined}>
                    <Icon name={item.icon} size={15} />
                    {!compact && <><span className="ellipsis">{label}</span>{count != null && <span className="num">{count}</span>}</>}
                  </a>
                )
              })}
            </div>
            {group.key === 'nav.overview' && recent.length > 0 && (
              <div className="sidebar-group recent" role="group" aria-label={t('nav.recent')}>
                {!compact && <h2>{t('nav.recent')}</h2>}
                {recent.map(p => link(p.id, p.name,
                  <a className="sidebar-item" href={href(lang, 'project', p.id)} aria-label={p.name}>
                    <ProjectLogo id={p.id} name={p.name} size={16} />
                    {!compact && <span className="ellipsis">{p.name}</span>}
                  </a>
                ))}
              </div>
            )}
          </Fragment>
        ))}
      </nav>
      <SidebarFooter compact={compact} />
    </aside>
  )
  if (desktop) return sidebar
  return (
    <dialog className="nav-drawer" ref={drawer} id="nav-drawer" aria-label={t('nav.main')}
      onCancel={onClose} onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      {sidebar}
    </dialog>
  )
}
