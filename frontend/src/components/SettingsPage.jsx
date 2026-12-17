import { lazy, Suspense, useRef } from 'react';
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
  const catalogue = useRef(null);

  return (
    <CatalogPage bodyClassName="workbench workspace settings-page planner-input">
      <header className="settings-header">
        <h1 className="step-h1">{t('common.settings')}</h1>
        {editsCatalogue && <button className="btn" type="button" onClick={() => {
          catalogue.current.focus({ preventScroll: true });
          catalogue.current.scrollIntoView();
        }}>
          {t('boardUi.productCatalogue')}
        </button>}
      </header>
      <UserSettings />
      {editsCatalogue && (
        <SectionCard id="product-catalogue" sectionRef={catalogue} title={t('boardUi.productCatalogue')}>
          <Suspense fallback={null}><AdminCatalogue /></Suspense>
        </SectionCard>
      )}
    </CatalogPage>
  );
};

export default SettingsPage;
