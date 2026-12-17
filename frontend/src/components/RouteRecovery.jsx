import { Component } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CatalogPage from './CatalogPage';

export const RouteRecovery = ({ failed = false }) => {
  const { t } = useTranslation();
  return <CatalogPage bodyClassName="workbench workspace" title={t(failed ? 'recoveryUi.routeFailed' : 'recoveryUi.unknownRoute')}><section className="step-view recovery-view">
    <svg viewBox="0 0 250 120" width="250" aria-hidden="true" stroke="currentColor">
      <path d="M6 6h142v60H6Z" fill="#e1bb88" />
      <path d="M6 69h142v45H6ZM76 69v45" fill="#9dbbb1" />
      <path d="M151 69h77v45h-77Z" fill="#d7a47f" />
      <g fill="none" stroke="var(--accent)" strokeWidth="2">
        <path d="M151 6h93v60h-93Z" strokeDasharray="5 4" />
        <path d="M190 29a8 8 0 1 1 12 7q-5 3-5 8m0 5v2" strokeWidth="3" />
      </g>
    </svg>
    <h1 className="step-h1" tabIndex={-1}>{t(failed ? 'recoveryUi.routeFailed' : 'recoveryUi.unknownRoute')}</h1>
    {failed && <button type="button" className="btn" onClick={() => window.location.reload()}>{t('recoveryUi.reload')}</button>}
    {' '}<Link to="/" className="btn">{t('recoveryUi.home')}</Link>
    {' '}<Link to="/help" className="btn-text">{t('common.help')}</Link>
  </section></CatalogPage>;
};

class Boundary extends Component {
  state = { failed: false, routeKey: null };
  static getDerivedStateFromProps({ routeKey }, state) {
    return routeKey !== state.routeKey ? { failed: false, routeKey } : null;
  }
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <RouteRecovery failed /> : this.props.children; }
}

export const RouteErrorBoundary = ({ children }) => {
  const { pathname, search, hash } = useLocation();
  return <Boundary routeKey={`${pathname}${search}${hash}`}>{children}</Boundary>;
};
