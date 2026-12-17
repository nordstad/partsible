import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FormField, { FormLegend, SectionCard, SectionStatus } from './FormField';
import { getUserSettings, updateUserSettings } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import Loader from './Loader';
import SheetSizeRow from './SheetSizeRow';
import BoardLengthRow from './BoardLengthRow';
import { Plus } from './icons';
import CatalogueCountrySelect from './CatalogueCountrySelect';
import { setCatalogueChoice } from '../utils/catalogueChoice';
import { readMillimetres } from '../utils/measurementInput';
import { MAX_SHEET_FORMATS } from '../utils/sheetStock';
import { useLocalDataRevision } from '../hooks/useLocalDataRevision';
import { SheetPreview, TimberPreview } from './MaterialPreviews';
import { applySpareMargin } from '../utils/materialList';

const ReservePreview = ({ margin }) => {
  const { t } = useTranslation();
  const [{ quantityToBuy }] = applySpareMargin([{ quantity: 6 }], Math.min(100, margin));
  return <figure className="reserve-preview">
    <div aria-hidden="true">{Array.from({ length: quantityToBuy }, (_, i) => <span key={i} className={i >= 6 ? 'spare' : ''} />)}</div>
    <figcaption>{t('workspace.reserveExample', { total: quantityToBuy })}</figcaption>
  </figure>;
};

const UserSettings = () => {
  const { user } = useAuth();
  const restored = useLocalDataRevision();
  return <SettingsForUser key={`${user?.id ?? 'signed-out'}:${restored}`} userId={user?.id} />;
};

