import { useEffect, useMemo, useState } from 'react'
import { sanitize, type Allowed } from '../lib/filters'
import { href, navigate, useRoute } from '../router'

/** Validates the page query against `allowed` (design §8.1): unknown values are removed from the URL with
 *  history.replaceState and kept in state for a notice; `clean` is the query to render from. */
export function useValidatedQuery(page: string, id: string, allowed: Allowed | null) {
  const { query, lang, page: currentPage } = useRoute()
  const [dropped, setDropped] = useState<[string, string][]>([])
  const clean = useMemo(() => (allowed ? sanitize(query, allowed) : { clean: query, dropped: [] }), [query, allowed])
  useEffect(() => {
    // AnimatePresence keeps the departing page mounted while the next URL is active.
    if (!allowed || currentPage !== page) return
    if (clean.clean.toString() !== query.toString()) {
      const q = clean.clean.toString()
      navigate(href(lang, page, id, q ? Object.fromEntries(clean.clean) : undefined), true)
    }
    if (clean.dropped.length) setDropped(clean.dropped)
  }, [clean, query, allowed, lang, page, id, currentPage])
  return { query: clean.clean, dropped, clearDropped: () => setDropped([]) }
}

export const droppedText = (dropped: [string, string][], sep: string) => dropped.map(([k, v]) => `${k}=${v}`).join(sep)
