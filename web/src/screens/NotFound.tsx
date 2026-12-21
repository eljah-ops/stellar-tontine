import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'
import { useI18n } from '../i18n'

export function NotFound() {
  const { t } = useI18n()
  return (
    <EmptyState title={t('notfound.title')} action={<Link to="/" className="btn">{t('notfound.back')}</Link>}>
      {t('notfound.body')}
    </EmptyState>
  )
}
