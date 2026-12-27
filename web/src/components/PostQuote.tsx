// A verbatim passage of a Vitalik post with its title, date and link; in Chinese also our translation, labelled
// as such. Shared by the Ethereum and the exchange sections (v6 design-4 §8.3).
import { useT } from '../i18n'

export interface PostRef { id: string; title: string; date: string; url: string }
export interface PostQuoteData { post: string; text: string; gloss?: { zh: string } }

export function PostQuote({ post, q }: { post: PostRef | undefined; q: PostQuoteData }) {
  const { t, lang } = useT()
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
