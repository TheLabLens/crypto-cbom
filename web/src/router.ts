import { useSyncExternalStore } from 'react'
import type { Lang } from './i18n'

export interface Route { lang: Lang; page: string; id: string; query: URLSearchParams }

function parse(): Route {
  const raw = location.hash.replace(/^#\/?/, '')
  const [path, qs = ''] = raw.split('?')
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
  let lang: Lang | null = null
  if (parts[0] === 'zh' || parts[0] === 'en') lang = parts.shift() as Lang
  const page = parts[0] ?? ''
  const id = parts.slice(1).join('/')
  const query = new URLSearchParams(qs)
  // Resolve aliases before notifying subscribers. An intermediate route would
  // reset the page scroll after the glossary has already located its row.
  if (lang && (page === 'guide' || page === 'glossary' ||
      (page === 'method' && query.has('term') && query.get('tab') !== 'glossary'))) {
    const tab = page === 'guide' ? 'guide' : 'glossary'
    query.delete('tab')
    if (tab === 'guide') query.delete('term')
    if (page === 'glossary' && id) query.set('term', id)
    const params = { tab, ...Object.fromEntries(query) }
    history.replaceState(null, '', href(lang, 'method', '', params))
    return { lang, page: 'method', id: '', query: new URLSearchParams(params) }
  }
  if (lang && (page === 'ecosystems' || page === 'ecosystem')) {
    const target = page === 'ecosystems' ? 'directory' : 'type'
    history.replaceState(null, '', href(lang, target, id, query.size ? Object.fromEntries(query) : undefined))
    return { lang, page: target, id, query }
  }
  return { lang: lang ?? 'zh', page, id, query }
}

let current = parse()
const listeners = new Set<() => void>()
window.addEventListener('hashchange', () => {
  current = parse()
  listeners.forEach((l) => l())
})

export function useRoute(): Route {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, () => current)
}

export function href(lang: Lang, page = '', id = '', query?: Record<string, string>) {
  const q = query ? '?' + new URLSearchParams(query).toString() : ''
  const tail = id ? '/' + id.split('/').map(encodeURIComponent).join('/') : ''
  return `#/${lang}${page ? '/' + page : ''}${tail}${q}`
}

/** Link to one glossary term. The selection lives in the query, so moving between terms keeps the glossary page mounted (design §5.4). */
export function termHref(lang: Lang, id: string) {
  return href(lang, 'method', '', { tab: 'glossary', term: id })
}

export function navigate(to: string, replace = false) {
  if (replace) history.replaceState(null, '', to)
  else history.pushState(null, '', to)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
