// Ethereum section (v6 design-2 §5.3): types of ethereum.json and the pure functions every computed sentence
// and table on the page reads. Components only format these values (R4).
import { EV, GRADES, type Grade, type Indexed } from '../data.ts'

export type Bi = { zh: string; en: string }
export type Signal = 'evm1' | 'stack' | 'role'
export type Match = 'primitives' | 'group' | 'named' | 'tags'
export interface EthGroup {
  id: string; title: Bi; short: Bi; criterion: Bi; section: boolean
  rule: { categories?: string[]; signal?: string }; rule_text: Bi
  include: { id: string; why: Bi; url: string }[]
  excluded: [string, Bi][]
  members: [string, Signal[]][]
  /** [algo, members with production evidence] */
  algos: [string, number][]
  /** [library, members relying on it alone] */
  alone: [string, number][]
  /** [concern, matched members in this group] for concerns whose scope includes the group */
  concerns: [string, number][]
}
export interface EthPost { id: string; title: string; date: string; url: string }
export interface EthQuote { post: string; text: string; gloss?: { zh: string } }
export interface EthConcern {
  id: string; title: Bi; summary: Bi; mapping: Bi; match: Match
  algos: string[]; libs: string[]; tags: string[]; groups: string[]
  named: { project: string; as: string; post: string }[]
  quotes: EthQuote[]
  /** [project, matched algos, matched libs] */
  projects: [string, string[], string[]][]
  /** [library, users among matched projects, of them relying on it alone] */
  libraries: [string, number, number][]
  outside: number
}
export interface OpenQuestion { id: string; title: Bi; post: string; text: string }
export interface Ethereum {
  version: number
  reviewed: { index: string; from: string; to: string; posts: number; checked: string }
  counts: { members: number; concerns: number; posts: number; open_questions: number; outside_stack: number }
  groups: EthGroup[]
  posts: EthPost[]
  concerns: EthConcern[]
  /** [library, {group: section members using it}, section members relying on it alone] */
  shared_libs: [string, Record<string, number>, number][]
  open_questions: OpenQuestion[]
}

const PRODUCTION = EV.dep | EV.path | EV.source | EV.onchain

export const sectionGroups = (eth: Ethereum) => eth.groups.filter(g => g.section)
const sectionIds = (eth: Ethereum) => sectionGroups(eth).map(g => g.id)

/** Group ids a concern is scoped to (all section groups when it lists none). */
export const concernScope = (eth: Ethereum, c: EthConcern) => c.groups.length ? c.groups : sectionIds(eth)
/** Whether a concern belongs to the Ethereum section (a concern scoped only to reference groups does not). */
export function inSection(eth: Ethereum, c: EthConcern) {
  const ids = new Set(sectionIds(eth))
  return concernScope(eth, c).some(g => ids.has(g))
}
/** Number of projects in a concern's scope. */
export function scopeSize(eth: Ethereum, c: EthConcern) {
  const scope = new Set(concernScope(eth, c))
  return eth.groups.filter(g => scope.has(g.id)).reduce((n, g) => n + g.members.length, 0)
}
/** project id -> group id */
export function groupOf(eth: Ethereum) {
  const out = new Map<string, string>()
  for (const g of eth.groups) for (const [p] of g.members) out.set(p, g.id)
  return out
}
/** Latest date among the posts a concern quotes. */
export function latestPost(eth: Ethereum, c: EthConcern) {
  const date = new Map(eth.posts.map(p => [p.id, p.date]))
  return c.quotes.map(q => date.get(q.post) ?? '').sort().at(-1) ?? ''
}
/** Posts a concern quotes, newest first, each once. */
export function concernPosts(eth: Ethereum, c: EthConcern) {
  const ids = new Set(c.quotes.map(q => q.post))
  return eth.posts.filter(p => ids.has(p.id)).sort((a, b) => b.date.localeCompare(a.date))
}

export interface GroupStat {
  id: string; members: number; graded: number; grades: Record<Grade, number>
  /** Members whose production primitives include a Shor-vulnerable one. */
  shor: number
}
export function groupStats(eth: Ethereum, idx: Pick<Indexed, 'scores' | 'masks' | 'algoById'>): GroupStat[] {
  return sectionGroups(eth).map(g => {
    const grades = Object.fromEntries(GRADES.map(x => [x, 0])) as Record<Grade, number>
    let graded = 0, shor = 0
    for (const [p] of g.members) {
      const s = idx.scores.get(p)
      if (s?.status === 'scored' && s.grade) { grades[s.grade]++; graded++ }
      const masks = idx.masks.get(p)
      if (masks && [...masks].some(([a, m]) => m & PRODUCTION && idx.algoById.get(a)?.quantum === 'vulnerable_shor')) shor++
    }
    return { id: g.id, members: g.members.length, graded, grades, shor }
  })
}

export interface LibConcerns { lib: string; concerns: string[]; alone: number; users: number }
/** Libraries listed by section concerns, with the concerns that list them, sorted by number of concerns, then by
 *  the largest alone count, then by the largest user count. */
export function libConcerns(eth: Ethereum): LibConcerns[] {
  const out = new Map<string, LibConcerns>()
  for (const c of eth.concerns) {
    if (!inSection(eth, c)) continue
    for (const [lib, users, alone] of c.libraries) {
      const row = out.get(lib) ?? { lib, concerns: [], alone: 0, users: 0 }
      row.concerns.push(c.id)
      row.alone = Math.max(row.alone, alone)
      row.users = Math.max(row.users, users)
      out.set(lib, row)
    }
  }
  return [...out.values()].sort((a, b) => b.concerns.length - a.concerns.length || b.alone - a.alone
    || b.users - a.users || a.lib.localeCompare(b.lib))
}

export interface PostConcerns { post: EthPost; concerns: string[]; questions: string[] }
/** Every cited post with the concerns and open questions that quote it, newest first. */
export function concernsByPost(eth: Ethereum): PostConcerns[] {
  return [...eth.posts].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).map(post => ({
    post,
    concerns: eth.concerns.filter(c => c.quotes.some(q => q.post === post.id)).map(c => c.id),
    questions: eth.open_questions.filter(q => q.post === post.id).map(q => q.id),
  }))
}

/** project id -> ids of the section concerns that touch it */
export function projectConcerns(eth: Ethereum) {
  const out = new Map<string, string[]>()
  for (const c of eth.concerns) {
    if (!inSection(eth, c)) continue
    for (const [p] of c.projects) out.set(p, [...(out.get(p) ?? []), c.id])
  }
  return out
}

/** Every number the overview sentences use. */
export function overviewFacts(eth: Ethereum) {
  const section = eth.concerns.filter(c => inSection(eth, c))
  return {
    members: eth.counts.members,
    groups: sectionGroups(eth).length,
    reviewed: eth.reviewed.posts, from: eth.reviewed.from, to: eth.reviewed.to,
    cited: new Set(eth.concerns.flatMap(c => c.quotes.map(q => q.post))).size,
    concerns: eth.counts.concerns,
    sectionConcerns: section.length,
    open: eth.open_questions.length,
    outsideStack: eth.counts.outside_stack,
  }
}
