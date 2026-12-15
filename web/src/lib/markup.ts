// Parser for the entity markup written by cbom/explain.py: [[kind:id|label]] with kind one of
// term, algo, lib, repo. Ids may contain ':' and '/' (PURLs, repo ids); the label is optional.
// Unknown kinds and malformed markers stay as plain text. No imports, so node:test can load it.

export type EntityKind = 'term' | 'algo' | 'lib' | 'repo'
export type Segment = { kind: 'text'; text: string } | { kind: EntityKind; id: string; text: string }

const KINDS = new Set<string>(['term', 'algo', 'lib', 'repo'])
const MARK = /\[\[([a-z]+):([^|\]]+)(?:\|([^\]]*))?\]\]/g

export function parseMarkup(source: string): Segment[] {
  const out: Segment[] = []
  const text = (s: string) => {
    if (!s) return
    const last = out[out.length - 1]
    if (last?.kind === 'text') last.text += s
    else out.push({ kind: 'text', text: s })
  }
  let at = 0
  for (const m of source.matchAll(MARK)) {
    const [whole, kind, id, label] = m
    if (!KINDS.has(kind)) continue
    const start = m.index ?? 0
    text(source.slice(at, start))
    out.push({ kind: kind as EntityKind, id, text: label || id })
    at = start + whole.length
  }
  text(source.slice(at))
  return out
}

/** The sentence as a reader sees it, without markup. */
export function plainText(source: string): string {
  return parseMarkup(source).map((s) => s.text).join('')
}
