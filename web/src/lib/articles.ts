// Related articles of a data page (v6 design-3 §7.2): articles whose refs (articles.json) meet the page's refs.
import type { ArticleMeta } from '../data.ts'

/** Articles linking to any of `refs`, newest first (the index order), at most 3. */
export function articlesFor(index: ArticleMeta[], refs: string[]): ArticleMeta[] {
  const want = new Set(refs)
  return index.filter(a => (a.refs ?? []).some(r => want.has(r)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug)).slice(0, 3)
}
