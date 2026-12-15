import type { Key } from './i18n'

export const REPO = 'https://github.com/TheLabLens/crypto-cbom'
/** Issue form for a lead; project_id pre-fills the form field of the same id (project, dependency, security forms). */
export const intakeUrl = (kind: 'project' | 'dependency' | 'security' | 'mapping', projectId?: string) =>
  `${REPO}/issues/new?template=intake-${kind}.yml${projectId ? `&project_id=${encodeURIComponent(projectId)}` : ''}`

export interface PageDef { key: string; page: string; id?: string; title: Key; desc: Key }
/** `types` adds quick links to every type/:category page under the group. */
export interface Group { key: Key; pages: PageDef[]; types?: boolean }

const p = (key: string, page = key, id?: string): PageDef => ({ key, page, id, title: `page.${key}` as Key, desc: `page.${key}.d` as Key })

/** Institution types in taxonomy order (summary.taxonomy.categories). */
export const TYPES = ['L1', 'L2', 'Bridge', 'DeFi', 'CEX', 'Wallet', 'Custody', 'Infra', 'ZK', 'Privacy', 'Other']

export const GROUPS: Group[] = [
  { key: 'nav.start', pages: [p('home', ''), p('guide'), p('glossary')] },
  { key: 'nav.catalog', pages: [p('directory'), p('projects'), p('primitives'), p('libraries')], types: true },
  { key: 'nav.risk', pages: [p('scores'), p('single-points'), p('quantum'), p('ai-math'), p('lenses')] },
  { key: 'nav.explore', pages: [p('atlas'), p('matrix'), p('flow'), p('onchain')] },
  { key: 'nav.participate', pages: [p('contribute'), p('data'), p('method')] },
]
export const ALL_PAGES = GROUPS.flatMap((g) => g.pages)
