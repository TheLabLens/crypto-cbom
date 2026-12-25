import type { Key } from './i18n'
import type { IconName } from './components/Icons'
import type { PageId } from './routes'

export const REPO = 'https://github.com/TheLabLens/crypto-cbom'
export type IntakeKind = 'project' | 'dependency' | 'security' | 'mapping'
/** Issue form for a lead with prefilled input and textarea fields (GitHub prefills those, not dropdowns). */
export const intakeUrlWith = (kind: IntakeKind, fields: Record<string, string>) =>
  `${REPO}/issues/new?template=intake-${kind}.yml${Object.entries(fields).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('')}`
/** Issue form for a lead; project_id pre-fills the form field of the same id (project, dependency, security forms). */
export const intakeUrl = (kind: IntakeKind, projectId?: string) => intakeUrlWith(kind, projectId ? { project_id: projectId } : {})
/** Open intake Issues, for following submitted leads. */
export const LEADS_URL = `${REPO}/issues?q=is%3Aissue+label%3Aintake`
export interface PageDef { key: string; page: PageId | ''; id?: string; query?: Record<string, string>; title: Key; desc: Key; keywords?: Key }
const KEYWORDS = new Set(['board', 'data', 'projects', 'compare', 'quantum', 'contribute', 'for'])
const p = (key: PageId | 'home'): PageDef =>
  ({ key, page: key === 'home' ? '' : key, title: `page.${key}` as Key, desc: `page.${key}.d` as Key, keywords: KEYWORDS.has(key) ? `kw.${key}` as Key : undefined })

export const TRACKS = {
  chains: ['L1', 'L2'], wallets: ['Wallet'], bridges: ['Bridge'], defi: ['DeFi'], zk: ['ZK', 'Privacy'],
} satisfies Partial<Record<PageId, string[]>>
export const NAV_LABELS: Partial<Record<PageId, Key>> = {
  board: 'nav.board', libraries: 'nav.libraries', atlas: 'nav.atlas', method: 'nav.method',
}
const direct = (page: PageId) => ({ ...p(page), page })
export const DIRECT = [direct('board'), direct('chains'), direct('wallets'), direct('bridges'), direct('defi'), direct('zk')]

const menu = (key: PageId & IconName) => ({ ...p(key), icon: key })
export const GROUPS = [
  { key: 'nav.crypto', pages: [menu('libraries'), menu('primitives')] },
  { key: 'nav.tools', pages: [menu('atlas'), menu('compare'), menu('matrix'), menu('applications'), menu('flow')] },
  { key: 'nav.docs', pages: [menu('data'), menu('method'), menu('contribute')] },
] as const

// Keep legacy pages and categories discoverable even when they have no header link.
const categoryLink = (id: 'Infra' | 'CEX' | 'Custody'): PageDef =>
  ({ key: id, page: 'type', id, title: `nav.${id}`, desc: `type.${id}.short` })
export const SHORTCUTS: PageDef[] = [p('home'), ...DIRECT, ...GROUPS.flatMap((group) => group.pages)]
  .map(pg => ({ ...pg, title: pg.page ? NAV_LABELS[pg.page] ?? pg.title : pg.title }))
const methodTab = (tab: 'guide' | 'glossary'): PageDef =>
  ({ key: tab, page: 'method', query: { tab }, title: `page.${tab}`, desc: `page.${tab}.d` })
export const ALL_PAGES: PageDef[] = [
  ...SHORTCUTS, p('for'), methodTab('guide'), methodTab('glossary'), p('directory'), p('projects'), p('scores'), p('single-points'),
  p('quantum'), p('ai-math'), p('lenses'), p('onchain'), categoryLink('Infra'), categoryLink('CEX'), categoryLink('Custody'),
]

export function activePage(page: string, category?: string) {
  if (page === 'type' || page === 'project') return Object.entries(TRACKS).find(([, cats]) => cats.includes(category ?? ''))?.[0]
  if (page === 'library' || page === 'single-points') return 'libraries'
  if (page === 'primitive') return 'primitives'
  if (page === 'guide' || page === 'glossary') return 'method'
  return page
}
