import { Fragment } from 'react'
import { Tip } from '../../components/kit'
import { useT } from '../../i18n'
import { pkgName, type chainsTo } from '../../lib/deps'
import { href } from '../../router'
import type { Model } from './model'

const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

/** entry → … → library. Crypto libraries link to their blast-radius view; other packages are plain text. */
export function ChainPath({ m, path, current, inline }: { m: Model; path: number[]; current?: string; inline?: boolean }) {
  const { lang } = useT()
  const ids = path.map(i => m.ix.d.pkgs[i])
  return (
    <span className={`chain-path${inline ? ' inline' : ''}`} title={inline ? ids.map(pkgName).join(' → ') : undefined}>
      {ids.map((id, i) => (
        <Fragment key={`${id}${i}`}>
          {i > 0 && <span className="chain-arrow" aria-hidden="true">→</span>}
          {m.isCrypto(id) && id !== current
            ? <a className="chain-node crypto" href={href(lang, 'builders', '', { tab: 'impact', lib: id })} title={id} onClick={stop} onKeyDown={stop}>{pkgName(id)}</a>
            : <span className={`chain-node${id === current ? ' current' : ''}`} title={id}>{pkgName(id)}</span>}
        </Fragment>
      ))}
    </span>
  )
}

/** Table cell: the shortest chain, a "+k" tip with the others, or a dash when the lockfile records no parent.
 * `alsoVia` marks a chain shown next to a direct use (another repo or manifest of the project declares it directly). */
export function ChainCell({ m, chains, current, alsoVia }: { m: Model; chains: ReturnType<typeof chainsTo>; current?: string; alsoVia?: boolean }) {
  const { t } = useT()
  const [first, ...rest] = chains.paths
  if (!first) return <span className="faint" title={chains.truncated ? t('bld.truncated') : t('bld.noChain')}>—{chains.truncated && ` ${t('bld.truncatedShort')}`}</span>
  const more = chains.total - 1
  return (
    <span className="chain-cell">
      {alsoVia && <span className="chain-also">{t('bld.alsoVia')}</span>}
      <ChainPath m={m} path={first} current={current} inline />
      {(more > 0 || chains.truncated) && (
        <Tip content={<span className="chain-tip">
          {rest.map(p => <span key={p.join(',')}>{p.map(i => pkgName(m.ix.d.pkgs[i])).join(' → ')}</span>)}
          {(chains.total > chains.paths.length || chains.truncated) && <span className="faint">{t('bld.truncated')}</span>}
        </span>}>
          <button type="button" className="chain-more" onClick={stop} onKeyDown={stop}>{more > 0 ? `+${more}` : '…'}</button>
        </Tip>
      )}
    </span>
  )
}
