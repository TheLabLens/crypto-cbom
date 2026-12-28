// Audience sections (v6 design-1 §4.2): one entry per live section drives the sidebar group "By role" and the
// home entry strip. Texts: sec.<id>.title, sec.<id>.q (key question), sec.<id>.fact (template over fact()).
import type { IconName } from './components/Icons'
import type { Summary } from './data'
import type { PageId } from './routes'
export interface AudienceSection {
  id: 'builders' | 'ethereum' | 'cex' | 'funders'
  page: PageId & IconName
  /** Values for the sec.<id>.fact template; null when the export predates the counts. */
  fact: (s: Summary) => Record<string, number> | null
}
export const SECTIONS: AudienceSection[] = [
  { id: 'builders', page: 'builders', fact: s => s.counts.alone_libraries == null ? null
      : { libs: s.counts.alone_libraries, projects: s.counts.alone_projects } },
  { id: 'ethereum', page: 'ethereum', fact: s => s.counts.eth_concerns == null ? null
      : { concerns: s.counts.eth_concerns, posts: s.counts.eth_posts, projects: s.counts.eth_projects } },
  { id: 'cex', page: 'cex', fact: s => s.counts.cex_projects == null ? null
      : { projects: s.counts.cex_projects, repos: s.counts.cex_repos ?? 0 } },
  { id: 'funders', page: 'funders', fact: s => s.counts.fund_directions == null ? null
      : { directions: s.counts.fund_directions, share: s.counts.fund_top10_share ?? 0 } },
]
