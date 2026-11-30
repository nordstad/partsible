import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import CatalogPage from './CatalogPage';
import { useAuth } from '../contexts/AuthContext';
import { SELF_HOSTED_URL, isStaticMode } from '../utils/mode';
import UserProjectsContent from './UserProjectsContent';

// Literal comparison, so a normal build drops the panel and the runtime behind it.
const BackupPanel = import.meta.env.VITE_PARTSIBLE_MODE === 'static' ? lazy(() => import('./lite/BackupPanel')) : null;

const UserDashboard = () => {
  const { t } = useTranslation();
  const { user, singleUser } = useAuth();
  const { groupId } = useParams();
  const inProject = Boolean(groupId);

  return (
    <CatalogPage bodyClassName={inProject ? '' : 'dashboard-body'}>
      {!inProject && (
        <>
          <h1 className="step-h1">{t('common.myProjects')}</h1>
          {isStaticMode() && (
            <p className="synthetic" role="note" style={{ marginBottom: '14px' }}>
              {t('lite.selfHostedNote.text')}{' '}
              <a href={SELF_HOSTED_URL} target="_blank" rel="noopener noreferrer">{t('lite.selfHostedNote.cta')}</a>
            </p>
          )}
          {!isStaticMode() && !singleUser && (
            <dl className="job-block" style={{ marginBottom: '24px' }}>
              <div className="job-cell" style={{ flex: '1 1 260px' }}>
                 <dt>{t('ui.account')}</dt>
                <dd>{user?.email}</dd>
              </div>
            </dl>
          )}
        </>
      )}

      <UserProjectsContent groupId={groupId} />

      {!inProject && BackupPanel && isStaticMode() && (
        <div style={{ marginTop: '28px' }}>
          <Suspense fallback={null}><BackupPanel /></Suspense>
        </div>
      )}

    </CatalogPage>
  );
};

export default UserDashboard;
