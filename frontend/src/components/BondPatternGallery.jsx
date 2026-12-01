import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal, { modalTrigger } from './Modal';
import FormField from './FormField';
import BondSwatch from './BondSwatch';
import { Tick } from './icons';
import { bondFit } from '../utils/bondSwatch';

export const BOND_GROUPS = [
  { id: 'grid', patterns: ['stack', 'running', 'diagonal'] },
  { id: 'herringbone', patterns: ['herringbone', 'double_herringbone', 'diagonal_herringbone', 'diagonal_double_herringbone'] },
  { id: 'weave', patterns: ['basketweave', 'chevron'] },
];

const ORDER = BOND_GROUPS.flatMap((group) => group.patterns);

const Magnifier = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4M8.5 6v5M6 8.5h5" />
  </svg>
);

const Step = ({ direction }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={direction < 0 ? 'M12 4l-6 6 6 6' : 'M8 4l6 6-6 6'} />
  </svg>
);

const BondPatternGallery = ({
  value, onChange, tileWidth, tileHeight, joint, offsetPercent, onOffsetPercentChange, offsetError,
}) => {
  const { t } = useTranslation();
  const [previewing, setPreviewing] = useState(null);
  const groupRef = useRef(null);
  const swatchProps = { tileWidth, tileHeight, joint, offsetPercent };
  const name = (pattern) => t(`bondGallery.patterns.${pattern}.name`);
  const note = (pattern) => {
    const fit = bondFit(pattern, tileWidth, tileHeight, joint);
    return fit ? t(fit === 'plank' ? 'bondGallery.needsPlank' : 'bondGallery.needsRectangular') : null;
  };

  const choose = (pattern) => {
    onChange(pattern);
    groupRef.current?.querySelector(`[data-pattern="${pattern}"]`)?.focus();
  };

  const onKeyDown = (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || !event.target.matches('[role="radio"]')) return;
    event.preventDefault();
    choose(ORDER[(ORDER.indexOf(value) + step + ORDER.length) % ORDER.length]);
  };

  const preview = previewing === null ? null : ORDER[previewing];
  const move = (step) => setPreviewing((index) => (index + step + ORDER.length) % ORDER.length);

  return (
    <div className="bond-gallery">
      <div id="tile-bond" role="radiogroup" aria-labelledby="tile-bond-label" ref={groupRef} onKeyDown={onKeyDown}>
        {BOND_GROUPS.map((group) => (
          <div className="bond-group" key={group.id}>
            <h3 className="bond-group-title">{t(`bondGallery.groups.${group.id}`)}</h3>
            <div className="bond-grid">
              {group.patterns.map((pattern) => {
                const on = pattern === value;
                const warning = note(pattern);
                return (
                  <div className="bond-card" key={pattern}>
                    <button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
                      className="bond-card-main" data-pattern={pattern} id={`tile-bond-${pattern}`}
                      aria-label={`${name(pattern)}, ${t(`bondGallery.patterns.${pattern}.sub`)}`}
                      aria-describedby={warning ? `tile-bond-${pattern}-note` : undefined}
                      onClick={() => choose(pattern)}>
                      <span className="bond-swatch"><BondSwatch pattern={pattern} {...swatchProps} /></span>
                      <span className="bond-card-name">
                        {name(pattern)}
                        {on && <span className="bond-tick" aria-hidden="true"><Tick size={11} /></span>}
                      </span>
                      <span className="bond-card-sub">{t(`bondGallery.patterns.${pattern}.sub`)}</span>
                      {warning && <span className="bond-card-warn" id={`tile-bond-${pattern}-note`}>{warning}</span>}
                    </button>
                    <button type="button" className="bond-zoom" data-zoom={pattern}
                      aria-label={t('bondGallery.enlarge', { name: name(pattern) })}
                      onClick={modalTrigger(() => setPreviewing(ORDER.indexOf(pattern)))}>
                      <span><Magnifier /></span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <Modal aria-label={name(preview)} title={t('tileUi.bondPattern')} sheetStyle={{ maxWidth: '860px' }}
          onClose={() => setPreviewing(null)}>
          <div className="bond-dialog" onKeyDown={(event) => {
            if (event.target.matches('input')) return;
            if (event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
            if (event.key === 'ArrowRight') { event.preventDefault(); move(1); }
          }}>
            <div className="bond-dialog-body">
              <div className="bond-big">
                <BondSwatch pattern={preview} size="large" {...swatchProps} />
              </div>
              <div className="bond-info">
                <h2 className="bond-info-title">{name(preview)}</h2>
                <p className="bond-info-lead">{t(`bondGallery.patterns.${preview}.lead`)}</p>
                {note(preview) && (
                  <p className="bond-card-warn">{t(bondFit(preview, tileWidth, tileHeight, joint) === 'plank' ? 'bondGallery.plankNote' : 'bondGallery.rectangularNote', { width: tileWidth, height: tileHeight })}</p>
                )}
                <dl className="bond-facts">
                  {['looks', 'good', 'cutting'].map((fact) => (
                    <div key={fact}>
                      <dt>{t(`bondGallery.facts.${fact}`)}</dt>
                      <dd>{t(`bondGallery.patterns.${preview}.${fact}`)}</dd>
                    </div>
                  ))}
                </dl>
                {preview === 'running' && (
                  <FormField label={t('workflow.rowOffset')} unit="%" required tip={t('tileUi.rowOffsetUnit')} error={offsetError} className="bond-dialog-offset">
                    <input id="tile-offset-preview" type="number" step="1" min="1" max="99" className="form-input dimension-input"
                      value={offsetPercent} onChange={(event) => onOffsetPercentChange(event.target.value)} />
                  </FormField>
                )}
              </div>
            </div>
            <div className="bond-dialog-foot">
              <span className="bond-dialog-count">{t('bondGallery.count', { index: previewing + 1, count: ORDER.length })}</span>
              <div className="bond-dialog-nav">
                <button type="button" className="bond-icon-btn" aria-label={t('bondGallery.previous')} onClick={() => move(-1)}><Step direction={-1} /></button>
                <button type="button" className="bond-icon-btn" aria-label={t('bondGallery.next')} onClick={() => move(1)}><Step direction={1} /></button>
              </div>
              <button type="button" className="btn btn-primary bond-dialog-use" disabled={preview === value}
                onClick={() => { onChange(preview); setPreviewing(null); }}>
                {preview === value ? t('bondGallery.selected') : t('bondGallery.use')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default BondPatternGallery;
