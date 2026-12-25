import { RiskTag } from '../components/Metrics'
import { TrackListPage } from '../components/TrackListPage'
import { AiStatus, useTrackColumns } from '../components/trackColumns'
import { useT } from '../i18n'
import { quantumTags, zkRoles } from '../lib/track'
import { useStore } from '../store'

export default function Zk() {
  const { t } = useT()
  const mode = useStore((s) => s.mode)
  const { grade, primitives, evidence, csv, primitiveField } = useTrackColumns()
  return <TrackListPage track="zk" description={() => t(`zk.${mode}`)} nameHeader={t('zk.name')}
    tabs={[
      { key: 'all', label: t('filter.all'), matches: () => true },
      { key: 'framework', label: t('zk.framework'), matches: ({ p }) => p.category === 'ZK' },
      { key: 'privacy', label: t('zk.privacy'), matches: ({ p }) => p.category === 'Privacy' },
    ]}
    columns={[
      grade, primitives(t('zk.proof')),
      { key: 'ai', header: t('zk.ai'), width: 'minmax(165px, 1.3fr)',
        sort: ({ ai }) => ai === 'parameter_sensitive' ? 2 : ai ? 1 : 0,
        render: (row) => <AiStatus row={row} /> },
      { key: 'quantum', header: t('zk.quantum'), width: 'minmax(214px, 1.65fr)',
        sort: ({ shor }) => shor.length,
        render: (row) => <div className="track-pair">{quantumTags(row).map((key) => key === 'stark'
          ? <RiskTag key={key} kind="unknown" label={t('zk.stark')} />
          : <RiskTag key={key} kind={key} label={t(`zk.${key}`)} />)}</div> },
      { ...evidence, header: t('zk.role'), width: 'minmax(182px, 1.45fr)',
        render: (row) => {
          const roles = zkRoles(row)
          return <div className="track-pair">
            <span className="ellipsis" title={roles.join(' · ')}>{t(`purpose.${roles[0] ?? 'other'}`)}</span>
            {evidence.render(row)}
          </div>
        } },
    ]} csv={csv(primitiveField, [t('zk.ai'), ({ ai }) => ai ?? 'unassessed'],
      [t('zk.quantum'), (row) => quantumTags(row).join(' ')], [t('type.col.parts'), (row) => zkRoles(row).join(' ')])} />
}
