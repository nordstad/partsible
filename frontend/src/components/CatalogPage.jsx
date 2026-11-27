import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDarkMode } from '../hooks/useDarkMode';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LANGUAGES } from '../i18n/languages';
import AuthModal from './auth/AuthModal';
import { modalTrigger } from './Modal';
import { isStaticMode } from '../utils/mode';
import { focusDestination } from '../utils/focusDestination';

/*
  The frame every page sits in: one plain top nav, on every page. No trim
  edge, no second index — this is the only navigation, so a tool is always
  one click away without hunting for a second way back to it.
*/

const NAV_BUTTON_RESET = { background: 'none', border: 0, borderBottom: '2px solid transparent', font: 'inherit', cursor: 'pointer' };

const BASE_NAV_LINKS = [
  { path: '/cutting', label: 'common.boardCutting' },
  { path: '/sheet-cutting', label: 'common.sheetCutting' },
  { path: '/tile-layout', label: 'common.tileLayout' },
  { path: '/wallpaper', label: 'common.wallpaperPlanner' },
  { path: '/model-cutlist', label: 'common.modelCutlist' },
  { path: '/help', label: 'common.help' },
];

const DayNight = ({ isDark, setIsDark, t }) => (
  <button
    type="button"
    onClick={() => setIsDark(!isDark)}
    className="app-nav-theme"
    aria-label={isDark ? t('common.dayEdition') : t('common.nightEdition')}
    aria-pressed={isDark}
    title={isDark ? t('common.dayEdition') : t('common.nightEdition')}
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      {isDark ? (
        <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>
      ) : (
        <path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z" />
      )}
    </svg>
  </button>
);

