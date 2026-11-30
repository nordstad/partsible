import { useTranslation } from 'react-i18next';
import { KIND_LABEL_KEYS, SURFACE_KINDS } from '../utils/tileSurfaceKinds';

const SurfaceKindPicker = ({ value, onChange, labelId }) => {
  const { t } = useTranslation();
  const move = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    const next = SURFACE_KINDS[(SURFACE_KINDS.indexOf(value) + step + SURFACE_KINDS.length) % SURFACE_KINDS.length];
    onChange(next);
    event.currentTarget.parentElement.querySelectorAll('[role="radio"]')[SURFACE_KINDS.indexOf(next)]?.focus();
  };
  return <div className="wall-picker" role="radiogroup" aria-labelledby={labelId}>
    {SURFACE_KINDS.map((kind) => (
      <button key={kind} type="button" role="radio" aria-checked={kind === value} tabIndex={kind === value ? 0 : -1}
        className={`wall-picker-tab${kind === value ? ' is-active' : ''}`}
        onClick={() => onChange(kind)} onKeyDown={move}>
        {t(KIND_LABEL_KEYS[kind])}
      </button>
    ))}
  </div>;
};

export default SurfaceKindPicker;
