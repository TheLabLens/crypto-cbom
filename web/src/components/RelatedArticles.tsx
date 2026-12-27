// "Related articles" line on a data page (v6 design-3 §7.2): one ruled line when an article links to the page,
// nothing while loading, on error or without a match.
import { Fragment } from 'react'
import { loadArticles } from '../data'
import { useT } from '../i18n'
import { articlesFor } from '../lib/articles'
import { href } from '../router'
import { Icon } from './Icons'
import { useAsync } from './ui'

export function RelatedArticles({ refs }: { refs: string[] }) {
  const { t, lang } = useT()
  const index = useAsync(loadArticles, [])
  const list = index.data ? articlesFor(index.data, refs) : []
  if (!list.length) return null
  return <p className="related-articles" data-testid="related-articles">
    <Icon name="articles" /><span className="muted">{t('art.related.on')}:</span>
    {list.map((a, i) => <Fragment key={a.slug}>{i > 0 && <span className="faint" aria-hidden="true">·</span>}
      <a href={href(lang, 'articles', a.slug)}>{a.title[lang]}</a></Fragment>)}
  </p>
}
