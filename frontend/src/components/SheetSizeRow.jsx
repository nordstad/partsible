import { useTranslation } from 'react-i18next';
import FormField from './FormField';
import { Strike } from './icons';

const SheetSizeRow = ({ format, number, onFormat, onFocus, onRemove, errors, required = false }) => {
  const { t } = useTranslation();
  const dimension = field => (
    <FormField label={t(`workflow.${field}`)} unit="mm" required error={errors?.[field]}>
      <input id={`sheet-${field}-${format.id}`} className="form-input dimension-input"
        type="number" min="100" max="10000" step="1" required={required}
        aria-label={t(`sheetStock.${field}Aria`, { number })} onFocus={onFocus}
        value={format[field]} onChange={event => onFormat(format.id, field, event.target.value)} />
    </FormField>
  );
  return <div className="sheet-stock-row">
    <span className="sheet-row-number">{String(number).padStart(2, '0')}</span>
    {dimension('width')}
    <span className="sheet-stock-times" aria-hidden="true">×</span>
    {dimension('height')}
    <span>{onRemove && <button type="button" className="cell-strike"
      aria-label={t('sheetStock.removeAria', { number })} onClick={() => onRemove(format.id)}><Strike /></button>}</span>
  </div>;
};

export default SheetSizeRow;
