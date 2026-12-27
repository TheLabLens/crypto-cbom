// Markdown subset for articles (v6 design-2 §6.2). Pure; no raw HTML: every character outside the syntax below
// stays text, and React escapes it when rendering.
// Blocks: ## / ### headings, paragraphs, "- " and "1. " lists (one level), "> " quotes, GFM pipe tables.
// Inline: **strong**, *em*, `code`, [text](site:<page>[/<id>][?query]) or [text](https://…), [[kind:id|label]].
import { parseMarkup, type EntityKind } from './markup.ts'

export type Href = { kind: 'site'; page: string; id: string; query?: Record<string, string> } | { kind: 'url'; url: string }
export type Inline =
  | { t: 'text'; text: string }
  | { t: 'code'; text: string }
  | { t: 'strong' | 'em'; children: Inline[] }
  | { t: 'link'; href: Href; children: Inline[] }
  | { t: 'entity'; kind: EntityKind; id: string; text: string }
export type Block =
  | { type: 'h2' | 'h3' | 'p'; children: Inline[] }
  | { type: 'ul' | 'ol'; items: Inline[][] }
  | { type: 'quote'; paragraphs: Inline[][] }
  | { type: 'table'; head: Inline[][]; align: ('left' | 'right' | 'center' | null)[]; rows: Inline[][][] }

/** `site:` and `https:` targets; null for any other scheme (rendered as plain text). */
export function parseHref(target: string): Href | null {
  if (target.startsWith('site:')) {
    const [path, qs] = target.slice(5).split('?', 2) as [string, string | undefined]
    const [page, ...rest] = path.split('/')
    if (!/^[a-z-]+$/.test(page)) return null
    const id = rest.map(s => { try { return decodeURIComponent(s) } catch { return s } }).join('/')
    return { kind: 'site', page, id, query: qs ? Object.fromEntries(new URLSearchParams(qs)) : undefined }
  }
  if (/^https:\/\/[^\s]+$/.test(target)) return { kind: 'url', url: target }
  return null
}

const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s](?:[^*]*[^*\s])?)\*|(\[\[[a-z]+:[^|\]]+(?:\|[^\]]*)?\]\])|\[([^\]]+)\]\(([^)\s]+)\)/g

export function parseInline(src: string): Inline[] {
  const out: Inline[] = []
  const text = (s: string) => {
    if (!s) return
    const last = out.at(-1)
    if (last?.t === 'text') last.text += s
    else out.push({ t: 'text', text: s })
  }
  let at = 0
  for (const m of src.matchAll(INLINE)) {
    const start = m.index ?? 0
    text(src.slice(at, start))
    at = start + m[0].length
    const [, code, strong, em, entity, label, target] = m
    if (code != null) out.push({ t: 'code', text: code })
    else if (strong != null) out.push({ t: 'strong', children: parseInline(strong) })
    else if (em != null) out.push({ t: 'em', children: parseInline(em) })
    else if (entity != null) {
      for (const s of parseMarkup(entity)) {
        if (s.kind === 'text') text(s.text)
        else out.push({ t: 'entity', kind: s.kind, id: s.id, text: s.text })
      }
    } else {
      const href = parseHref(target)
      if (href) out.push({ t: 'link', href, children: parseInline(label) })
      else text(label)
    }
  }
  text(src.slice(at))
  return out
}

/** Table cells split on unescaped pipes; `\|` stays a literal pipe. */
function cells(line: string) {
  const body = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '')
  return body.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
}
const SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/
const CJK = /[\u3000-\u9fff\uff00-\uffef]/
/** Joins wrapped lines of one paragraph: no space between CJK characters, one space otherwise. */
function join(lines: string[]) {
  return lines.reduce((acc, l) => !acc ? l : CJK.test(acc.at(-1)!) || CJK.test(l[0]) ? acc + l : `${acc} ${l}`, '')
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) out.push({ type: 'p', children: parseInline(join(para)) })
    para = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    if (!trimmed) { flush(); continue }
    const h = /^(#{2,3}) (.+)$/.exec(trimmed)
    if (h) { flush(); out.push({ type: h[1] === '##' ? 'h2' : 'h3', children: parseInline(h[2].trim()) }); continue }
    if (trimmed.startsWith('|') && i + 1 < lines.length && SEPARATOR.test(lines[i + 1].trim())) {
      flush()
      const head = cells(trimmed)
      const align = cells(lines[i + 1]).map(c => c.startsWith(':') && c.endsWith(':') ? 'center' as const
        : c.endsWith(':') ? 'right' as const : c.startsWith(':') ? 'left' as const : null)
      const rows: Inline[][][] = []
      i += 2
      for (; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(cells(lines[i]).map(parseInline))
      i--
      out.push({ type: 'table', head: head.map(parseInline), align, rows })
      continue
    }
    const item = /^(-|\d+\.) (.+)$/.exec(trimmed)
    if (item) {
      flush()
      const type = item[1] === '-' ? 'ul' : 'ol'
      const items: string[][] = [[item[2]]]
      for (i++; i < lines.length; i++) {
        const next = lines[i]
        const n = /^(-|\d+\.) (.+)$/.exec(next.trim())
        if (n && (n[1] === '-') === (type === 'ul')) items.push([n[2]])
        else if (next.trim() && /^\s+/.test(next) && !n) items.at(-1)!.push(next.trim())
        else break
      }
      i--
      out.push({ type, items: items.map(it => parseInline(join(it))) })
      continue
    }
    if (trimmed.startsWith('>')) {
      flush()
      const paragraphs: string[][] = [[]]
      for (; i < lines.length && lines[i].trim().startsWith('>'); i++) {
        const body = lines[i].trim().replace(/^>\s?/, '')
        if (!body) paragraphs.push([])
        else paragraphs.at(-1)!.push(body)
      }
      i--
      out.push({ type: 'quote', paragraphs: paragraphs.filter(p => p.length).map(p => parseInline(join(p))) })
      continue
    }
    para.push(trimmed)
  }
  flush()
  return out
}

/** Plain text of inline nodes. */
export function inlineText(items: Inline[]): string {
  return items.map(x => x.t === 'text' || x.t === 'code' || x.t === 'entity' ? x.text : inlineText(x.children)).join('')
}

/** The h2 headings of an article with their block index, for the contents list (v6 design-3 §7.1). */
export function outline(blocks: Block[]): { index: number; text: string }[] {
  return blocks.flatMap((b, index) => b.type === 'h2' ? [{ index, text: inlineText(b.children) }] : [])
}
