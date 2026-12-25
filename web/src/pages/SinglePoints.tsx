import { useEffect } from 'react'
import { Loading } from '../components/ui'
import { href, navigate, useRoute } from '../router'

// Keep old bookmarks and search destinations without adding a back-button loop.
export default function SinglePointsPage() {
  const { lang } = useRoute()
  useEffect(() => navigate(href(lang, 'libraries', '', { single: 'true' }), true), [lang])
  return <Loading />
}
