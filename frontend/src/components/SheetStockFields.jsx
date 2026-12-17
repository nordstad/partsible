import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import FormField from './FormField';
import ProductPicker from './ProductPicker';
import { Plus } from './icons';
import SheetSizeRow from './SheetSizeRow';
import { SheetPreview } from './MaterialPreviews';
import { MAX_SHEET_FORMATS } from '../utils/sheetStock';
import { formatMillimetres as mm } from '../utils/measurements';

const SheetStockFields = ({
  formats, onFormat, onAdd, onRemove, errors, product, onProduct, onThicknessFromProduct,
  thickness, onThickness, kerf, onKerf, rotation, onRotation, settingsErrors, message,
}) => {
  const { t } = useTranslation();
  const [activeSize, setActiveSize] = useState(null);
  const previewSize = formats.find(format => format.id === activeSize) || formats[0];
  const standards = product.product?.formats || [];
  const present = size => formats.some(format => Number(format.width) === size.width && Number(format.height) === size.height);
  const standardAvailable = standards.some(size => !present(size));
  return <div className="material-pair"><div>
    <ProductPicker kind="sheet" presentation="sheet" value={product} onChange={onProduct}
      dims={{ thickness: Number(thickness) }} label={t('workflow.material')}
      onUseDimensions={onThicknessFromProduct} />
    {message && <p className="sheet-change-message" role="status">{message}</p>}
    <div className="sheet-stock-sizes">
      <h3>{t('sheetStock.sizes')}</h3>
      {formats.map((format, index) => <SheetSizeRow key={format.id} format={format} number={index + 1}
        onFocus={() => setActiveSize(format.id)}
        errors={errors[index]} onFormat={onFormat} onRemove={formats.length > 1 ? onRemove : undefined} />)}
      <div className="sheet-stock-actions">
        <button type="button" className="btn-primary" onClick={() => onAdd()} disabled={formats.length >= MAX_SHEET_FORMATS}><Plus /> {t('sheetStock.addSize')}</button>
        {standardAvailable && <select className="form-select" value="" aria-label={t('sheetStock.addStandard')}
          disabled={formats.length >= MAX_SHEET_FORMATS}
          onChange={event => {
            const size = standards[Number(event.target.value)];
            if (size && !present(size)) onAdd(size);
          }}>
          <option value="">{t('sheetStock.addStandard')}</option>
          {standards.map((size, index) => <option key={`${size.width}:${size.height}`} value={index} disabled={present(size)}>
            {present(size) ? t('sheetStock.sizeAdded', { size: `${mm(size.width)} × ${mm(size.height)} mm` }) : `${mm(size.width)} × ${mm(size.height)} mm`}
          </option>)}
        </select>}
        {standards.length > 0 && !standardAvailable && <p className="sheet-stock-status">{t('sheetStock.standardsAdded')}</p>}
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
  </div>
    {previewSize && <SheetPreview format={previewSize} rotation={rotation} />}
  </div>;
};

export default SheetStockFields;
