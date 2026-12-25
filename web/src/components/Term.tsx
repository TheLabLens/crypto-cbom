import { Fragment, useId, type ReactNode } from 'react'
import { loadGlossary, type GlossaryTerm } from '../data'
import { useT } from '../i18n'
import { parseMarkup } from '../lib/markup'
import { href, termHref } from '../router'
import { Tip } from './kit'
import { useAsync } from './ui'

let byId: Promise<Map<string, GlossaryTerm>> | null = null
const glossaryMap = () => (byId ??= loadGlossary().then((list) => new Map(list.map((g) => [g.id, g]))))
export function useGlossary() {
  return useAsync(glossaryMap, []).data
}

/** A glossary term: the tooltip shows the short definition on hover or focus; Enter or click opens the corresponding glossary entry. */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const { lang } = useT()
  const term = useGlossary()?.get(id)
  const desc = useId()
  const short = term?.short[lang]
  const link = (
    <a className="term" href={termHref(lang, id)} aria-describedby={short ? desc : undefined}>
      {children ?? term?.term[lang] ?? id}
    </a>
  )
  if (!short) return link
  return (
    <>
      <Tip content={<span className="term-tip"><strong>{term.term[lang]}</strong>{short}</span>}>{link}</Tip>
      <span id={desc} hidden>{short}</span>
    </>
  )
}

/** Renders explanation sentences: terms become <Term>, primitives, libraries and repositories become links. */
export function Markup({ text }: { text: string }) {
  const { lang } = useT()
  return (
    <>
      {parseMarkup(text).map((s, i) => (
        <Fragment key={i}>
          {s.kind === 'text' ? s.text
            : s.kind === 'term' ? <Term id={s.id}>{s.text}</Term>
            : s.kind === 'algo' ? <a className="ent" href={href(lang, 'primitive', s.id)}>{s.text}</a>
            : s.kind === 'lib' ? <a className="ent" href={href(lang, 'library', s.id)}>{s.text}</a>
            : <a className="ent" href={`https://github.com/${s.id.split('/').slice(1).join('/')}`}>{s.text}</a>}
        </Fragment>
      ))}
    </>
  )
}
