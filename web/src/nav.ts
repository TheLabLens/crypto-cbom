import type { Key } from './i18n'
import type { IconName } from './components/Icons'
import type { PageId } from './routes'
import { SECTIONS } from './sections.ts'

export const REPO = 'https://github.com/TheLabLens/crypto-cbom'
export const TWITTER_URL = 'https://x.com/TheLabLens'
export type IntakeKind = 'project' | 'dependency' | 'security' | 'mapping'
/** Issue form for a lead with prefilled input and textarea fields (GitHub prefills those, not dropdowns). */
export const intakeUrlWith = (kind: IntakeKind, fields: Record<string, string>) =>
  `${REPO}/issues/new?template=intake-${kind}.yml${Object.entries(fields).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('')}`
/** Issue form for a lead; project_id pre-fills the form field of the same id (project, dependency, security forms). */
export const intakeUrl = (kind: IntakeKind, projectId?: string) => intakeUrlWith(kind, projectId ? { project_id: projectId } : {})
/** Open intake Issues, for following submitted leads. */
export const LEADS_URL = `${REPO}/issues?q=is%3Aissue+label%3Aintake`
export interface PageDef { key: string; page: PageId | ''; id?: string; query?: Record<string, string>; title: Key; desc: Key; keywords?: Key }
const KEYWORDS = new Set(['board', 'data', 'projects', 'compare', 'quantum', 'contribute', 'for', 'builders', 'ethereum', 'cex', 'funders', 'articles'])
const p = (key: PageId | 'home'): PageDef =>
  ({ key, page: key === 'home' ? '' : key, title: `page.${key}` as Key, desc: `page.${key}.d` as Key, keywords: KEYWORDS.has(key) ? `kw.${key}` as Key : undefined })

export const TRACKS = {
  chains: ['L1', 'L2'], wallets: ['Wallet'], bridges: ['Bridge'], defi: ['DeFi'], zk: ['ZK', 'Privacy'],
} satisfies Partial<Record<PageId, string[]>>
const NAV_LABELS: Partial<Record<PageId, Key>> = {
  board: 'nav.board', libraries: 'nav.libraries', atlas: 'nav.atlas', method: 'nav.method', for: 'nav.for',
  articles: 'nav.articles',
}
const menu = (key: (PageId | 'home') & IconName) => {
  const item = p(key)
  const categories = Object.hasOwn(TRACKS, key) ? TRACKS[key as keyof typeof TRACKS] : undefined
  return { ...item, icon: key, categories, title: key === 'home' ? item.title : NAV_LABELS[key] ?? item.title }
}
export const GROUPS = [
  { key: 'nav.overview', pages: [menu('home'), menu('board'), menu('articles')] },
  { key: 'nav.audiences', pages: [...SECTIONS.map(s => menu(s.page)), menu('for')] },
  { key: 'nav.tracks', pages: [menu('chains'), menu('wallets'), menu('bridges'), menu('defi'), menu('zk')] },
  { key: 'nav.crypto', pages: [menu('libraries'), menu('primitives')] },
  { key: 'nav.tools', pages: [menu('atlas'), menu('compare'), menu('matrix'), menu('applications'), menu('flow')] },
  { key: 'nav.docs', pages: [menu('data'), menu('method'), menu('contribute')] },
] as const

// Keep legacy pages and categories discoverable even when they have no sidebar link.
const categoryLink = (id: 'Infra' | 'CEX' | 'Custody'): PageDef =>
  ({ key: id, page: 'type', id, title: `nav.${id}`, desc: `type.${id}.short` })
export const SHORTCUTS: PageDef[] = GROUPS.flatMap(group => group.pages)
const methodTab = (tab: 'guide' | 'glossary'): PageDef =>
  ({ key: tab, page: 'method', query: { tab }, title: `page.${tab}`, desc: `page.${tab}.d` })
export const ALL_PAGES: PageDef[] = [
  ...SHORTCUTS, methodTab('guide'), methodTab('glossary'), p('directory'), p('projects'), p('scores'), p('single-points'),
  p('quantum'), p('ai-math'), p('lenses'), p('onchain'), categoryLink('Infra'), categoryLink('CEX'), categoryLink('Custody'),
]

export function activePage(page: string, category?: string) {
  if (page === 'type' || page === 'project') return Object.entries(TRACKS).find(([, cats]) => cats.includes(category ?? ''))?.[0]
  if (page === 'library' || page === 'single-points') return 'libraries'
  if (page === 'primitive') return 'primitives'
  if (page === 'guide' || page === 'glossary') return 'method'
  return page
}
