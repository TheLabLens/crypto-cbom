import { evidenceKinds, type Indexed, type ProjectDetail } from '../data'
import { useT } from '../i18n'
import { downloadCsv } from '../lib/csv'
import { href } from '../router'
import { CodeBlock } from './CodeBlock'

/** "Use this data": the shard, the CycloneDX file, a primitives CSV and the MCP calls (design §6.5). */
export function UseData({ d, idx }: { d: ProjectDetail; idx: Indexed }) {
  const { t, lang, family } = useT()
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
  return (
    <div className="use-data">
      <div className="use-strip">
        <a className="use-tile" href={`./data/project/${encodeURIComponent(id)}.json`} target="_blank" rel="noopener noreferrer">
          <span className="use-title">{t('use.json')} <span className="arrow">↗</span></span><span className="muted small">{t('use.json.d')}</span>
        </a>
        <a className="use-tile" href={`./data/cyclonedx/${encodeURIComponent(id)}.cdx.json`} download>
          <span className="use-title">{t('p.cdx')} <span className="arrow">↓</span></span><span className="muted small">{t('use.cdx.d')}</span>
        </a>
        <button type="button" className="use-tile" onClick={csv} data-testid="export-csv">
          <span className="use-title">{t('use.csv')} <span className="arrow">↓</span></span><span className="muted small">{t('use.csv.d')}</span>
        </button>
      </div>
      <h3 className="sub-h">{t('use.mcp')}</h3>
      <p className="muted small">{t('use.mcp.d')} <a href={href(lang, 'data', '', { section: 'mcp' })}>{t('use.setup')} →</a></p>
      <CodeBlock code={mcp} label={t('use.mcp')} />
    </div>
  )
}
