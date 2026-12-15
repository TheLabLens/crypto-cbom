import { Loading, PageHead, QuantumChip, StatStrip, useAsync } from '../components/ui'
import { loadIndexed, loadLibs } from '../data'
import { useT } from '../i18n'
import { href } from '../router'
import { useStore } from '../store'

export default function LibraryPage({ id }: { id: string }) {
  const libs = useAsync(loadLibs, [])
  const idx = useAsync(loadIndexed, [])
  const { t, lang, category } = useT()
  const mode = useStore((s) => s.mode)
  if (!libs.data || !idx.data) return <Loading error={libs.error ?? idx.error} />
  const l = libs.data.find((x) => x.id === id)
  if (!l) return <Loading error={new Error(id)} />
  const list = (ids: string[]) => (
    <ul className="tag-cloud">
      {ids.map((p) => {
        const pr = idx.data!.projectById.get(p)
        return <li key={p}><a href={href(lang, 'project', p)}>{pr?.name ?? p}<span className="faint"> · {pr && category(pr.category)}</span></a></li>
      })}
    </ul>
  )
  return (
    <div className="page">
      <PageHead kicker={`${t('kind.library')} · ${l.eco}`} title={<span className="mono">{l.name}</span>}>
        <div className="head-meta">{mode === 'expert' && <span className="mono faint">{l.id}</span>}{l.repo && <a href={l.repo}>{l.repo.replace('https://', '')}</a>}</div>
        <div className="head-actions"><a className="btn primary" href={href(lang, 'atlas', '', { focus: `library:${l.id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a></div>
      </PageHead>
      <StatStrip items={[[l.algos.length, t('stat.primitives')], [l.projects.length, t('l.projects')], [l.nonprod.length, t('l.nonprod')]]} />
      <section className="section">
        <h2 className="sub-h">{t('l.algos')}</h2>
        <ul className="plain-list cols">
          {l.algos.map((a) => {
            const al = idx.data!.algoById.get(a)
            return <li key={a}><a className="cell-strong" href={href(lang, 'primitive', a)}>{al?.name ?? a}</a> {al && <QuantumChip q={al.quantum} />}</li>
          })}
        </ul>
      </section>
      <section className="section"><h2 className="sub-h">{t('l.projects')}</h2>{list(l.projects)}</section>
      {l.nonprod.length > 0 && <section className="section"><h2 className="sub-h">{t('l.nonprod')}</h2>{list(l.nonprod)}</section>}
    </div>
  )
}
