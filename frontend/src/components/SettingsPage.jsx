import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import CatalogPage from './CatalogPage';
import UserSettings from './UserSettings';
import { SectionCard } from './FormField';
import { useAuth } from '../contexts/AuthContext';
import { isStaticMode } from '../utils/mode';

const AdminCatalogue = lazy(() => import('./AdminCatalogue'));

/*
  The rarely changed things, off the project dashboard: the defaults every
  planner starts from, and the product catalogue. Lite's one user and an
  instance admin edit the catalogue here; everyone else picks its country in
  the defaults.
*/
const SettingsPage = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const editsCatalogue = isStaticMode() || user?.is_admin;

  return (
    <CatalogPage bodyClassName="settings-page planner-input">
      <h1 className="step-h1">{t('common.settings')}</h1>
      <UserSettings />
      {editsCatalogue && (
        <SectionCard id="product-catalogue" title={t('boardUi.productCatalogue')}>
          <Suspense fallback={null}><AdminCatalogue /></Suspense>
        </SectionCard>
      )}
    </CatalogPage>
  );
};

export default SettingsPage;
