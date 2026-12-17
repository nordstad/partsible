import { Fragment, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import CatalogPage from './CatalogPage';
import { getAdminStats, getAdminUsers, toggleUserAdmin, toggleUserActive, deleteUser, resetUserPassword } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import Loader from './Loader';
import ConfirmDialog from './ConfirmDialog';
import { modalTrigger } from './Modal';
import { validNewPassword } from '../utils/passwordPolicy';
import { focusDestination } from '../utils/focusDestination';

const AdminDashboard = () => {
  const { t, i18n } = useTranslation();
  const { user: currentUser, singleUser } = useAuth();
  const [stats, setStats] = useState(null), [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(''), [busyId, setBusyId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [managedId, setManagedId] = useState(null), [resetTarget, setResetTarget] = useState(null);
  const [password, setPassword] = useState(''), [passwordError, setPasswordError] = useState('');
  const pending = useRef(false), current = useRef(false), manageTrigger = useRef(null);
  const panelHeading = useRef(null), noticeRef = useRef(null);

  useEffect(() => {
    current.current = true;
    if (!singleUser) loadData();
    return () => { current.current = false; };
  }, []);
  useEffect(() => { if (managedId) focusDestination(panelHeading.current, { scroll: false }); }, [managedId]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsData, usersData] = await Promise.all([getAdminStats(), getAdminUsers()]);
      if (!current.current) return;
      setStats(statsData);
      setUsers(usersData);
    } catch (err) {
      if (current.current) setError(err.message);
    } finally {
      if (current.current) setLoading(false);
    }
  };
  const withBusy = async (u, label, action, message) => {
    if (pending.current || loading) return;
    pending.current = true;
    setBusyId(u.id);
    setError(null);
    setActionError('');
    setNotice('');
    try {
      await action();
      if (!current.current) return;
      setNotice(message);
      await loadData();
      if (current.current && pendingDelete) {
        setManagedId(null);
        requestAnimationFrame(() => focusDestination(noticeRef.current));
      }
    } catch (err) {
      if (current.current) setActionError(`${label} · ${u.email}: ${err.message}`);
    } finally {
      pending.current = false;
      if (current.current) setBusyId(null);
    }
  };
  const closePanel = () => {
    setManagedId(null); setResetTarget(null); setPassword(''); setPasswordError('');
    focusDestination(manageTrigger.current, { scroll: false });
  };
  const submitPassword = async (event, u) => {
    event.preventDefault();
    if (pending.current || loading) return;
    if (!validNewPassword(password)) { setPasswordError(t('passwordUi.policy')); return; }
    pending.current = true;
    setBusyId(u.id); setPasswordError(''); setNotice('');
    try {
      await resetUserPassword(u.id, password);
      if (!current.current) return;
      setResetTarget(null); setPassword('');
      setNotice(t('adminUi.passwordUpdated', { email: u.email }));
      requestAnimationFrame(() => focusDestination(panelHeading.current, { scroll: false }));
    } catch (err) {
      if (current.current) setPasswordError(err.message);
    } finally {
      pending.current = false;
      if (current.current) setBusyId(null);
    }
  };
  const busy = busyId !== null || loading;
  // The catalogue is edited in Settings; with no accounts there is nothing else here.
  if (singleUser) return <Navigate to="/settings" replace />;
  return <CatalogPage bodyClassName="workbench workspace admin-page">
    <header className="admin-heading">
      <h1 className="step-h1">{t('adminUi.title')}</h1>
      <p className="step-lede">{t('adminUi.intro')}</p>
    </header>
    <section aria-labelledby="admin-users-heading">
      <div className="admin-section-head">
        <div><h2 id="admin-users-heading">{t('catalogueAdmin.tab.users')}</h2>
          {stats && <dl className="admin-summary">
            {[[t('ui.users'), stats.total_users], [t('ui.active'), stats.active_users], [t('ui.admins'), stats.admin_users]]
              .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>}
        </div>
        <button type="button" className="btn" disabled={loading || busy} onClick={loadData}>
          {loading ? t('adminUi.refreshing') : t('projects.refresh')}
        </button>
      </div>
      {notice && <p ref={noticeRef} tabIndex={-1} className="admin-feedback" role="status">{notice}</p>}
      {actionError && <div className="admin-feedback alert-danger" role="alert"><p>{actionError}</p>
        <button type="button" className="btn" disabled={busy} onClick={loadData}>{t('adminUi.refreshUsers')}</button>
      </div>}
      {error && <div className="admin-feedback alert-danger" role="alert"><p>{error}</p>
        <button type="button" className="btn" disabled={loading || busy} onClick={loadData}>{t('recoveryUi.retry')}</button>
      </div>}
      {users === null ? !error && <p role="status"><Loader /> {t('adminUi.loadingUsers')}</p> :
        <table className="cat-table admin-table admin-users" aria-label={t('ui.usersInstance')} aria-busy={loading}>
          <thead><tr>
            <th>{t('auth.email')}</th><th>{t('ui.status')}</th><th>{t('ui.role')}</th>
            <th>{t('ui.boardPlans')}</th><th>{t('ui.sheetPlans')}</th><th>{t('ui.created')}</th>
            <th aria-label={t('ui.actions')} />
          </tr></thead>
          <tbody>{users.map((u, index) => {
            const isSelf = u.id === currentUser?.id, open = managedId === u.id;
            const panelId = `admin-user-panel-${index}`;
            return <Fragment key={u.id}>
              <tr className={open ? 'is-selected' : undefined}>
                <td className="admin-identity">{u.email}{isSelf && <span className="admin-you">{t('adminUi.you')}</span>}</td>
                <td data-label={t('ui.status')}><span className={`status-badge ${u.is_active ? 'admin-active' : 'status-badge-hidden'}`}>{t(u.is_active ? 'ui.active' : 'ui.inactive')}</span></td>
                <td data-label={t('ui.role')}>{t(u.is_admin ? 'common.admin' : 'ui.user')}</td>
                <td className="admin-user-meta" data-label={t('ui.boardPlans')}>{u.project_count}</td>
                <td className="admin-user-meta" data-label={t('ui.sheetPlans')}>{u.sheet_project_count}</td>
                <td className="admin-user-meta" data-label={t('ui.created')}>{new Date(u.created_at).toLocaleDateString(i18n.language)}</td>
                <td className="admin-row-actions"><button type="button" className="btn" disabled={busy}
                  aria-label={`${t('adminUi.manageAccess')} · ${u.email}`} aria-expanded={open} aria-controls={panelId}
                  onClick={event => {
                    if (open) { closePanel(); return; }
                    manageTrigger.current = event.currentTarget; setManagedId(u.id);
                    setResetTarget(null); setPassword(''); setPasswordError('');
                  }}>{t('adminUi.manageAccess')}</button></td>
              </tr>
              {open && <tr className="admin-detail-row"><td colSpan={7}>
                <section id={panelId} className="admin-access" aria-labelledby={`${panelId}-title`}>
                  <div className="admin-section-head"><h3 ref={panelHeading} tabIndex={-1} id={`${panelId}-title`}>{u.email}</h3>
                    <button type="button" className="btn-text" disabled={busy} onClick={closePanel}>{t('common.close')}</button></div>
                  {isSelf && <p className="admin-help">{t('adminUi.selfHelp')}</p>}
                  <dl className="admin-access-meta">
                    {[[t('ui.boardPlans'), u.project_count], [t('ui.sheetPlans'), u.sheet_project_count],
                      [t('ui.created'), new Date(u.created_at).toLocaleDateString(i18n.language)]].map(([label, value]) =>
                      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                  <div className="admin-access-actions" aria-busy={busyId === u.id}>
                    <button type="button" className="btn" disabled={busy || isSelf} title={isSelf ? t('ui.ownAdminTitle') : undefined}
                      onClick={() => withBusy(u, t(u.is_admin ? 'ui.removeAdmin' : 'ui.makeAdmin'), () => toggleUserAdmin(u.id, !u.is_admin), t(u.is_admin ? 'adminUi.adminRemoved' : 'adminUi.adminGranted', { email: u.email }))}>
                      {t(u.is_admin ? 'ui.removeAdmin' : 'ui.makeAdmin')}</button>
                    <button type="button" className="btn" disabled={busy || isSelf} title={isSelf ? t('ui.ownActiveTitle') : undefined}
                      onClick={() => withBusy(u, t(u.is_active ? 'ui.deactivate' : 'ui.activate'), () => toggleUserActive(u.id), t(u.is_active ? 'adminUi.deactivated' : 'adminUi.activated', { email: u.email }))}>
                      {t(u.is_active ? 'ui.deactivate' : 'ui.activate')}</button>
                    <button type="button" className="btn" disabled={busy} onClick={() => {
                      setResetTarget(u.id); setPassword(''); setPasswordError('');
                    }}>{t('ui.resetPasscode')}</button>
                    <button type="button" className="btn btn-outline-danger" disabled={busy || isSelf}
                      title={isSelf ? t('ui.ownDeleteTitle') : undefined}
                      onClick={modalTrigger(() => setPendingDelete(u))}>{t('ui.delete')}</button>
                  </div>
                  {busy && <p role="status" className="admin-help">{t('adminUi.updating')}</p>}
                  {resetTarget === u.id && <form className="admin-password" onSubmit={event => submitPassword(event, u)}>
                    <label className="form-label" htmlFor={`reset-password-${index}`}>{t('passwordUi.resetFor', { email: u.email })}</label>
                    <input id={`reset-password-${index}`} type="password" autoComplete="new-password" className="form-input"
                      value={password} onChange={event => setPassword(event.target.value)} disabled={busy}
                      aria-invalid={!!passwordError} aria-describedby={`reset-policy-${index}${passwordError ? ` reset-error-${index}` : ''}`} autoFocus />
                    <p id={`reset-policy-${index}`} className="admin-help">{t('passwordUi.policy')}</p>
                    {passwordError && <p id={`reset-error-${index}`} className="alert-danger" role="alert">{passwordError}</p>}
                    <div className="admin-access-actions"><button type="submit" className="btn btn-primary" disabled={busy}>{t('ui.resetPasscode')}</button>
                      <button type="button" className="btn" disabled={busy} onClick={() => {
                        setResetTarget(null); setPassword(''); setPasswordError(''); focusDestination(panelHeading.current, { scroll: false });
                      }}>{t('ui.cancel')}</button></div>
                  </form>}
                </section>
              </td></tr>}
            </Fragment>;
          })}
          {users.length === 0 && <tr><td colSpan={7}>{t('ui.noUsers')}</td></tr>}
          </tbody>
        </table>}
    </section>
    <ConfirmDialog open={!!pendingDelete} title={t('ui.delete')} message={pendingDelete && t('ui.deleteUserConfirm', { email: pendingDelete.email })}
      onConfirm={() => {
        const u = pendingDelete;
        withBusy(u, t('ui.delete'), () => deleteUser(u.id), t('adminUi.deleted', { email: u.email }));
        setPendingDelete(null);
      }} onCancel={() => setPendingDelete(null)} />
  </CatalogPage>;
};

export default AdminDashboard;
