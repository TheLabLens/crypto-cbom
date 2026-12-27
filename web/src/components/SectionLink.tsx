// The ruled "this role has a full section" link row (audience paths, category pages; v6 design-4 §8.1).
import { useT } from '../i18n'
import type { PageId } from '../routes'
import { href } from '../router'

export function SectionLink({ page, query }: { page: PageId; query?: Record<string, string> }) {
  const { t, lang } = useT()
  return (
    <a className="path-section" href={href(lang, page, '', query)} data-testid="path-section">
      <span>{t('paths.section', { title: t(`page.${page}`) })}</span><span className="arrow" aria-hidden="true">→</span>
    </a>
  )
}
