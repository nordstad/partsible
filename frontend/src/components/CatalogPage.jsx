import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useDarkMode } from '../hooks/useDarkMode';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useProjectDraft } from '../contexts/ProjectDraft';
import { LANGUAGES } from '../i18n/languages';
import AuthModal from './auth/AuthModal';
import CoffeeLink from './lite/CoffeeLink';
import { modalTrigger } from './Modal';
import { isStaticMode } from '../utils/mode';
import { focusDestination } from '../utils/focusDestination';
import { useActionDisclosure } from '../hooks/useActionDisclosure';

/*
  The frame every page sits in: one plain top nav, on every page. No trim
  edge, no second index — this is the only navigation, so a tool is always
  one click away without hunting for a second way back to it.
*/

const NAV_BUTTON_RESET = { background: 'none', border: 0, borderBottom: '2px solid transparent', font: 'inherit', cursor: 'pointer' };

const HELP_ICON = <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14" /><path d="M12 17.5h.01" /></>;
const ADMIN_ICON = <><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>;
const SETTINGS_ICON = <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>;

const BASE_NAV_LINKS = [
  { path: '/cutting', label: 'common.boardCutting' },
  { path: '/sheet-cutting', label: 'common.sheetCutting' },
  { path: '/tile-layout', label: 'common.tileLayout' },
  { path: '/wallpaper', label: 'common.wallpaperPlanner' },
  { path: '/model-cutlist', label: 'common.modelCutlist' },
  { path: '/help', label: 'common.help', icon: HELP_ICON },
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
  const { open: accountOpen, setOpen: setAccountOpen, id: accountId, container: accountContainer } = useActionDisclosure();
  const isCurrent = (path) => pathname === path || pathname.startsWith(`${path}/plan/`);
  const { user, isAuthenticated, logout, needsSetup, singleUser, setupCheckError, authStorageError } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const lite = isStaticMode();
  const { plan } = useProjectDraft();
  const routeKey = pathname === '/' ? 'accessibilityUi.homeTitle'
    : pathname.startsWith('/dashboard/project/') ? 'ui.project'
      : pathname === '/dashboard' ? 'common.myProjects'
        : pathname === '/admin' ? 'common.admin'
          : pathname === '/settings' ? 'common.settings'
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
    setAccountOpen(false);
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
      // Hiding the desktop panel can blur its focused control before resize fires.
      const accountWasOpen = !!accountContainer.ref.current?.querySelector('.app-nav-account-options');
      setMenuOpen(false);
      setAccountOpen(false);
      if (compact && (accountWasOpen || navPanel.current?.contains(document.activeElement))) {
        menuButton.current?.focus();
      } else if (accountWasOpen || accountContainer.ref.current?.contains(document.activeElement)) {
        accountContainer.ref.current.querySelector('button')?.focus();
      }
    };
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Settings holds the defaults and, for whoever edits it, the catalogue; Admin
  // is only user management, so only a multi-user instance has it.
  const navLinks = [
    ...BASE_NAV_LINKS,
    ...(!lite && !singleUser && user?.is_admin ? [{ path: '/admin', label: 'common.admin', icon: ADMIN_ICON }] : []),
    // Accounts reach Settings from the account menu; without one it is an icon.
    ...(lite || singleUser ? [{ path: '/settings', label: 'common.settings', icon: SETTINGS_ICON }] : []),
  ];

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
            <img src={`${import.meta.env.BASE_URL}${isDark ? 'partsible-symbol-dark.svg' : 'partsible-symbol-flat.svg'}`} alt="" width="30" height="30" />
            <span>partsible</span>
          </Link>
          <div ref={navPanel} id="app-navigation" className={`app-nav-panel${menuOpen ? ' is-open' : ''}`} onClick={(event) => {
            if (event.target.closest('a')) {
              setMenuOpen(false);
              setAccountOpen(false);
            }
          }}>
            <div className="app-nav-links">
              {navLinks.filter(l => !l.icon).map(l => (
                <Link
                  key={l.path}
                  to={l.path}
                  className={`app-nav-link ${isCurrent(l.path) ? 'is-current' : ''}`}
                  aria-current={isCurrent(l.path) ? 'page' : undefined}
                >
                  <span>{t(l.label)}</span>
                </Link>
              ))}
            </div>
            <div className="app-nav-right">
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
              {navLinks.filter(l => l.icon).map(l => (
                <Link
                  key={l.path}
                  to={l.path}
                  className={`app-nav-utility${isCurrent(l.path) ? ' is-current' : ''}`}
                  aria-current={isCurrent(l.path) ? 'page' : undefined}
                  title={t(l.label)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{l.icon}</svg>
                  <span className="sr-only">{t(l.label)}</span>
                </Link>
              ))}
              {authStorageError ? (
                <span className="app-nav-link app-nav-status">{t('common.authStorageUnavailable')}</span>
              ) : lite || singleUser ? (
                <Link to="/dashboard" className={`app-nav-projects ${isCurrent('/dashboard') ? 'is-current' : ''}`} title={t('common.myProjects')} aria-label={t('common.myProjects')} aria-current={isCurrent('/dashboard') ? 'page' : undefined}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Z" />
                  </svg>
                </Link>
              ) : isAuthenticated ? (
                <div {...accountContainer} className="app-nav-account">
                  <button
                    type="button"
                    className={`app-nav-account-trigger${isCurrent('/dashboard') ? ' is-current' : ''}`}
                    aria-label={`${t('common.account')}: ${user.email}`}
                    title={`${t('common.account')}: ${user.email}`}
                    aria-expanded={accountOpen}
                    aria-controls={accountOpen ? accountId : undefined}
                    onClick={() => setAccountOpen(!accountOpen)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
                    </svg>
                  </button>
                  {accountOpen && (
                    <div id={accountId} className="app-nav-account-options">
                      <p>{user.email}</p>
                      <Link to="/dashboard" aria-current={isCurrent('/dashboard') ? 'page' : undefined}>{t('common.myProjects')}</Link>
                      <Link to="/settings" aria-current={isCurrent('/settings') ? 'page' : undefined}>{t('common.settings')}</Link>
                      <button type="button" onClick={() => { logout(); setAccountOpen(false); }}>{t('common.signOut')}</button>
                    </div>
                  )}
                </div>
              ) : setupCheckError ? (
                <span className="app-nav-link app-nav-status" title={t('common.apiUnavailableTitle')}>
                  {t('common.apiUnavailable')}
                </span>
              ) : (
                <button type="button" className="app-nav-link" style={NAV_BUTTON_RESET} onClick={modalTrigger(() => setAuthModalOpen(true))}>{t('common.signIn')}</button>
              )}
            </div>
          </div>
          {import.meta.env.VITE_PARTSIBLE_MODE === 'static' && <CoffeeLink />}
          <DayNight isDark={isDark} setIsDark={setIsDark} t={t} />
          <button ref={menuButton} type="button" className="app-nav-menu"
            aria-label={t(menuOpen ? 'common.closeMenu' : 'common.openMenu')}
            aria-expanded={menuOpen} aria-controls="app-navigation"
            onClick={() => { setMenuOpen(!menuOpen); setAccountOpen(false); }}>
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
        {plan && <p className="mb-4"><Link className="btn-text" to="/ai">← {t('ai.back')}</Link></p>}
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
