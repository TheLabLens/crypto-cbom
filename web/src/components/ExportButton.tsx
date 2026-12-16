import { useState } from 'react'
import { useT } from '../i18n'
import { downloadCsv, type Cell } from '../lib/csv'
import { Notice } from './ui'

/** "Export CSV": rows are computed on click, so large tables are not serialised on every render (design §8.2). */
export function ExportButton({ view, releaseDate, head, rows, count }: {
  view: string; releaseDate: string; head: string[]; rows: () => Cell[][]; count: number
}) {
  const { t } = useT()
  const [failed, setFailed] = useState(false)
  const run = () => {
    try { downloadCsv(view, releaseDate, head, rows()) } catch { setFailed(true) }
  }
  return (
    <>
      <button type="button" className="btn export-btn" data-testid="export-csv" disabled={!count} title={count ? undefined : t('exp.none')} onClick={run}>
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M2.5 12.5v1h11v-1" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
        {t('exp.csv')}
      </button>
      {failed && <Notice>{t('exp.unsupported')}</Notice>}
    </>
  )
}
