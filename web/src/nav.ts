import type { Key } from './i18n'

export const REPO = 'https://github.com/TheLabLens/crypto-cbom'

export interface PageDef { key: string; page: string; id?: string; title: Key; desc: Key }
export interface Group { key: Key; pages: PageDef[] }

const p = (key: string, page = key, id?: string): PageDef => ({ key, page, id, title: `page.${key}` as Key, desc: `page.${key}.d` as Key })

export const GROUPS: Group[] = [
  { key: 'nav.explore', pages: [p('atlas'), p('matrix'), p('flow')] },
  { key: 'nav.catalog', pages: [p('projects'), p('primitives'), p('libraries'), p('ecosystems')] },
  { key: 'nav.risk', pages: [p('quantum'), p('ai-math'), p('shared', 'lens', 'single_point_libs'), p('gaps', 'lens', 'claim_vs_code_gap'), p('lenses')] },
  { key: 'nav.data', pages: [p('onchain'), p('method'), p('data')] },
]
export const ALL_PAGES = GROUPS.flatMap((g) => g.pages)