const SettingsForUser = ({ userId }) => {
  const { t } = useTranslation();
  const { language: activeLanguage, changeLanguage } = useLanguage();
  const [settings, setSettings] = useState(null);
  const [tab, setTab] = useState('stock');
  const [activeSize, setActiveSize] = useState(null);
  const [boardLengths, setBoardLengths] = useState([]);
  const boardTable = useRef(null);
  const addLengthButton = useRef(null);
  const [sheetSizes, setSheetSizes] = useState([]);
  const nextSizeId = useRef(0);
  const addSizeButton = useRef(null);
  const focusNewStockInput = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const active = useRef(false);
  const savePending = useRef(false);
  const noticeTimer = useRef(null);

  useLayoutEffect(() => {
    // Focus new fields with the row update so later input never goes to an old target.
    const input = focusNewStockInput.current?.();
    focusNewStockInput.current = null;
    input?.focus();
  }, [boardLengths, sheetSizes]);

  useEffect(() => {
    if (userId == null) return;
    let current = true;
    active.current = true;
    (async () => {
      try {
        setLoading(true);
        setError('');
        const loadedSettings = await getUserSettings();
        if (!current) return;
        const lengths = loadedSettings.default_board_lengths.map(String);
        setSettings({
          ...loadedSettings,
          default_vat_rate: loadedSettings.default_vat_rate ?? 25,
          default_prices_include_vat: loadedSettings.default_prices_include_vat ?? true,
          preferred_language: loadedSettings.preferred_language || activeLanguage,
          spare_margin_percent: loadedSettings.spare_margin_percent ?? 10,
          catalogue_country: loadedSettings.catalogue_country ?? 'auto',
        });
        setBoardLengths(lengths.length ? lengths : ['']);
        setSheetSizes((loadedSettings.default_sheet_sizes || []).map(size => ({ ...size, id: `preferred-${nextSizeId.current++}` })));
      } catch (err) {
        if (current) setError(t('settings.loadError', { message: err.message }));
      } finally {
        if (current) setLoading(false);
      }
    })();
    return () => {
      current = false;
      active.current = false;
      clearTimeout(noticeTimer.current);
    };
  }, [userId, loadAttempt]);

  const replaceLength = (index, ...values) => {
    setBoardLengths(rows => [...rows.slice(0, index), ...values, ...rows.slice(index + 1)]);
  };
  const pasteLengths = (index, event) => {
    const text = event.clipboardData.getData('text').trim();
    if (!/[\n,\t]/.test(text)) return;
    event.preventDefault();
    replaceLength(index, ...text.split(/[\n,\t]/).map(value => value.trim()));
  };

  const addSheetSize = () => {
    const id = `preferred-${nextSizeId.current++}`;
    focusNewStockInput.current = () => document.getElementById(`sheet-width-${id}`);
    setSheetSizes(rows => [...rows, { id, width: '', height: '' }]);
  };
  const removeSheetSize = id => {
    setSheetSizes(rows => rows.filter(row => row.id !== id));
    requestAnimationFrame(() => addSizeButton.current?.focus());
  };
  const changeSheetSize = (id, field, value) => {
    setSheetSizes(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!active.current || !settings || loading || savePending.current) return;
    // Reveal the first invalid control before invoking native validation.
    const invalid = e.currentTarget.querySelector('input:invalid, select:invalid');
    if (invalid) {
      setTab(invalid.closest('[data-tab]').dataset.tab);
      requestAnimationFrame(() => invalid.reportValidity());
      return;
    }
    savePending.current = true;
    clearTimeout(noticeTimer.current);
    setSaving(true);
    setError('');
    setSavedNotice('');

    try {
      const lengths = boardLengths.map(length => readMillimetres(length, 1, 15000));
      const kerf = readMillimetres(settings.default_saw_blade_width, 1, 100);
      const sizes = sheetSizes.map(row => ({
        width: readMillimetres(row.width, 100, 10000), height: readMillimetres(row.height, 100, 10000),
      }));
      if (new Set(sizes.map(size => `${size.width}:${size.height}`)).size !== sizes.length) {
        setTab('stock');
        throw new Error(t('sheetStock.sizeError'));
      }
      const sheetKerf = settings.default_sheet_kerf == null || settings.default_sheet_kerf === ''
        ? null : readMillimetres(settings.default_sheet_kerf, 1, 50);
      await updateUserSettings({ ...settings, default_board_lengths: lengths, default_saw_blade_width: kerf,
        default_sheet_sizes: sizes, default_sheet_kerf: sheetKerf });
      if (!active.current) return;
      await changeLanguage(settings.preferred_language, { persistAccount: false });
      if (!active.current) return;
      setCatalogueChoice(settings.catalogue_country === 'auto' ? null : settings.catalogue_country);
      setSavedNotice(t('common.settingsSaved'));
      noticeTimer.current = setTimeout(() => setSavedNotice(''), 3000);
    } catch (err) {
      if (active.current) setError(t('settings.saveError', { message: err.message }));
    } finally {
      if (active.current) {
        savePending.current = false;
        setSaving(false);
      }
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
        <Loader />
      </div>
    );
  }

  const longest = boardLengths.reduce((max, value) => Math.max(max, Number(value) || 0), 0);
  const previewSize = sheetSizes.find(row => row.id === activeSize) || sheetSizes[0];
  return (
    <SectionCard id="settings-defaults" title={t('settings.title')} status={
      saving ? <SectionStatus neutral={t('common.saving')} />
        : savedNotice && <SectionStatus live done={savedNotice} />
    }>
      {error && <div className="alert-danger mb-4" role="alert">{error}</div>}

      {!settings ? (
        <button type="button" className="btn" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
          {t('settings.retryLoad')}
        </button>
      ) : <form className="settings-form" noValidate onSubmit={handleSave}>
        <nav className="project-view-nav" aria-label={t('settings.title')}>
          {[['stock', 'workspace.stock'], ['buying', 'settings.purchasing'], ['region', 'settings.region']].map(([key, label]) =>
            <button type="button" key={key} className="project-view-tab" aria-pressed={tab === key}
              onClick={() => setTab(key)}>{t(label)}</button>)}
        </nav>
        <fieldset className="settings-group" data-tab="stock" hidden={tab !== 'stock'}>
          <legend>{t('common.boardCutting')}</legend>
          <div className="settings-stock-row">
            <fieldset className="settings-lengths space-y-2" disabled={saving}>
              <legend className="form-label">{t('settings.boardLengths')} <span className="req-mark" aria-hidden="true" /></legend>
              <table className="cat-table" id="board-lengths" ref={boardTable}>
                <thead><tr><th>{t('workflow.lengthMm')}</th><th>{t('legacy.metres')}</th><th aria-label={t('common.remove')} /></tr></thead>
                <tbody>{boardLengths.map((length, index) => <BoardLengthRow key={index} index={index} board={length}
                  showPrice={false} longest={longest} canRemove={boardLengths.length > 1} handleBoardChange={replaceLength}
                  handleBoardsPaste={pasteLengths} removeBoard={row => {
                    replaceLength(row);
                    requestAnimationFrame(() => addLengthButton.current?.focus());
                  }} />)}</tbody>
              </table>
              <button type="button" className="btn-primary" ref={addLengthButton} onClick={() => {
                focusNewStockInput.current = () => boardTable.current?.querySelector('tr:last-child input');
                setBoardLengths(rows => [...rows, '']);
              }}><Plus /> {t('workflow.addStockLength')}</button>
            </fieldset>

            <div>
              <FormField label={t('settings.sawBladeWidth')} required>
                <input
                  id="kerf"
                  type="number"
                  required
                  max="100"
                  step="1"
                  min="1"
                  className="form-input dimension-input"
                  value={settings.default_saw_blade_width}
                  onChange={(e) => setSettings((prev) => ({ ...prev, default_saw_blade_width: e.target.value }))}
                  disabled={saving}
                />
              </FormField>
              <p className="synthetic">{t('help.kerfText')}</p>
              <TimberPreview width={95} thickness={45} kerf={settings.default_saw_blade_width} />
            </div>
          </div>
        </fieldset>
        <fieldset className="settings-group" data-tab="stock" hidden={tab !== 'stock'}>
          <legend>{t('common.sheetCutting')}</legend>
          <div className="settings-stock-row">
            <fieldset className="settings-sheet-sizes space-y-2" disabled={saving}>
              <legend className="form-label">{t('settings.sheetSizes')} <span className="opt-mark">{t('formUi.optionalMark')}</span></legend>
              <p id="sheet-sizes-help" className="synthetic">{t('settings.sheetSizesHelp')}</p>
              {sheetSizes.map((format, index) => <div key={format.id} onFocus={() => setActiveSize(format.id)}>
                <SheetSizeRow format={format} number={index + 1} onFormat={changeSheetSize} onRemove={removeSheetSize} required />
              </div>)}
              <button ref={addSizeButton} type="button" className="btn-primary" onClick={addSheetSize}
                disabled={sheetSizes.length >= MAX_SHEET_FORMATS}><Plus /> {t('sheetStock.addSize')}</button>
              {sheetSizes.length >= MAX_SHEET_FORMATS && <p className="synthetic">{t('sheetStock.limit', { count: MAX_SHEET_FORMATS })}</p>}
            </fieldset>
            <div className="space-y-2">
              <FormField label={t('settings.sheetKerf')} optional>
                <input id="settings-sheet-kerf" type="number" step="1" min="1" max="50" className="form-input dimension-input"
                  value={settings.default_sheet_kerf ?? ''} disabled={saving} aria-describedby="sheet-kerf-help"
                  onChange={event => {
                    const value = event.target.value;
                    setSettings(prev => ({ ...prev, default_sheet_kerf: value }));
                  }} />
              </FormField>
              <p id="sheet-kerf-help" className="synthetic">{t('settings.sheetKerfHelp')}</p>
              <SheetPreview format={previewSize || { width: 1200, height: 2500 }} />
            </div>
          </div>
        </fieldset>
        <fieldset className="settings-group" data-tab="buying" hidden={tab !== 'buying'}>
          <legend>{t('settings.purchasing')}</legend>
          <div className="settings-purchasing-row">
            <div className="space-y-2">
              <FormField label={t('settings.spareMargin')} required>
                <input id="spare-margin" type="number" min="0" max="100" step="1" className="form-input dimension-input" value={settings.spare_margin_percent}
                  onChange={(e) => setSettings((prev) => ({ ...prev, spare_margin_percent: parseFloat(e.target.value) || 0 }))} disabled={saving} />
              </FormField>
              <p className="synthetic">{t('settings.spareMarginHelp')}</p>
            </div>
            <ReservePreview margin={settings.spare_margin_percent} />

            <div>
              <FormField label={t('settings.currency')} required>
                <select
                  id="currency"
                  className="form-select"
                  value={settings.default_currency || 'SEK'}
                  onChange={(e) => setSettings((prev) => ({ ...prev, default_currency: e.target.value }))}
                  disabled={saving}
                >
                  <option value="SEK">SEK</option>
                  <option value="NOK">NOK</option>
                  <option value="DKK">DKK</option>
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                </select>
              </FormField>
            </div>

            <div className="space-y-2">
              <FormField label={t('settings.vatRate')} required>
                <input id="vat-rate" type="number" min="0" max="100" step="0.1" className="form-input dimension-input" value={settings.default_vat_rate}
                  onChange={(e) => setSettings((prev) => ({ ...prev, default_vat_rate: parseFloat(e.target.value) || 0 }))} disabled={saving} />
              </FormField>
              <label className="flex items-center gap-2" style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={settings.default_prices_include_vat}
                  onChange={(e) => setSettings((prev) => ({ ...prev, default_prices_include_vat: e.target.checked }))} disabled={saving} />
                <span>{t('settings.pricesIncludeVat')}</span>
              </label>
              <p className="synthetic">{t('settings.vatHelp')}</p>
            </div>
          </div>
        </fieldset>
        <fieldset className="settings-group" data-tab="region" hidden={tab !== 'region'}>
          <legend>{t('settings.region')}</legend>
          <div className="settings-region-row">
            <div>
              <FormField label={t('settings.language')} required>
                <select
                  id="settings-language"
                  className="form-select"
                  value={settings.preferred_language || activeLanguage}
                  onChange={(e) => setSettings((prev) => ({ ...prev, preferred_language: e.target.value }))}
                  disabled={saving}
                >
                  <option value="en-GB">English</option>
                  <option value="sv-SE">Svenska</option>
                  <option value="nb-NO">Norsk</option>
                </select>
              </FormField>
            </div>

            <div className="space-y-2">
              <FormField label={t('settings.catalogueCountry')} required>
                <CatalogueCountrySelect
                  id="settings-catalogue"
                  className="form-select"
                  value={settings.catalogue_country}
                  onChange={(value) => setSettings((prev) => ({ ...prev, catalogue_country: value }))}
                  disabled={saving}
                />
              </FormField>
              <p className="synthetic">{t('settings.catalogueCountryHelp')}</p>
            </div>
          </div>
        </fieldset>

        <div className="settings-actions">
          <button type="submit" className="btn-order" disabled={saving}>
            {saving ? t('common.saving') : t('common.saveSettings')}
          </button>
          <FormLegend />
        </div>
      </form>}
    </SectionCard>
  );
};

export default UserSettings;
