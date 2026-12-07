import { useMemo } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { Loading, PageHead, StatStrip, useAsync } from '../components/ui'
import { loadIndexed, loadLibs } from '../data'
import { useT } from '../i18n'
import { href, navigate } from '../router'

interface Hit { kind: 'project' | 'library' | 'primitive'; id: string; name: string; reason: string }

export default function LensPage({ id }: { id: string }) {
  const idx = useAsync(loadIndexed, [])
  const libs = useAsync(loadLibs, [])
  const { t, lang, num } = useT()
  const lens = idx.data?.summary.lenses.find((l) => l.id === id)
  const hits = useMemo<Hit[]>(() => {
    if (!lens || !idx.data || !libs.data) return []
    const libName = new Map(libs.data.map((l) => [l.id, l.name]))
    const out: Hit[] = []
    for (const [pid, reason] of lens.nodes.project ?? []) out.push({ kind: 'project', id: pid, name: idx.data.projectById.get(pid)?.name ?? pid, reason })
    for (const [lid, reason] of lens.nodes.crypto_lib ?? []) out.push({ kind: 'library', id: lid, name: libName.get(lid) ?? lid, reason })
    for (const [aid, reason] of lens.nodes.algorithm ?? []) out.push({ kind: 'primitive', id: aid, name: idx.data.algoById.get(aid)?.name ?? aid, reason })
    return out
  }, [lens, idx.data, libs.data])
  if (!idx.data || !libs.data) return <Loading error={idx.error ?? libs.error} />
  if (!lens) return <Loading error={new Error(id)} />
  const cols: Column<Hit>[] = [
    { key: 'kind', header: t('tbl.type'), width: '110px', render: (h) => <span className="tag">{t(`kind.${h.kind}`)}</span>, sort: (h) => h.kind },
    { key: 'name', header: t('tbl.name'), width: 'minmax(180px, 1.5fr)', render: (h) => <span className="cell-strong">{h.name}</span>, sort: (h) => h.name },
    { key: 'reason', header: t('tbl.reason'), width: 'minmax(240px, 3fr)', render: (h) => <span className="muted small ellipsis">{h.reason}</span>, sort: (h) => h.reason },
  ]
  const count = (k: Hit['kind']) => hits.filter((h) => h.kind === k).length
  return (
    <div className="page">
      <PageHead kicker={t('page.lenses')} title={lens.title[lang]} lede={lens.description[lang]}>
        <div className="head-actions">{id === 'ai_math_watch' && <a className="btn" href={href(lang, 'ai-math')}>{t('page.ai-math')}</a>}<a className="btn primary" href={href(lang, 'atlas')}>{t('lens.open')} <span className="arrow">→</span></a></div>
      </PageHead>
      <StatStrip items={[[count('project'), t('stat.projects')], [count('library'), t('stat.libraries')], [count('primitive'), t('stat.primitives')]]} />
      <h2 className="sub-h">{t('lens.nodes')} · <span className="num">{num(hits.length)}</span></h2>
      <DataTable rows={hits} columns={cols} rowKey={(h) => `${h.kind}:${h.id}`} onRow={(h) => navigate(href(lang, h.kind, h.id))} height={620} />
    </div>
  )
}
