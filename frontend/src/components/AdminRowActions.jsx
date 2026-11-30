import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { useActionDisclosure } from '../hooks/useActionDisclosure';

const AdminRowActions = ({ label, disabled, children }) => {
  const { t } = useTranslation();
  const { open, setOpen, id, container } = useActionDisclosure();
  useEffect(() => { if (!disabled) setOpen(false); }, [disabled]);
  return <div className="admin-more" {...container}>
    <button type="button" className="btn" disabled={disabled} aria-expanded={open} aria-controls={id}
      aria-label={`${t('adminUi.moreActions')} · ${label}`} onClick={() => setOpen(value => !value)}>{t('adminUi.moreActions')}</button>
    {open && <div id={id} className="admin-more-actions">{children}</div>}
  </div>;
};

export default AdminRowActions;