const CatalogPage = ({ children, bodyClassName = '', title }) => {
  const { t } = useTranslation();
  const [isDark, setIsDark] = useDarkMode();
  const { changeLanguage, language } = useLanguage();
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const main = useRef(null);
  const nav = useRef(null);
  const menuButton = useRef(null);
  const navPanel = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const isCurrent = (path) => pathname === path;
  const { user, isAuthenticated, logout, needsSetup, singleUser, setupCheckError, authStorageError } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const lite = isStaticMode();
  const routeKey = pathname === '/' ? 'accessibilityUi.homeTitle'
    : pathname.startsWith('/dashboard/project/') ? 'ui.project'
      : pathname === '/dashboard' ? 'common.myProjects'
        : pathname === '/admin' ? (singleUser ? 'catalogueAdmin.tab.catalogue' : 'common.admin')
          : pathname === '/catalogue' ? 'lite.catalogue.title'
            : BASE_NAV_LINKS.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))?.label
              || 'recoveryUi.unknownRoute';
  useEffect(() => {
    document.title = `${title || t(routeKey)} — Partsible`;
  }, [title, routeKey, t]);
  useLayoutEffect(() => {
    const element = nav.current;
    const update = () => element.parentElement.style.setProperty('--app-nav-height', `${element.getBoundingClientRect().height}px`);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    setMenuOpen(false);
    if (hash && document.getElementById(hash.slice(1))) return;
    focusDestination(main.current?.querySelector('h1') || main.current, { scroll: false });
    if (navigationType !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' });
    // Query consumption and repricing are not route transitions.
  }, [pathname]);
  useEffect(() => {
    let compact = window.innerWidth <= 1100;
    const update = () => {
      const nextCompact = window.innerWidth <= 1100;
      if (nextCompact === compact) return;
      compact = nextCompact;
      setMenuOpen(false);
      if (compact && navPanel.current?.contains(document.activeElement)) {
        menuButton.current?.focus();
      }
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const navLinks = lite
    ? [...BASE_NAV_LINKS, { path: '/catalogue', label: 'lite.catalogue.title' }]
    : user?.is_admin
      // With no accounts the admin page is only the catalogue editor.
      ? [...BASE_NAV_LINKS, { path: '/admin', label: singleUser ? 'catalogueAdmin.tab.catalogue' : 'common.admin' }]
      : BASE_NAV_LINKS;

  return (
    <div className="cat-page">
      <a className="skip-link" href="#main-content" onClick={(event) => {
        event.preventDefault();
        focusDestination(main.current);
      }}>{t('accessibilityUi.skipContent')}</a>
      <nav ref={nav} className="app-nav" aria-label={t('common.mainNavigation')} onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="app-nav-row">
          <Link to="/" className="app-wordmark">
            <img src={`${import.meta.env.BASE_URL}${isDark ? 'partsible-symbol-dark.svg' : 'partsible-symbol-flat.svg'}`} alt="" className="h-5 w-5" />
            partsible
          </Link>
          <div ref={navPanel} id="app-navigation" className={`app-nav-panel${menuOpen ? ' is-open' : ''}`} onClick={(event) => {
            if (event.target.closest('a')) setMenuOpen(false);
          }}>
            <div className="app-nav-links">
              {navLinks.map(l => (
                <Link
                  key={l.path}
                  to={l.path}
                  className={`app-nav-link ${isCurrent(l.path) ? 'is-current' : ''}`}
                  aria-current={isCurrent(l.path) ? 'page' : undefined}
                >
                  {t(l.label)}
                </Link>
              ))}
            </div>
            <div className="app-nav-right">
              {authStorageError ? (
                <span className="app-nav-link">{t('common.authStorageUnavailable')}</span>
              ) : lite || singleUser ? (
                <Link to="/dashboard" className={`app-nav-link ${isCurrent('/dashboard') ? 'is-current' : ''}`}>
                  {t('common.myProjects')}
                </Link>
              ) : isAuthenticated ? (
                <>
                  <Link to="/dashboard" className={`app-nav-link app-nav-user ${isCurrent('/dashboard') ? 'is-current' : ''}`} title={user.email}>
                    {user.email}
                  </Link>
                  <button type="button" className="app-nav-link" style={NAV_BUTTON_RESET} onClick={logout}>{t('common.signOut')}</button>
                </>
              ) : setupCheckError ? (
                <span className="app-nav-link" title={t('common.apiUnavailableTitle')}>
                  {t('common.apiUnavailable')}
                </span>
              ) : (
                <button type="button" className="app-nav-link" style={NAV_BUTTON_RESET} onClick={modalTrigger(() => setAuthModalOpen(true))}>{t('common.signIn')}</button>
              )}
              <label className="sr-only" htmlFor="language-select">{t('common.language')}</label>
              <select
                id="language-select"
                className="form-select app-nav-language"
                value={language}
                onChange={(event) => changeLanguage(event.target.value)}
                aria-label={t('common.language')}
              >
                {LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
          </div>
          <DayNight isDark={isDark} setIsDark={setIsDark} t={t} />
          <button ref={menuButton} type="button" className="app-nav-menu"
            aria-label={t(menuOpen ? 'common.closeMenu' : 'common.openMenu')}
            aria-expanded={menuOpen} aria-controls="app-navigation"
            onClick={() => setMenuOpen(!menuOpen)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d={menuOpen ? 'M6 6l12 12M6 18 18 6' : 'M4 6h16M4 12h16M4 18h16'} />
            </svg>
          </button>
        </div>
      </nav>
      <main ref={main} id="main-content" tabIndex={-1} className={`cat-body ${bodyClassName}`}>
        {authStorageError && (
          <section className="alert-danger auth-storage-alert" role="alert" aria-labelledby="auth-storage-heading" style={{ marginBottom: '24px', maxWidth: '70ch' }}>
            <h2 id="auth-storage-heading" className="section-title" style={{ marginBottom: '10px' }}>{t('common.authStorageUnavailable')}</h2>
            <p style={{ marginBottom: '16px' }}>{t('common.authStorageDescription')}</p>
            <button type="button" className="btn" onClick={() => window.location.reload()}>{t('common.authStorageRetry')}</button>
          </section>
        )}
        {children}
      </main>
      {!lite && !setupCheckError && !authStorageError && (
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialMode={needsSetup ? 'register' : 'login'}
          isFirstRun={needsSetup}
        />
      )}
    </div>
  );
};

export default CatalogPage;
