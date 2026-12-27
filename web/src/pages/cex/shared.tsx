// Shared cells of the exchanges & custody section. CexTable prints the notes its columns carry (columns.ts).
import { useState, type ComponentProps, type ReactNode } from 'react'
import { quantumKeys } from '../../components/Catalog'
import { DataTable } from '../../components/DataTable'
import { PostQuote } from '../../components/PostQuote'
import { ProjectName } from '../../components/ProjectLogo'
import { Term } from '../../components/Term'
import { qColor } from '../../components/ui'
import { useT } from '../../i18n'
import { postOf, quotesOn, type Topic } from '../../lib/cex'
import { pkgEco, pkgName } from '../../lib/deps'
import { href } from '../../router'
import { columnNotes, type CexColumn } from './columns'
import { repoName, repoUrl, type Model } from './model'

export function SchemeNote({ k }: { k: string }) {
  const { t } = useT()
  return <p className="muted small eth-note" data-testid="cex-scheme-note"><Term id="node-client">{t('cex.term.node')}</Term> {t(k)}</p>
}

export function CexTable<T>(props: ComponentProps<typeof DataTable<T>> & { columns: CexColumn<T>[] }) {
  return <>
    <DataTable {...props} />
    {columnNotes(props.columns).map(k => <SchemeNote key={k} k={k} />)}
  </>
}

/** Project cell; an id missing from summary.json renders as plain text. */
export function ProjectCell({ m, id }: { m: Model; id: string }) {
  const { lang } = useT()
  const p = m.idx.projectById.get(id)
  if (!p) return <span className="mono">{id}</span>
  return <a className="cell-strong" href={href(lang, 'project', id)} onClick={e => e.stopPropagation()}><ProjectName id={id} name={p.name} size={16} /></a>
}

export function AlgoLinks({ m, algos, n = 4 }: { m: Model; algos: string[]; n?: number }) {
  const { t, lang } = useT()
  if (!algos.length) return <span className="faint">—</span>
  return <span className="cat-algos">
    {algos.slice(0, n).map(id => {
      const a = m.idx.algoById.get(id)
      const q = a?.quantum ?? 'unknown'
      return <a key={id} href={href(lang, 'primitive', id)} title={`${a?.name ?? id} · ${t(quantumKeys[q as keyof typeof quantumKeys] ?? 'q.unknown')}`}
        onClick={e => e.stopPropagation()}><i style={{ background: qColor(q) }} /><span className="ellipsis">{a?.name ?? id}</span></a>
    })}
    {algos.length > n && <span className="muted small" title={algos.slice(n).join(', ')}>+{algos.length - n}</span>}
  </span>
}

export function LibLink({ m, id }: { m: Model; id: string }) {
  const { lang } = useT()
  return <span className="eth-lib">
    <a className="mono" href={href(lang, 'builders', '', { tab: 'impact', lib: id })} title={id} onClick={e => e.stopPropagation()}>
      {m.libs.get(id)?.name ?? pkgName(id)}</a>
    <span className="cat-eco">{pkgEco(id)}</span>
  </span>
}

/** Repository link (GitHub) with its scan status; an inactive, unscanned repository is marked. */
export function RepoCell({ m, id }: { m: Model; id: string | null }) {
  const { t } = useT()
  if (!id) return <span className="faint">—</span>
  const owner = m.d.members.find(x => x.repos.some(r => r[0] === id))
  const r = owner?.repos.find(x => x[0] === id)
  return <span className="cex-repo">
    <a className="mono" href={repoUrl(id)} target="_blank" rel="noopener noreferrer" title={id}>{repoName(id)}</a>
    {r && r[2] === null && <span className="chip cex-off" title={t('cex.repo.off.d')}>{t('cex.repo.off')}</span>}
    {r && r[2] === 'no_manifest' && <span className="chip" title={t('cex.repo.nomanifest.d')}>{t('cex.repo.nomanifest')}</span>}
  </span>
}

/** A verbatim code quote from a claim, clamped to two lines with an expand toggle, and its evidence link. */
export function CodeQuote({ quote, url }: { quote: string | null; url: string }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const long = (quote?.length ?? 0) > 70
  return <span className="cex-code">
    {quote ? <code className={`mono${open ? ' open' : ''}`}>{quote}</code> : <span className="faint">—</span>}
    <span className="cex-code-actions">
      {long && <button type="button" className="linklike small" onClick={e => { e.stopPropagation(); setOpen(o => !o) }}>{open ? t('cex.less') : t('cex.more')}</button>}
      <a className="small" href={url} target="_blank" rel="noopener noreferrer">{t('cex.evidence')} ↗</a>
    </span>
  </span>
}

export function Quotes({ m, topic }: { m: Model; topic: Topic }) {
  const { t } = useT()
  const list = quotesOn(m.d, topic)
  if (!list.length) return null
  return <div className="cex-quotes" data-testid={`cex-quotes-${topic}`}>
    <h4 className="sub-h">{t('cex.quotes')}</h4>
    <div className="eth-quotes">{list.map(q => <PostQuote key={q.id} post={postOf(m.d, q.post)} q={q} />)}</div>
  </div>
}

export function Limit({ children }: { children: ReactNode }) {
  return <p className="muted small cex-limit" data-testid="cex-limit">{children}</p>
}
