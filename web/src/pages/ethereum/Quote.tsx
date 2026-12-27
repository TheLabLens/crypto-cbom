import { useT } from '../../i18n'
import type { EthQuote } from '../../lib/ethereum'
import type { Model } from './model'

/** A verbatim passage with its post; in Chinese also our translation, labelled as such. */
export function Quote({ m, q }: { m: Model; q: EthQuote }) {
  const { t, lang } = useT()
  const post = m.post.get(q.post)
  return (
    <figure className="eth-quote" data-testid="eth-quote">
      <blockquote lang="en" cite={post?.url}><p>{q.text}</p></blockquote>
      <figcaption>
        {post ? <><a href={post.url} target="_blank" rel="noopener noreferrer">{post.title} ↗</a> · <time className="mono" dateTime={post.date}>{post.date}</time></>
          : <span className="mono">{q.post}</span>}
      </figcaption>
      {lang === 'zh' && q.gloss && <p className="muted small eth-gloss">{t('eth.gloss')}{q.gloss.zh}</p>}
    </figure>
  )
}
