import { useTranslation } from 'react-i18next';
import { formatMillimetres as mm } from '../utils/measurements';
import { sourceReference } from '../utils/partSource';

const ModelSourceParts = ({ parts, kind, t: providedT, onHighlight, onClear }) => {
  const translation = useTranslation();
  const t = providedT || translation.t;
  return <section className="model-source-parts">
    <h3 className="section-title">{t('modelFlow.sourceParts')}</h3>
    <p className="synthetic model-table-hint">{t('modelFlow.scrollParts')}</p>
    <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('modelFlow.sourceParts')}>
      <table className="cat-table">
        <thead><tr><th>{t('modelFlow.sourceId')}</th><th>{t('workflow.name')}</th><th>{t(kind === 'board' ? 'workflow.lengthMm' : 'workflow.sizeMm')}</th><th>{t('workflow.qty')}</th></tr></thead>
        <tbody>{parts.map((part, index) => <tr key={part.id || index}
          tabIndex={onHighlight ? 0 : undefined}
          onFocus={() => onHighlight?.(part)} onBlur={onClear}
          onMouseEnter={() => onHighlight?.(part)} onMouseLeave={onClear}>
          <td>{sourceReference(part) || '—'}</td><td>{part.name || '—'}</td>
          <td>{kind === 'board' ? mm(Number(part.length)) : `${mm(Number(part.width))} × ${mm(Number(part.height))}`}</td>
          <td>{part.quantity}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
};

export default ModelSourceParts;
