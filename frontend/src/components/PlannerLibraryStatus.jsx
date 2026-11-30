import { useTranslation } from 'react-i18next';

export default function PlannerLibraryStatus({ library, children }) {
  const { t } = useTranslation();
  if (library.loading) return <p role="status">{t('common.loading')}</p>;
  if (library.error) return <div role="alert">
    {t('recoveryUi.libraryUnavailable')}{' '}
    <button type="button" className="btn" onClick={library.retry}>{t('recoveryUi.retry')}</button>
  </div>;
  return children;
}
