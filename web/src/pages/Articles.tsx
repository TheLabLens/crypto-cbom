// Articles (v6 design-2 §6.4): index and reader. The text is Markdown from data/articles, rendered by lib/md.ts.
import { Fragment, type ReactNode } from 'react'
import { Icon } from '../components/Icons'
import { Term } from '../components/Term'
import { Loading, Notice, PageHead, useAsync } from '../components/ui'
import { loadArticles, loadArticleText, type ArticleMeta } from '../data'
import { useT } from '../i18n'
import { parseMarkdown, type Block, type Inline } from '../lib/md'
import { href } from '../router'
import './articles.css'

function Inlines({ items }: { items: Inline[] }) {
  const { lang } = useT()
  return <>{items.map((x, i): ReactNode => {
    switch (x.t) {
      case 'text': return <Fragment key={i}>{x.text}</Fragment>
      case 'code': return <code key={i}>{x.text}</code>
      case 'strong': return <strong key={i}><Inlines items={x.children} /></strong>
      case 'em': return <em key={i}><Inlines items={x.children} /></em>
      case 'link': return x.href.kind === 'site'
        ? <a key={i} href={href(lang, x.href.page, x.href.id, x.href.query)}><Inlines items={x.children} /></a>
        : <a key={i} href={x.href.url} target="_blank" rel="noopener noreferrer"><Inlines items={x.children} /></a>
      case 'entity': return x.kind === 'term' ? <Term key={i} id={x.id}>{x.text}</Term>
        : x.kind === 'algo' ? <a key={i} className="ent" href={href(lang, 'primitive', x.id)}>{x.text}</a>
        : x.kind === 'lib' ? <a key={i} className="ent" href={href(lang, 'library', x.id)}>{x.text}</a>
        : <a key={i} className="ent" href={`https://github.com/${x.id.split('/').slice(1).join('/')}`}>{x.text}</a>
    }
  })}</>
}

function Body({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => {
    switch (b.type) {
      case 'h2': return <h2 key={i}><Inlines items={b.children} /></h2>
      case 'h3': return <h3 key={i}><Inlines items={b.children} /></h3>
      case 'p': return <p key={i}><Inlines items={b.children} /></p>
      case 'ul': return <ul key={i}>{b.items.map((it, j) => <li key={j}><Inlines items={it} /></li>)}</ul>
      case 'ol': return <ol key={i}>{b.items.map((it, j) => <li key={j}><Inlines items={it} /></li>)}</ol>
      case 'quote': return <blockquote key={i}>{b.paragraphs.map((p, j) => <p key={j}><Inlines items={p} /></p>)}</blockquote>
      case 'table': return <div key={i} className="table-scroll"><table className="table">
        <thead><tr>{b.head.map((c, j) => <th key={j} style={b.align[j] ? { textAlign: b.align[j]! } : undefined}><Inlines items={c} /></th>)}</tr></thead>
        <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} style={b.align[k] ? { textAlign: b.align[k]! } : undefined}><Inlines items={c} /></td>)}</tr>)}</tbody>
      </table></div>
    }
  })}</>
}

function Sections({ a }: { a: ArticleMeta }) {
  const { t, lang } = useT()
  if (!a.sections.length) return null
  return <span className="art-sections">{a.sections.map(s => <a key={s} href={href(lang, s)}>{t(`page.${s}`)}</a>)}</span>
}

function Index({ list }: { list: ArticleMeta[] }) {
  const { t, lang } = useT()
  if (!list.length) return <p className="muted">{t('art.none')}</p>
  return <ol className="art-index" data-testid="art-index">
    {list.map(a => <li key={a.slug}>
      <time className="mono muted" dateTime={a.date}>{a.date}</time>
      <div>
        <a className="art-title" href={href(lang, 'articles', a.slug)}>{a.title[lang]}</a>
        <p className="muted">{a.summary[lang]}</p>
        <Sections a={a} />
      </div>
    </li>)}
  </ol>
}

function Reader({ a }: { a: ArticleMeta }) {
  const { t, lang } = useT()
  const text = useAsync(() => loadArticleText(a.slug, lang), [a.slug, lang])
  return <article className="art" data-testid="art-reader" lang={lang === 'zh' ? 'zh-CN' : 'en'}>
    <a className="bld-back" href={href(lang, 'articles')}>← {t('art.all')}</a>
    <header className="art-head">
      <h1>{a.title[lang]}</h1>
      <p className="muted"><time className="mono" dateTime={a.date}>{a.date}</time>{a.sections.length > 0 && <> · {t('art.related')}: </>}<Sections a={a} /></p>
    </header>
    {text.error ? <Notice>{t('common.error')} · {text.error.message}</Notice>
      : text.data == null ? <Loading /> : <div className="art-body"><Body blocks={parseMarkdown(text.data)} /></div>}
    {a.facts.length > 0 && <footer className="art-facts">
      <h2>{t('art.sources')}</h2>
      <ul>{a.facts.map(f => {
        const [page, ...rest] = f.link.slice(5).split('?')[0].split('/')
        const qs = f.link.split('?')[1]
        return <li key={f.id}><span className="num cell-strong">{f.value}</span> {f.label[lang]} → <a href={href(lang, page, rest.map(decodeURIComponent).join('/'), qs ? Object.fromEntries(new URLSearchParams(qs)) : undefined)}>
          {t(`page.${page}`)}{rest.length ? ` / ${decodeURIComponent(rest.join('/'))}` : ''}</a></li>
      })}</ul>
    </footer>}
  </article>
}

export default function ArticlesPage({ id }: { id: string }) {
  const { t } = useT()
  const list = useAsync(loadArticles, [])
  if (list.error) return <div className="page articles"><Notice>{t('common.error')} · {list.error.message}</Notice></div>
  if (!list.data) return <Loading />
  const article = id ? list.data.find(a => a.slug === id) : undefined
  if (article) return <div className="page articles"><Reader a={article} /></div>
  return <div className="page articles">
    <PageHead kicker={t('nav.overview')} title={<><Icon name="articles" />{t('page.articles')}</>} lede={t('art.lede')} />
    {id && <Notice>{t('art.unknown', { id })}</Notice>}
    <Index list={list.data} />
  </div>
}
