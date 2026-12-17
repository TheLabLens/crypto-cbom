import type { Key } from './i18n'
export const REPO = 'https://github.com/TheLabLens/crypto-cbom'
export type IntakeKind = 'project' | 'dependency' | 'security' | 'mapping'
/** Issue form for a lead with prefilled input and textarea fields (GitHub prefills those, not dropdowns). */
export const intakeUrlWith = (kind: IntakeKind, fields: Record<string, string>) =>
  `${REPO}/issues/new?template=intake-${kind}.yml${Object.entries(fields).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('')}`
/** Issue form for a lead; project_id pre-fills the form field of the same id (project, dependency, security forms). */
export const intakeUrl = (kind: IntakeKind, projectId?: string) => intakeUrlWith(kind, projectId ? { project_id: projectId } : {})
/** Open intake Issues, for following submitted leads. */
export const LEADS_URL = `${REPO}/issues?q=is%3Aissue+label%3Aintake`
export interface PageDef { key: string; page: string; id?: string; title: Key; desc: Key; keywords?: Key }
/** `types` adds quick links to every type/:category page under the group. */
export interface Group { key: Key; pages: PageDef[]; types?: boolean }
const KEYWORDS = new Set(['board', 'data', 'projects', 'compare', 'quantum', 'contribute', 'for'])
const p = (key: string, page = key, id?: string): PageDef =>
  ({ key, page, id, title: `page.${key}` as Key, desc: `page.${key}.d` as Key, keywords: KEYWORDS.has(key) ? `kw.${key}` as Key : undefined })
/** Institution types in taxonomy order (summary.taxonomy.categories). */
export const TYPES = ['L1', 'L2', 'Bridge', 'DeFi', 'CEX', 'Wallet', 'Custody', 'Infra', 'ZK', 'Privacy', 'Other']
export const GROUPS: Group[] = [
  { key: 'nav.start', pages: [p('home', ''), p('board'), p('for'), p('guide'), p('glossary')] },
  { key: 'nav.catalog', pages: [p('directory'), p('projects'), p('compare'), p('libraries'), p('primitives')], types: true },
  { key: 'nav.risk', pages: [p('scores'), p('single-points'), p('quantum'), p('ai-math'), p('lenses')] },
  { key: 'nav.explore', pages: [p('atlas'), p('matrix'), p('flow'), p('applications'), p('onchain')] },
  { key: 'nav.participate', pages: [p('data'), p('contribute'), p('method')] },
]
export const ALL_PAGES = GROUPS.flatMap((g) => g.pages)
