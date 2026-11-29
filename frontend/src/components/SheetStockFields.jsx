import { useTranslation } from 'react-i18next';
import FormField from './FormField';
import ProductPicker from './ProductPicker';
import { Plus, Strike } from './icons';
import { MAX_SHEET_FORMATS } from '../utils/sheetStock';
import { formatMillimetres as mm } from '../utils/measurements';

const SheetStockFields = ({
  formats, onFormat, onAdd, onRemove, errors, product, onProduct, onThicknessFromProduct,
  thickness, onThickness, kerf, onKerf, rotation, onRotation, settingsErrors, message,
}) => {
  const { t } = useTranslation();
  const standards = product.product?.formats || [];
  const present = size => formats.some(format => Number(format.width) === size.width && Number(format.height) === size.height);
  const standardAvailable = standards.some(size => !present(size));
  return <>
    <ProductPicker kind="sheet" presentation="sheet" value={product} onChange={onProduct}
      dims={{ thickness: Number(thickness) }} label={t('workflow.material')}
      onUseDimensions={onThicknessFromProduct} />
    {message && <p className="sheet-change-message" role="status">{message}</p>}
    <div className="sheet-stock-sizes">
      <h3>{t('sheetStock.sizes')}</h3>
      {formats.map((format, index) => <div className="sheet-stock-row" key={format.id}>
        <span className="sheet-row-number">{String(index + 1).padStart(2, '0')}</span>
        <FormField label={t('workflow.width')} unit="mm" required error={errors[index]?.width}>
          <input id={`sheet-width-${format.id}`} className="form-input dimension-input" type="number" min="100" max="10000" step="1"
            aria-label={t('sheetStock.widthAria', { number: index + 1 })}
            value={format.width} onChange={event => onFormat(format.id, 'width', event.target.value)} />
        </FormField>
        <span className="sheet-stock-times" aria-hidden="true">×</span>
        <FormField label={t('workflow.height')} unit="mm" required error={errors[index]?.height}>
          <input id={`sheet-height-${format.id}`} className="form-input dimension-input" type="number" min="100" max="10000" step="1"
            aria-label={t('sheetStock.heightAria', { number: index + 1 })}
            value={format.height} onChange={event => onFormat(format.id, 'height', event.target.value)} />
        </FormField>
        <span>{formats.length > 1 && <button type="button" className="cell-strike" aria-label={t('sheetStock.removeAria', { number: index + 1 })} onClick={() => onRemove(format.id)}><Strike /></button>}</span>
      </div>)}
      <div className="sheet-stock-actions">
        <button type="button" className="btn-primary" onClick={() => onAdd()} disabled={formats.length >= MAX_SHEET_FORMATS}><Plus /> {t('sheetStock.addSize')}</button>
        {standards.length > 0 && <select className="form-select" value="" aria-label={t('sheetStock.addStandard')}
          disabled={!standardAvailable || formats.length >= MAX_SHEET_FORMATS}
          onChange={event => {
            const size = standards[Number(event.target.value)];
            if (size && !present(size)) onAdd(size);
          }}>
          <option value="">{t(standardAvailable ? 'sheetStock.addStandard' : 'sheetStock.standardsAdded')}</option>
          {standards.map((size, index) => <option key={`${size.width}:${size.height}`} value={index} disabled={present(size)}>
            {present(size) ? t('sheetStock.sizeAdded', { size: `${mm(size.width)} × ${mm(size.height)} mm` }) : `${mm(size.width)} × ${mm(size.height)} mm`}
          </option>)}
        </select>}
      </div>
      {formats.length >= MAX_SHEET_FORMATS && <p className="synthetic">{t('sheetStock.limit', { count: MAX_SHEET_FORMATS })}</p>}
    </div>
    <div className="sheet-cut-settings">
      <FormField label={t('workflow.thickness')} unit="mm" required error={settingsErrors.thickness}>
        <input id="sheet-thickness" className="form-input dimension-input" type="number" step="1" min="1"
          value={thickness} onChange={event => onThickness(event.target.value)} />
      </FormField>
      <FormField label={t('workflow.sawBlade')} unit="mm" required error={settingsErrors.kerf}>
        <input id="sheet-kerf" className="form-input dimension-input" type="number" step="1" min="1" max="50"
          value={kerf} onChange={event => onKerf(event.target.value)} />
      </FormField>
      <div className="sheet-rotation">
        <label><input type="checkbox" checked={rotation} onChange={event => onRotation(event.target.checked)} />{t('ui.allowRotation')}</label>
        <p>{t('ui.rotationDescription')}</p>
      </div>
    </div>
  </>;
};

export default SheetStockFields;
