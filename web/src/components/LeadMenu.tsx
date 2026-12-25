import * as RMenu from '@radix-ui/react-dropdown-menu'
import { Icon } from './Icons'
import { useT } from '../i18n'
import { intakeUrl } from '../nav'
import { href } from '../router'

/** "Suggest a lead or fix" menu in the report header, with the forms prefilled with the project id (design §6.4). */
export function LeadMenu({ projectId }: { projectId: string }) {
  const { t, lang } = useT()
  return (
    <RMenu.Root modal={false}>
      <RMenu.Trigger className="btn lead-trigger" data-testid="lead-menu">
        <Icon name="contribute" size={15} />{t('report.fix')}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      </RMenu.Trigger>
      <RMenu.Portal>
        <RMenu.Content className="k-menu lead-menu" sideOffset={6} align="start">
          {(['dependency', 'security', 'project'] as const).map((k) => (
            <RMenu.Item key={k} asChild className="k-menu-item">
              <a href={intakeUrl(k, projectId)} target="_blank" rel="noopener noreferrer">{t(`ct.${k}`)} <span className="faint">↗</span></a>
            </RMenu.Item>
          ))}
          <RMenu.Separator className="k-menu-sep" />
          <RMenu.Item asChild className="k-menu-item"><a href={href(lang, 'contribute')}>{t('lead.how')} →</a></RMenu.Item>
        </RMenu.Content>
      </RMenu.Portal>
    </RMenu.Root>
  )
}
