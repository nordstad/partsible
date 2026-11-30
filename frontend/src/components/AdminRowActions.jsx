import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { useActionDisclosure } from '../hooks/useActionDisclosure';

const AdminRowActions = ({ label, disabled, children }) => {
  const { t } = useTranslation();
  const { open, setOpen, id, container } = useActionDisclosure();
  const wasDisabled = useRef(disabled);
  // Close after a row action finishes, but not on mount: a late mount effect
  // would close a disclosure the user has just opened.
  useEffect(() => {
    if (wasDisabled.current && !disabled) setOpen(false);
    wasDisabled.current = disabled;
  }, [disabled]);
  return <div className="admin-more" {...container}>
    <button type="button" className="btn" disabled={disabled} aria-expanded={open} aria-controls={id}
      aria-label={`${t('adminUi.moreActions')} · ${label}`} onClick={() => setOpen(value => !value)}>{t('adminUi.moreActions')}</button>
    {open && <div id={id} className="admin-more-actions">{children}</div>}
  </div>;
};

export default AdminRowActions;
