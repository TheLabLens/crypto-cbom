import { PostQuote } from '../../components/PostQuote'
import type { EthQuote } from '../../lib/ethereum'
import type { Model } from './model'
/** A verbatim passage with its post (components/PostQuote). */
export function Quote({ m, q }: { m: Model; q: EthQuote }) {
  return <PostQuote post={m.post.get(q.post)} q={q} />
}
