import { evidenceKinds, type Indexed, type ProjectDetail } from '../data'
import { useT } from '../i18n'
import { downloadCsv } from '../lib/csv'
import { href } from '../router'
import { CodeBlock } from './CodeBlock'
import { Panel } from './Panel'

/** "Use this data": one table of the shard, the CycloneDX file and a primitives CSV, then the MCP calls (design §5.13). */
export function UseData({ d, idx }: { d: ProjectDetail; idx: Indexed }) {
  const { t, lang, num, family } = useT()
  const id = d.project.project_id
  const mcp = `{ "tool": "get_project_report", "arguments": { "project_id": ${JSON.stringify(id)}, "lang": "${lang}" } }\n`
    + `{ "tool": "get_project_scores", "arguments": { "project_id": ${JSON.stringify(id)} } }`
  const masks = idx.masks.get(id) ?? new Map<string, number>()
  const csv = () => downloadCsv(`project-${id}-primitives`, idx.summary.generated_at.slice(0, 10),
    ['primitiveId', 'name', 'family', 'quantum', 'evidence'].map((k) => t(`csv.${k}`)),
    [...masks].map(([a, m]) => {
      const al = idx.algoById.get(a)
      return [a, al?.name ?? a, al ? family(al.family) : '', al ? t(`q.${al.quantum}`) : '', evidenceKinds(m).map((k) => t(`ev.${k}`)).join('; ')]
    }))
  // Fill a "{n} …" template, rendering each count as a .num span.
  const fill = (template: string, vars: Record<string, number>) =>
    template.split(/(\{\w+\})/).map((part, i) => {
      const m = /^\{(\w+)\}$/.exec(part)
      return m && vars[m[1]] != null ? <span key={i} className="num">{num(vars[m[1]])}</span> : part
    })
  return (
    <div className="use-data">
      <Panel flush>
        <table className="table use-table">
          <thead><tr><th>{t('use.col.format')}</th><th>{t('use.col.contents')}</th><th className="r">{t('use.col.action')}</th></tr></thead>
          <tbody>
            <tr>
              <td className="cell-strong">{t('use.json')}</td>
              <td className="muted">{fill(t('use.json.n'), { components: d.components.length, primitives: Object.keys(d.primitives).length, repos: d.repos.length })}</td>
              <td className="r"><a className="btn sm" href={`./data/project/${encodeURIComponent(id)}.json`} target="_blank" rel="noopener noreferrer">{t('use.open')} <span className="arrow">↗</span></a></td>
            </tr>
            <tr>
              <td className="cell-strong">{t('use.cdx')}</td>
              <td className="muted">{t('use.cdx.d')}</td>
              <td className="r"><a className="btn sm" href={`./data/cyclonedx/${encodeURIComponent(id)}.cdx.json`} download>{t('use.download')} <span className="arrow">↓</span></a></td>
            </tr>
            <tr>
              <td className="cell-strong">{t('use.csv')}</td>
              <td className="muted">{fill(t('use.csv.n'), { n: masks.size })}</td>
              <td className="r"><button type="button" className="btn sm" onClick={csv} data-testid="export-csv">{t('use.download')} <span className="arrow">↓</span></button></td>
            </tr>
          </tbody>
        </table>
      </Panel>
      <h3 className="sub-h">{t('use.mcp')}</h3>
      <p className="muted small">{t('use.mcp.d')} <a href={href(lang, 'data', '', { section: 'mcp' })}>{t('use.setup')} →</a></p>
      <CodeBlock code={mcp} label={t('use.mcp')} />
    </div>
  )
}
