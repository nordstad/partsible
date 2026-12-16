import { Strike } from './icons';
import { useTranslation } from 'react-i18next';
import FormField from './FormField';
import { sheetPartColour } from '../utils/sheetPlanDiagram';

const SheetPartRow = ({ part, index, longestSide, handlePartChange, removePart, error, canRemove }) => {
  const { t } = useTranslation();
  const messages = [...new Set(Object.values(error || {}))];
  const errorId = messages.length > 0 ? `sheet-part-${part.id}-error` : undefined;
  return [
    <tr key="part" className={errorId ? 'is-error-row' : undefined}>
      <td className="sheet-part-size">
        <FormField label={t('workflow.width')} unit="mm" required>
          <input
            aria-label={t('accessibilityUi.partWidth', { item: index + 1 })}
            type="number"
            step="1"
            value={part.width}
            onChange={(e) => handlePartChange(index, 'width', e.target.value)}
            className={`cell-input sheet-part-dimension ${part.width === '' ? 'is-required-empty' : ''} ${error?.width ? 'is-error' : ''}`}
            aria-invalid={!!error?.width}
            aria-describedby={error?.width ? errorId : undefined}
            required
            min="1"
          />
        </FormField>
      </td>
      <td className="sheet-part-size">
        <FormField label={t('workflow.height')} unit="mm" required>
          <input
            aria-label={t('accessibilityUi.partHeight', { item: index + 1 })}
            type="number"
            step="1"
            value={part.height}
            onChange={(e) => handlePartChange(index, 'height', e.target.value)}
            className={`cell-input sheet-part-dimension ${part.height === '' ? 'is-required-empty' : ''} ${error?.height ? 'is-error' : ''}`}
            aria-invalid={!!error?.height}
            aria-describedby={error?.height ? errorId : undefined}
            required
            min="1"
          />
        </FormField>
      </td>
      <td data-field-label={t('workflow.qty')}>
        <input
          aria-label={t('ui.quantityAria', { item: index + 1 })}
          type="number"
          step="1"
          value={part.quantity}
          onChange={(e) => handlePartChange(index, 'quantity', e.target.value)}
          className={`cell-input ${part.quantity === '' ? 'is-required-empty' : ''} ${error?.quantity ? 'is-error' : ''}`}
          aria-invalid={!!error?.quantity}
          aria-describedby={error?.quantity ? errorId : undefined}
          required
          min="1"
        />
      </td>
      <td data-field-label={`${t('workflow.name')} ${t('formUi.optionalMark')}`}>
        <input
          aria-label={`${t('workflow.name')}, ${t('workflow.item').toLowerCase()} ${index + 1}`}
          type="text"
          value={part.name || ''}
          onChange={(e) => handlePartChange(index, 'name', e.target.value)}
          className="cell-input is-optional"
          style={{ textAlign: 'left' }}
        />
      </td>
      <td className="relative-size">
        {part.width > 0 && part.height > 0 && part.quantity > 0 && !errorId && (
          <div className="part-copies" aria-hidden="true" style={{ '--part-colour': sheetPartColour(index) }}>
            {Array.from({ length: Math.min(4, part.quantity) }, (_, copy) => (
              <span key={copy} style={{ width: 40 * part.width / longestSide, height: 40 * part.height / longestSide }} />
            ))}
            {part.quantity > 4 && <small>+{part.quantity - 4}</small>}
          </div>
        )}
      </td>
      <td>
        {canRemove && (
          <button
            type="button"
            onClick={() => removePart(index)}
            className="cell-strike"
             aria-label={t('ui.removePartAria', { item: index + 1 })}
             title={t('ui.strikeLine')}
          >
            <Strike />
          </button>
        )}
      </td>
    </tr>,
    errorId ? (
      <tr key="error" className="sheet-part-error-row">
        <td colSpan="6">
          <p id={errorId} role="alert" className="text-danger text-[11px] font-semibold">{messages.join(' · ')}</p>
        </td>
      </tr>
    ) : null,
  ];
};

export default SheetPartRow;
