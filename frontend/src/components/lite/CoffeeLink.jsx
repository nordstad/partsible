import { useTranslation } from 'react-i18next';
import { SUPPORT_URL } from '../../utils/mode';
import { CoffeeIcon } from '../icons';

export default function CoffeeLink() {
  const { t } = useTranslation();
  const label = t('lite.footer.support');
  return (
    <a className="lite-coffee" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer"
      aria-label={label} title={label}>
      <CoffeeIcon />
      <span>{label}</span>
    </a>
  );
}
