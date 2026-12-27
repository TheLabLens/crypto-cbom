// Shared cells and the table wrapper of the Ethereum section. EthTable prints the notes its columns carry
// (columns.ts), so every touched count on the page has the same caveat under it.
import type { ComponentProps, ReactNode } from 'react'
import { quantumKeys } from '../../components/Catalog'
import { DataTable } from '../../components/DataTable'
import { ProjectName } from '../../components/ProjectLogo'
import { Term } from '../../components/Term'
import { qColor } from '../../components/ui'
import { MiniBar } from '../../components/viz'
import { useT } from '../../i18n'
import { pkgEco, pkgName } from '../../lib/deps'
import { href } from '../../router'
import { columnNotes, touchColumn, type EthColumn } from './columns'
import type { Model } from './model'

export function TouchNote({ k }: { k: string }) {
  const { t } = useT()
  return <p className="muted small eth-note" data-testid="eth-touch-note"><Term id="primitive">{t('eth.touch.term')}</Term> {t(k)}</p>
}

export function EthTable<T>(props: ComponentProps<typeof DataTable<T>> & { columns: EthColumn<T>[] }) {
  return <>
    <DataTable {...props} />
    {columnNotes(props.columns).map(k => <TouchNote key={k} k={k} />)}
  </>
}

/** A touched column: "n / total" with a bar. */
export function useTouch() {
  const { t, num } = useT()
  return <T,>(value: (r: T) => number, total: (r: T) => number, key?: string) => touchColumn<T>(t, {
    key, value, total,
    cell: (n, m) => <MiniBar value={n} max={m} color="var(--accent)" width={56} format={v => `${num(v)} / ${num(m)}`} />,
  })
}

export function LibLink({ id, eco = true, label }: { id: string; eco?: boolean; label?: string }) {
  const { lang } = useT()
  return <span className="eth-lib">
    <a className="mono" href={href(lang, 'builders', '', { tab: 'impact', lib: id })} title={id} onClick={e => e.stopPropagation()}>{label ?? pkgName(id)}</a>
    {eco && <span className="cat-eco">{pkgEco(id)}</span>}
  </span>
}

export function AlgoLinks({ m, algos, n = 3 }: { m: Model; algos: string[]; n?: number }) {
  const { t, lang } = useT()
  if (!algos.length) return <span className="faint">—</span>
  return <span className="cat-algos">
    {algos.slice(0, n).map(id => {
      const a = m.idx.algoById.get(id)
      const q = a?.quantum ?? 'unknown'
      return <a key={id} href={href(lang, 'primitive', id)} title={`${a?.name ?? id} · ${t(quantumKeys[q])}`} onClick={e => e.stopPropagation()}>
        <i style={{ background: qColor(q) }} /><span className="ellipsis">{a?.name ?? id}</span></a>
    })}
    {algos.length > n && <span className="muted small">+{algos.length - n}</span>}
  </span>
}

/** Project cell; an id missing from summary.json (stale cache across files) renders as plain text. */
export function ProjectCell({ m, id }: { m: Model; id: string }) {
  const p = m.idx.projectById.get(id)
  if (!p) return <span className="mono">{id}</span>
  return <span className="cell-strong"><ProjectName id={id} name={p.name} size={16} /></span>
}

export function SignalChips({ signals }: { signals: string[] }) {
  const { t } = useT()
  return <span className="eth-signals">
    {signals.map(s => <span key={s} className={`chip eth-sig-${s}`} title={t(`eth.sig.${s}.d`)}>{t(`eth.sig.${s}`)}</span>)}
  </span>
}

export function Row({ q, children, more, moreLabel }: { q: string; children: ReactNode; more?: string; moreLabel?: string }) {
  const { t } = useT()
  return (
    <div className="report-row">
      <dt>{q}</dt>
      <dd className="bld-answer">
        {children}
        {more && <a className="bld-more" href={more}>{moreLabel ?? t('eth.more')} →</a>}
      </dd>
    </div>
  )
}
