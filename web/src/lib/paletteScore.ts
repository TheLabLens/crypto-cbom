// Ranking of the ⌘K palette (design §3.4). Audience items carry an invisible prefix and score at most 0.5,
// so a page that matches the query at all (>= 0.6) always ranks above them.
export const PATH = '\u2063path '

export function paletteScore(value: string, search: string): number {
  const s = search.toLowerCase().trim()
  const w = value.startsWith(PATH) ? 0.5 : 1
  const v = (w < 1 ? value.slice(PATH.length) : value).toLowerCase()
  if (!s) return w
  const base = v.startsWith(s) ? 1 : v.split(/\s+/).some((x) => x.startsWith(s)) ? 0.8 : v.includes(s) ? 0.6 : 0
  return base * w
}

type Dict = Record<string, string>
export interface PageValue { key: string; title: string; keywords?: string }

/** cmdk values of page items: title, page key and keyword list. */
export function paletteValues(dict: Dict, pages: PageValue[]): { key: string; value: string }[] {
  return pages.map((pg) => ({ key: pg.key, value: `${dict[pg.title] ?? pg.title} ${pg.key} ${pg.keywords ? dict[pg.keywords] ?? '' : ''}`.trim() }))
}

/** cmdk value of an audience path item. */
export const audienceValue = (dict: Dict, id: string) => `${PATH}${dict[`aud.${id}.title`] ?? id} for ${id} ${dict[`aud.${id}.kw`] ?? ''}`.trim()

interface EntitySource {
  projects: { id: string; name: string }[]
  algorithms: { id: string; name: string; projects: number }[]
}
/** cmdk values of project, primitive (with projects) and library (with projects) items. */
export function entityValues(summary: EntitySource, libs: { id: string; name: string; projects: string[] }[]) {
  return {
    projects: summary.projects.map((p) => ({ id: p.id, value: `${p.name} ${p.id}` })),
    primitives: summary.algorithms.filter((a) => a.projects).map((a) => ({ id: a.id, value: `${a.name} ${a.id}` })),
    libraries: libs.filter((l) => l.projects.length).map((l) => ({ id: l.id, value: `${l.name} ${l.id}` })),
  }
}
