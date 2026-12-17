import { useState } from 'react'
import { DataTable, type Column } from '../components/DataTable'
import { ExportButton } from '../components/ExportButton'
import { Switch } from '../components/kit'
import { KV } from '../components/KV'
import { Panel } from '../components/Panel'
import { GradeBadge } from '../components/report'
import { Loading, Notice, PageHead, QuantumChip, StatStrip, useAsync } from '../components/ui'
import { GRADES, loadIndexed, loadLibs, loadLibVersions, type LibVersions } from '../data'
import { useT } from '../i18n'
import { slug } from '../lib/csv'
import { intakeUrlWith } from '../nav'
import { href, navigate } from '../router'
import { useStore } from '../store'

interface Dep { id: string; name: string; category: string; alone: boolean; v: string[] | null; production: boolean }

export default function LibraryPage({ id }: { id: string }) {
  const libs = useAsync(loadLibs, [])
  const idx = useAsync(loadIndexed, [])
  // Versions and single-point flags fill in when lib-versions.json resolves; the page does not wait for it.
  const lv = useAsync<LibVersions>(loadLibVersions, [])
  const { t, lang, category } = useT()
  const mode = useStore((s) => s.mode)
  // Non-production users are listed only on request, so the default table is the production dependents (design §5.12).
  const [nonprod, setNonprod] = useState(false)
  if (!libs.data || !idx.data) return <Loading error={libs.error ?? idx.error} />
  const l = libs.data.find((x) => x.id === id)
  if (!l) return <Loading error={new Error(id)} />
  const data = idx.data
  const users = lv.data?.[l.id]
  // Fallback when the file fails: the top-50 summary list (correct for those, empty otherwise).
  const spFallback = new Set(lv.error ? data.summary.single_points.find((s) => s.lib === l.id)?.projects ?? [] : [])
  const prodIds = new Set(l.projects)
  const extra = l.nonprod.filter((p) => !prodIds.has(p))
  const dep = (p: string, production: boolean): Dep => {
    const pr = data.projectById.get(p)
    return { id: p, name: pr?.name ?? p, category: pr?.category ?? '', production,
      alone: production && (lv.error ? spFallback.has(p) : !!users?.[p]?.alone), v: lv.data ? users?.[p]?.v ?? [] : null }
  }
  const deps: Dep[] = [...l.projects.map((p) => dep(p, true)), ...(nonprod ? extra.map((p) => dep(p, false)) : [])]
  const aloneN = lv.data ? Object.values(users ?? {}).filter((e) => e.alone).length : lv.error ? spFallback.size : null
  const score = (p: string) => data.scores.get(p)
  const cols: Column<Dep>[] = [
    { key: 'name', header: t('tbl.name'), width: 'minmax(150px, 1.6fr)', render: (r) => <span className="cell-strong">{r.name}</span>, sort: (r) => r.name.toLowerCase() },
    { key: 'cat', header: t('tbl.type'), width: '130px', render: (r) => <span className="muted">{category(r.category)}</span>, sort: (r) => r.category },
    { key: 'grade', header: t('tbl.grade'), width: '76px', render: (r) => <GradeBadge grade={score(r.id)?.grade ?? null} scope={score(r.id)?.scope} size="sm" />,
      sort: (r) => { const s = score(r.id); return s?.grade ? GRADES.indexOf(s.grade) : 9 } },
    { key: 'alone', header: t('lib.alone'), width: '120px', render: (r) => r.alone ? <span className="chip dot" style={{ ['--c' as string]: 'var(--q-shor)' }}>{t('lib.aloneChip')}</span> : <span className="faint">—</span>, sort: (r) => Number(r.alone) },
    { key: 'v', header: t('lib.versions'), width: 'minmax(160px, 1.4fr)', render: (r) => r.v == null ? <span className="faint">…</span> : r.v.length ? <span className="mono small ellipsis" title={r.v.join(', ')}>{r.v.join(', ')}</span> : <span className="faint">—</span> },
    { key: 'prod', header: t('lib.col.production'), width: '120px', render: (r) => <span className={r.production ? 'muted' : 'faint'}>{r.production ? t('csv.yes') : t('csv.no')}</span>, sort: (r) => Number(r.production) },
  ]
  const ecoSlug = slug(l.eco || l.id.match(/^pkg:([^/]+)/)?.[1] || 'lib')
  return (
    <div className="page">
      <PageHead kicker={`${t('kind.library')} · ${l.eco}`} title={<span className="mono">{l.name}</span>}>
        <div className="head-actions">
          <a className="btn primary" href={href(lang, 'atlas', '', { focus: `library:${l.id}` })}>{t('p.inAtlas')} <span className="arrow">→</span></a>
          <a className="btn" href={intakeUrlWith('security', { affected: l.id })} target="_blank" rel="noopener noreferrer">{t('lib.security')} <span className="arrow">↗</span></a>
          <a className="btn" href={intakeUrlWith('mapping', { target_id: l.id })} target="_blank" rel="noopener noreferrer">{t('lib.mapping')} <span className="arrow">↗</span></a>
        </div>
      </PageHead>
      <StatStrip items={[[l.algos.length, t('stat.primitives')], [l.projects.length, t('l.projects')], [aloneN, t('lib.stat.alone')], [l.nonprod.length, t('l.nonprod')]]} />
      {lv.error && <Notice>{t('lib.failed')}</Notice>}
      <Panel className="fact-sheet" title={t('fact.sheet')}>
        <KV cols={2} items={[
          { k: t('l.eco'), v: l.eco || <span className="faint">—</span> },
          { k: t('l.repo'), v: l.repo ? <a href={l.repo}>{l.repo.replace('https://', '')}</a> : <span className="faint">—</span> },
          ...(mode === 'expert' ? [{ k: t('lib.id'), v: <span className="mono small">{l.id}</span>, wide: true }] : []),
          { k: t('l.algos'), wide: true, v: l.algos.length ? <span className="kv-inline">{l.algos.map((a) => {
            const al = data.algoById.get(a)
            return <span key={a}><a className="cell-strong" href={href(lang, 'primitive', a)}>{al?.name ?? a}</a> {al && <QuantumChip q={al.quantum} />}</span>
          })}</span> : <span className="faint">—</span> },
        ]} />
      </Panel>
      <section className="section">
        <div className="section-head stack-narrow">
          <div><h2 className="sub-h">{t('l.projects')}</h2><p className="muted small">{t('lib.versions.d')}</p></div>
          <div className="head-actions">
            {l.nonprod.length > 0 && <Switch checked={nonprod} onChange={setNonprod} label={t('lib.nonprod.switch', { n: extra.length })} />}
            <ExportButton view={`library-${ecoSlug}-${slug(l.name)}`} releaseDate={data.summary.generated_at.slice(0, 10)} count={deps.length}
              head={['projectId', 'project', 'type', 'grade', 'alone', 'versions', 'production'].map((k) => t(`csv.${k}`))}
              rows={() => deps.map((r) => [r.id, r.name, category(r.category), score(r.id)?.grade ?? '', r.alone ? t('csv.yes') : t('csv.no'), (r.v ?? []).join('; '), r.production ? t('csv.yes') : t('csv.no')])} />
          </div>
        </div>
        {deps.length
          ? <DataTable testid="dependents-table" rows={deps} columns={cols} rowKey={(r) => r.id} onRow={(r) => navigate(href(lang, 'project', r.id))} initialSort={{ key: 'alone', desc: true }} maxHeight={520} minWidth={760} sticky={1} />
          : <p className="faint">{t('l.noProd')}</p>}
      </section>
    </div>
  )
}
