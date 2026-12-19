import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CatalogPage from './CatalogPage';
import PlanSteps from './PlanSteps';
import FormField, { SectionCard, SectionStatus } from './FormField';
import Disclosure from './Disclosure';
import SheetPartRow from './SheetPartRow';
import SheetStockFields from './SheetStockFields';
import SheetResultDisplay from './SheetResultDisplay';
import SheetPurchaseTable from './SheetPurchaseTable';
import PlanningReadiness from './PlanningReadiness';
import SavePlanCard from './SavePlanCard';
import ConfirmDialog from './ConfirmDialog';
import Modal, { modalTrigger } from './Modal';
import Loader from './Loader';
import { ArrowLeft, ArrowRight, Plus, Tick } from './icons';
import { useAuth } from '../contexts/AuthContext';
import { useProjectChoice } from '../hooks/useProjectChoice';
import { useProjectDraft } from '../contexts/ProjectDraft';
import { useCatalogue } from './ProductPicker';
import { emptySelection, freeTextSelection, selectionFromSnapshot, selectionFromLegacyMaterial } from '../utils/catalogue';
import { materialLabel } from '../utils/materialLabel';
import { sheetSelectionDescription, sheetSnapshot } from '../utils/sheetMaterial';
import { MAX_SHEET_FORMATS, restoreSheetFormats, serializeSheetFormats } from '../utils/sheetStock';
import { millimetresError } from '../utils/measurementInput';
import { isValidSheetQuantity, MAX_SHEET_PART_QUANTITY } from '../utils/validators';
import { formatMillimetres as mm } from '../utils/measurements';
import { focusSection } from '../utils/focusSection';
import { focusDestination } from '../utils/focusDestination';
import { getProjectGroups, getUserSheetProjects, getUserSettings, optimizeSheetCutting, saveSheetProject } from '../utils/api';
import { usePlannerLibrary } from '../hooks/usePlannerLibrary';
import PlanPageShell from './plan/PlanPageShell';
import PlannerLibraryStatus from './PlannerLibraryStatus';

const blankPart = id => ({ id, width: '', height: '', quantity: '', name: '' });
const restoreParts = parts => parts.map((part, index) => ({
  ...part, id: part.id || `part_${index + 1}`, width: String(part.width), height: String(part.height),
  quantity: String(part.quantity), name: part.name || '',
}));
const algorithmKeys = { bottom_left_fill: 'ui.bottomLeft', best_fit_2d: 'ui.bestFit', genetic_2d: 'ui.genetic', guillotine_cut: 'ui.guillotine' };
const blank = value => value == null || String(value).trim() === '';
const priceMissing = format => blank(format.price) || !Number.isFinite(Number(format.price)) || Number(format.price) <= 0;
const nextId = (rows, prefix) => {
  let number = rows.length + 1;
  while (rows.some(row => row.id === `${prefix}_${number}`)) number += 1;
  return `${prefix}_${number}`;
};
const partErrors = (parts, t) => parts.map(part => {
  const errors = {};
  for (const field of ['width', 'height']) {
    const error = millimetresError(part[field], 1, 5000, t);
    if (error) errors[field] = error;
  }
  if (!isValidSheetQuantity(part.quantity)) errors.quantity = Number(part.quantity) > MAX_SHEET_PART_QUANTITY
    ? t('validation.maxQuantity', { max: MAX_SHEET_PART_QUANTITY }) : t('validation.positiveQuantity');
  return errors;
});

const SheetOptimizer = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { catalogue } = useCatalogue();
  const location = useLocation(), navigate = useNavigate();
  const [step, setStep] = useState(0);
  const { plan: imported } = useProjectDraft();
  const [parts, setParts] = useState(() => imported ? restoreParts(imported.parts) : [blankPart('part_1')]);
  const [formats, setFormats] = useState(() => imported
    ? restoreSheetFormats({ stock_options: { available_sheet_formats: imported.stockSizes } })
    : [{ id: 'sheet_1', width: '1200', height: '2500', price: '' }]);
  const [product, setProduct] = useState(() => imported?.material ? freeTextSelection('sheet', imported.material) : emptySelection());
  const [thickness, setThickness] = useState(imported ? String(imported.thickness ?? '') : '10');
  const [kerf, setKerf] = useState(imported ? String(imported.kerf ?? '') : '3');
  const [rotation, setRotation] = useState(imported ? !!imported.allowRotation : true), [algorithm, setAlgorithm] = useState('');
  const [goal, setGoal] = useState('waste'), [pricingOpen, setPricingOpen] = useState(false);
  const [pricing, setPricing] = useState({ currency: 'SEK', vat_rate: 25, prices_include_vat: true });
  const restoredPricing = useRef(false);
  const draftStarted = useRef(Boolean(imported));
  const [attempted, setAttempted] = useState(false), [materialMessage, setMaterialMessage] = useState('');
  const [result, setResult] = useState(null), [appliedStock, setAppliedStock] = useState(null);
  const [loading, setLoading] = useState(false), [apiError, setApiError] = useState('');
  const revision = useRef(0), apiErrorHeading = useRef(null);
  const [groups, setGroups] = useState([]);
  const library = usePlannerLibrary(user?.id, getUserSheetProjects);
  const { plans: projects } = library;
  const editId = new URLSearchParams(location.search).get('edit');
  const requestedProject = projects.find(project => String(project.id) === editId);
  const [projectsStatus, setProjectsStatus] = useState('loading'), [projectLoadAttempt, setProjectLoadAttempt] = useState(0);
  const [planName, setPlanName] = useState(imported?.name || ''), [editingProject, setEditingProject] = useState(null);
  const [saveMode, setSaveMode] = useState('new'), [saveAttempted, setSaveAttempted] = useState(false);
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(null), [saveError, setSaveError] = useState(null);
  const [confirmUpdate, setConfirmUpdate] = useState(false), [loadOpen, setLoadOpen] = useState(false);
  const saveRequest = useRef(null), saveHeading = useRef(null), saveErrorHeading = useRef(null);
  const { groupId, setGroupId, newName, setNewName, resolve } = useProjectChoice({
    groups, fallbackName: planName, onCreated: group => setGroups(previous => [group, ...previous]),
  });

  useEffect(() => {
    let current = true;
    if (!user) return;
    getUserSettings().then(settings => {
      if (current && !draftStarted.current) {
        if (settings.default_sheet_sizes?.length) {
          setFormats(settings.default_sheet_sizes.map(({ width, height }, index) => ({
            id: `sheet_${index + 1}`, width: String(width), height: String(height), price: '',
          })));
        }
        if (settings.default_sheet_kerf != null) setKerf(String(settings.default_sheet_kerf));
      }
      if (current && !restoredPricing.current) setPricing({
        currency: settings.default_currency || 'SEK', vat_rate: settings.default_vat_rate ?? 25,
        prices_include_vat: settings.default_prices_include_vat ?? true,
      });
    }).catch(() => {});
    return () => { current = false; };
  }, [user?.id]);
  useEffect(() => {
    let current = true;
    setProjectsStatus('loading');
    getProjectGroups().then(items => { if (current) { setGroups(items); setProjectsStatus('ready'); } })
      .catch(() => { if (current) setProjectsStatus('error'); });
    return () => { current = false; };
  }, [user?.id, projectLoadAttempt]);
  useLayoutEffect(() => () => { saveRequest.current = null; revision.current += 1; }, [user?.id]);
  useLayoutEffect(() => {
    if (saveError) focusDestination(saveErrorHeading.current);
    else if (saved) focusDestination(saveHeading.current);
    else if (apiError) focusDestination(apiErrorHeading.current);
  }, [saved, saveError, apiError]);

  const retire = () => {
    draftStarted.current = true;
    revision.current += 1;
    setResult(null); setAppliedStock(null); setSaved(null); setLoading(false); setApiError(''); setSaveError(null);
  };
  const changeSpecification = () => {
    retire();
    const priced = formats.some(format => !blank(format.price));
    if (priced) setFormats(previous => previous.map(format => ({ ...format, price: '' })));
    setMaterialMessage(priced ? t('sheetStock.pricesCleared') : '');
  };
  const changeProduct = next => {
    if (JSON.stringify([product.type, product.text, product.product?.id, product.details])
      !== JSON.stringify([next.type, next.text, next.product?.id, next.details])) changeSpecification();
    setProduct(next);
  };
  const changeThickness = value => {
    if (value !== thickness) changeSpecification();
    setThickness(value);
    if (product.product?.thickness && Number(value) !== product.product.thickness) {
      setMaterialMessage(t('sheetStock.thicknessChanged', { nominal: mm(product.product.thickness), thickness: value || '—' }));
    }
  };
  const setPhysical = setter => value => { retire(); setter(value); };
  const changeFormat = (id, field, value) => { retire(); setFormats(previous => previous.map(format => format.id === id ? { ...format, [field]: value } : format)); };
  const addFormat = (size) => {
    if (formats.length >= MAX_SHEET_FORMATS) return;
    const id = nextId(formats, 'sheet');
    retire(); setFormats(previous => [...previous, { id, width: size ? String(size.width) : '', height: size ? String(size.height) : '', price: '' }]);
    window.setTimeout(() => focusDestination(document.getElementById(`sheet-width-${id}`)), 0);
  };
  const removeFormat = id => {
    if (formats.length <= 1) return;
    retire(); setFormats(previous => previous.filter(format => format.id !== id));
    window.setTimeout(() => document.querySelector('#sheet-stock .sheet-stock-actions button')?.focus(), 0);
  };
  const changePart = (index, field, value) => { retire(); setParts(previous => previous.map((part, i) => i === index ? { ...part, [field]: value } : part)); };
  const example = () => {
    retire(); setParts([
      { id: 'shelf_back', width: '800', height: '400', quantity: '2', name: t('workflow.exampleShelfBack') },
      { id: 'shelf_side', width: '300', height: '400', quantity: '4', name: t('workflow.exampleShelfSide') },
      { id: 'shelf_bottom', width: '780', height: '280', quantity: '2', name: t('workflow.exampleShelfBottom') },
    ]);
  };
  const loadProject = project => {
    retire();
    setParts(restoreParts(project.parts_data));
    setFormats(restoreSheetFormats(project));
    setThickness(project.sheet_thickness == null ? '' : String(project.sheet_thickness)); setKerf(String(project.kerf_width));
    setProduct(project.product ? { ...selectionFromSnapshot(project.product), savedDetails: project.product.details, detailLabels: project.product.detail_labels } : selectionFromLegacyMaterial('sheet', materialLabel(project.material_type || '', t)));
    setAlgorithm(project.algorithm || ''); setRotation(project.allow_rotation !== false);
    setGoal(project.stock_options?.optimization_goal || 'waste');
    const savedPricing = project.stock_options?.pricing || project.pricing;
    if (savedPricing) { restoredPricing.current = true; setPricing(savedPricing); }
    setGroupId(project.project_group_id || ''); setPlanName(project.name); setEditingProject(project); setSaveMode('update');
    setAttempted(false); setMaterialMessage(''); setLoadOpen(false); setStep(0);
  };
  useEffect(() => {
    if (requestedProject) { loadProject(requestedProject); navigate(location.pathname, { replace: true }); }
  }, [requestedProject, location.pathname, navigate]);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('import') !== '3d') return;
    try {
      const data = JSON.parse(localStorage.getItem('partsible-3d-sheet-import'));
      if (!data || data.source !== 'model-cutlist-sheet' || !data.parts?.length) throw new Error('Missing cutlist');
      retire();
      setParts(restoreParts(data.parts));
      setPlanName(data.projectName || '');
      if (data.product?.type) setProduct(data.product);
      if (data.sheetThickness != null) setThickness(String(data.sheetThickness));
      if (data.sheetWidth != null && data.sheetHeight != null) setFormats([{
        id: 'sheet_1', width: String(data.sheetWidth), height: String(data.sheetHeight), price: data.sheetPrice || '',
      }]);
      if (data.kerf != null) setKerf(String(data.kerf));
      if (data.allowRotation != null) setRotation(data.allowRotation);
      localStorage.removeItem('partsible-3d-sheet-import');
      navigate(location.pathname, { replace: true });
    } catch { setApiError(t('measurementUi.handoffReadFailed')); }
  }, [location.pathname, location.search]);

  const currentPartErrors = partErrors(parts, t);
  const sizeErrors = formats.map((format, index) => {
    const duplicate = formats.some((other, i) => i < index && Number(other.width) === Number(format.width) && Number(other.height) === Number(format.height));
    return {
      width: duplicate ? t('sheetStock.sizeError') : millimetresError(format.width, 100, 10000, t),
      height: millimetresError(format.height, 100, 10000, t),
    };
  });
  const settingsErrors = { thickness: millimetresError(thickness, 1, Number.MAX_SAFE_INTEGER, t), kerf: millimetresError(kerf, 1, 50, t) };
  const stockWrong = sizeErrors.some(errors => errors.width || errors.height);
  const settingsWrong = !!(settingsErrors.thickness || settingsErrors.kerf);
  const partsWrong = !parts.length || currentPartErrors.some(errors => Object.keys(errors).length);
  const missingPrices = formats.filter(priceMissing);
  const malformedPrice = formats.some(format => !blank(format.price) && priceMissing(format));
  const pricesWrong = malformedPrice || (goal === 'cost' && missingPrices.length > 0);
  const incomplete = stockWrong || settingsWrong || partsWrong || pricesWrong;
  const count = parts.reduce((sum, part) => sum + (isValidSheetQuantity(part.quantity) ? Number(part.quantity) : 0), 0);
  const visibleErrors = (errors, values) => Object.fromEntries(Object.entries(errors).filter(([field, error]) => error && (attempted || !blank(values[field]))));
  const description = sheetSelectionDescription(product, Number(thickness), i18n.language, catalogue, t('sheetStock.unspecified'));
  const snapshot = () => sheetSnapshot(product, Number(thickness), i18n.language, catalogue);
  const stockOptions = () => ({ available_sheet_formats: serializeSheetFormats(formats), optimization_goal: goal, pricing });
  const focusPrices = () => {
    setPricingOpen(true);
    const first = formats.find(format => priceMissing(format));
    window.setTimeout(() => focusDestination(document.getElementById(`sheet-price-${first?.id}`)), 0);
  };
  const goCorrection = () => {
    if (stockWrong) return focusSection('sheet-stock');
    if (settingsWrong) return window.setTimeout(() => focusDestination(document.getElementById(settingsErrors.thickness ? 'sheet-thickness' : 'sheet-kerf')), 0);
    if (partsWrong) return focusSection('sheet-parts');
    focusPrices();
  };
  const calculate = async event => {
    event.preventDefault();
    if (loading) return;
    setAttempted(true); setApiError('');
    if (incomplete) { goCorrection(); return; }
    const requestRevision = ++revision.current;
    const options = stockOptions();
    setLoading(true); setResult(null); setSaved(null);
    try {
      const response = await optimizeSheetCutting(parts, null, null, kerf,
        product.type ? [description.identity, description.details].filter(Boolean).join(' · ') : '',
        algorithm || undefined, rotation, options);
      if (revision.current !== requestRevision) return;
      setResult(response); setAppliedStock(options); setStep(1);
    } catch (error) {
      if (revision.current === requestRevision) setApiError(error.message || t('auditUi.unknownError'));
    } finally { if (revision.current === requestRevision) setLoading(false); }
  };
  const nameError = saveAttempted && !planName.trim() ? t('auditUi.nameRequired') : '';
  const savePlan = async () => {
    if (saveRequest.current || saved || projectsStatus !== 'ready' || !result) return;
    const request = {}; saveRequest.current = request;
    const isCurrent = () => saveRequest.current === request;
    let stage = 'project';
    setSaving(true); setSaveError(null);
    try {
      const projectGroupId = await resolve({ isCurrent });
      if (!isCurrent()) return;
      stage = 'plan';
      const project = await saveSheetProject({
        id: saveMode === 'update' ? editingProject?.id : undefined,
        name: planName.trim(), projectGroupId, parts, stockOptions: appliedStock,
        sheetThickness: thickness, kerfWidth: kerf, materialType: product.type ? description.name : '',
        product: snapshot(), algorithm, allowRotation: rotation, result, pricing: null,
      });
      if (!isCurrent()) return;
      setSaved(project);
      library.retry();
    } catch (error) { if (isCurrent()) setSaveError({ stage, message: error.message || t('auditUi.saveFailed') }); }
    finally { if (isCurrent()) { saveRequest.current = null; setSaving(false); } }
  };
  const submitSave = event => {
    event.preventDefault();
    if (saveRequest.current || saved || projectsStatus !== 'ready') return;
    setSaveAttempted(true); setSaveError(null);
    if (!planName.trim()) { focusSection('sheet-save'); return; }
    if (saveMode === 'update') { setConfirmUpdate(true); return; }
    savePlan();
  };
  const savedGroupName = saved ? groups.find(group => group.id === saved.project_group_id)?.name : null;
  const steps = [
    { label: t('workflow.parts'), reachable: true, summary: t('sheetStock.partsSummary', { count, sizes: t('sheetStock.formatCount', { count: formats.length }) }) },
    { label: t('workflow.thePlan'), reachable: !!result, summary: result ? t('workflow.sheetsSummary', { count: result.total_sheets, efficiency: result.overall_efficiency.toFixed(1) }) : '', locked: t('workflow.packsFromParts') },
    { label: t('workflow.save'), reachable: !!result, summary: saved ? t('workflow.savedAs', { name: saved.name }) : t('workflow.planDetails'), locked: t('workflow.waitsForLayout') },
  ];
  const resultProject = result ? { material_type: product.type ? description.name : '', product: snapshot(), sheet_thickness: Number(thickness), stock_options: appliedStock, optimization_result: result } : null;

  if (editId) return <PlanPageShell t={t} loading error={library.error} retry={library.retry}
    missing={!library.loading && !library.error && !requestedProject} />;
  const longestSide = parts.reduce((max, part) => Math.max(max, Number(part.width) || 0, Number(part.height) || 0), 1);
  return <CatalogPage bodyClassName="workbench">
    <PlanSteps steps={steps} current={step} onSelect={setStep} disabled={saving} />
    {apiError && <div className="alert-danger" role="alert" data-testid="api-error"><h2 ref={apiErrorHeading} tabIndex={-1}>{apiError}</h2></div>}
    {step === 0 && <form className="step-view sheet-planner planner-input" onSubmit={calculate} noValidate>
      <div className="step-head"><div><h1 className="step-h1">{t('common.sheetCutting')}</h1>
        <p className="step-lede">{t('workbench.sheetIntro')}</p>
        <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p></div>
        <div className="workbench-actions">
          <button type="button" className="btn-text" onClick={example}>{t('workflow.tryExample')}</button>
          <button type="button" className="btn-text" onClick={modalTrigger(() => setLoadOpen(true))}>{t('workflow.loadSavedPlan')}</button>
        </div>
      </div>
      <SectionCard id="sheet-stock" title={t('sheetStock.title')} status={stockWrong || settingsWrong
        ? <SectionStatus todo={t('sheetStock.checkSizes')} />
        : <SectionStatus neutral={t('sheetStock.formatCount', { count: formats.length })} />}>
        <SheetStockFields formats={formats} onFormat={changeFormat} onAdd={addFormat} onRemove={removeFormat}
          errors={sizeErrors.map((errors, index) => visibleErrors(errors, formats[index]))}
          product={product} onProduct={changeProduct}
          onThicknessFromProduct={entry => { if (String(entry.thickness) !== thickness) changeSpecification(); setThickness(String(entry.thickness)); }}
          thickness={thickness} onThickness={changeThickness} kerf={kerf} onKerf={setPhysical(setKerf)}
          rotation={rotation} onRotation={setPhysical(setRotation)}
          settingsErrors={visibleErrors(settingsErrors, { thickness, kerf })} message={materialMessage} />
      </SectionCard>
      <SectionCard id="sheet-parts" title={t('workflow.partsToCut')} status={<SectionStatus todo={partsWrong ? t('sheetStock.checkParts') : null} done={t('sheetUi.partsDone', { count })} />}>
        <table className="cat-table parts-table">
          <thead><tr>
            <th>{t('workflow.width')}<span className="req-mark" aria-hidden="true" /></th>
            <th>{t('workflow.height')}<span className="req-mark" aria-hidden="true" /></th>
            <th>{t('workflow.qty')}<span className="req-mark" aria-hidden="true" /></th>
            <th>{t('workflow.name')} <span className="opt-mark">{t('formUi.optionalMark')}</span></th>
            <th className="relative-size">{t('workbench.relativeSizes')}</th><th aria-label={t('common.remove')} />
          </tr></thead>
          <tbody>{parts.map((part, index) => <SheetPartRow key={part.id} part={part} index={index} longestSide={longestSide} handlePartChange={changePart} removePart={index => { retire(); setParts(previous => previous.filter((_, i) => i !== index)); }} canRemove={parts.length > 1} error={visibleErrors(currentPartErrors[index], part)} />)}
            <tr className="is-sum"><td>Σ</td><td /><td>{count}</td><td colSpan="3" /></tr>
          </tbody>
        </table>
        <div className="sheet-part-actions"><button type="button" className="btn-primary" onClick={() => { retire(); setParts(previous => [...previous, blankPart(nextId(previous, 'part'))]); }}><Plus /> {t('workflow.addPart')}</button></div>
      </SectionCard>
      <div id="sheet-pricing"><Disclosure title={t('sheetStock.pricesTitle')} hint={t('sheetStock.pricesSummary', { priced: formats.length - missingPrices.length, count: formats.length, goal: t(goal === 'cost' ? 'ui.leastMoney' : 'ui.leastWaste') })} open={pricingOpen} onToggle={() => setPricingOpen(open => !open)}>
        <p className="synthetic">{pricing.currency} · {t(pricing.prices_include_vat ? 'ui.includingVat' : 'ui.excludingVat')} ({pricing.vat_rate}%)</p>
        <div className="sheet-price-list">{formats.map(format => <div className="sheet-price-row" key={format.id}>
          <span>{blank(format.width) ? '—' : mm(Number(format.width))} × {blank(format.height) ? '—' : mm(Number(format.height))} mm</span>
          <FormField label={t('sheetStock.unitPrice', { currency: pricing.currency })} required={goal === 'cost'} optional={goal !== 'cost'} error={((attempted || !blank(format.price)) && priceMissing(format)) && (goal === 'cost' || !blank(format.price)) ? t('sheetStock.priceRequired') : undefined}>
            <input id={`sheet-price-${format.id}`} type="number" min="0" step=".01" className="form-input dimension-input" value={format.price}
              aria-label={t('sheetStock.priceAria', { currency: pricing.currency, size: `${mm(Number(format.width))} × ${mm(Number(format.height))} mm` })}
              onChange={event => changeFormat(format.id, 'price', event.target.value)} />
          </FormField>
        </div>)}</div>
        <fieldset className="sheet-goal"><legend className="form-label">{t('ui.whatChase')}</legend>{['waste', 'cost'].map(value => <label key={value}><input type="radio" name="sheet-goal" value={value} checked={goal === value} onChange={() => { retire(); setGoal(value); setAttempted(false); }} /><span><b>{t(value === 'cost' ? 'ui.leastMoney' : 'ui.leastWaste')}</b><small>{t(value === 'cost' ? 'sheetStock.costHint' : 'sheetStock.wasteHint')}</small></span></label>)}</fieldset>
        {goal === 'cost' && missingPrices.length > 0 && <div className="sheet-cost-guidance"><p>{t('sheetStock.missingPrices')}</p><button type="button" className="btn-link" onClick={focusPrices}>{t('sheetStock.addPrices')} ↗</button></div>}
        <FormField label={t('ui.packingStrategy')}><select id="sheet-algorithm" className="form-select" value={algorithm} onChange={event => setPhysical(setAlgorithm)(event.target.value)}><option value="">{t('ui.autoSelect')}</option>{Object.entries(algorithmKeys).map(([value, key]) => <option value={value} key={value}>{t(key)}</option>)}</select></FormField>
      </Disclosure></div>
      <PlanningReadiness className="sheet-readiness" id="sheet-readiness-title" ready={!incomplete} title={t(incomplete ? 'boardUi.beforePlanning' : 'boardUi.readyToPlan')}
        action={<button type="submit" className="btn-order" disabled={loading}>{loading ? <><Loader /> {t('workflow.packing')}</> : <>{t('workflow.packSheets')} <ArrowRight size={15} /></>}</button>}>
        {incomplete ? <button type="button" className="btn-link" onClick={goCorrection}>{t(stockWrong ? 'sheetStock.checkSizes' : settingsWrong ? 'sheetStock.checkSettings' : partsWrong ? 'sheetStock.checkParts' : 'sheetStock.addPrices')} ↗</button>
          : <p>{t('sheetStock.partsSummary', { count, sizes: t('sheetStock.formatCount', { count: formats.length }) })}</p>}
      </PlanningReadiness>
    </form>}
    {step === 1 && result && <div className="step-view sheet-result">
      <div className="step-head"><div><h1 className="step-h1">{t('sheetResultUi.title')}</h1>
        <p className="plan-material-summary">{description.identity}</p>
        {description.details && <p className="sheet-result-material-details">{description.details}</p>}
      </div></div>
      <div className="board-plan-answer"><dl className="plan-facts">
        <div className="plan-fact"><dt>{t('sheetPlan.sheets')}</dt><dd>{result.total_sheets}</dd></div>
        <div className="plan-fact"><dt>{t('sheetResultUi.purchasedArea')}</dt><dd>{(result.sheets.reduce((sum, sheet) => sum + sheet.sheet_width * sheet.sheet_height, 0) / 1000000).toLocaleString(i18n.language, { maximumFractionDigits: 3 })} <span className="board-fact-unit">m²</span></dd></div>
        <div className="plan-fact"><dt>{t('sheetStock.unused')}</dt><dd>{(result.total_waste_area / 1000000).toLocaleString(i18n.language, { maximumFractionDigits: 3 })} <span className="board-fact-unit">m²</span></dd></div>
        <div className="plan-fact"><dt>{t('ui.efficiency')}</dt><dd>{result.overall_efficiency.toLocaleString(i18n.language, { maximumFractionDigits: 1 })} <span className="board-fact-unit">%</span></dd></div>
      </dl></div>
      <SheetResultDisplay result={result} projectName={planName} parts={parts} material={description.identity} materialDetails={description.details} kerf={kerf}
        purchase={<SheetPurchaseTable project={resultProject} refined onAddStockPrices={() => { setStep(0); focusPrices(); }} />} refined />
      <details className="sheet-calculation-details"><summary>{t('sheetResultUi.calculationDetails')}</summary>
        <p>{t('ui.strategy')}: {t(goal === 'cost' ? 'ui.leastMoney' : 'ui.leastWaste')} · {t(algorithmKeys[result.algorithm_used] || 'ui.autoSelected')}</p>
        <p>{t('sheetResultUi.constraints', { kerf: mm(Number(kerf)), rotation: t(rotation ? 'sheetResultUi.rotationAllowed' : 'sheetResultUi.rotationBlocked') })}</p>
        <p>{t('sheetResultUi.unusedExplanation')}</p>
      </details>
      <div className="step-foot"><button type="button" className="btn-text" onClick={() => setStep(0)}><ArrowLeft /> {t('ui.changeParts')}</button><button type="button" className="btn-order" onClick={() => setStep(2)}>{t(saved ? 'ui.backToSave' : 'ui.nameAndSave')} <ArrowRight size={15} /></button></div>
    </div>}
    {step === 2 && result && <form className="step-view is-form board-save" onSubmit={modalTrigger(submitSave)} noValidate>
      <div className="step-head"><div><h1 ref={saveHeading} className="step-h1" tabIndex={-1}>{t(saved ? 'boardSaveUi.savedTitle' : 'workflow.saveThisPlan')}</h1><p className="step-lede">{t(saved ? 'boardSaveUi.savedIntro' : 'boardSaveUi.intro')}</p></div></div>
      {saved ? <div className="saved-mark"><Tick size={16} /><div><h2>{saved.name}</h2><p>{savedGroupName ? t('boardSaveUi.inProject', { group: savedGroupName }) : t('ui.unfiled')}</p></div></div>
        : <><p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p><SavePlanCard id="sheet-save" nameId="plan-name" modeId="sheet-save-mode" nameLabel={t('workflow.planName')} nameTip={false}
          projectName={planName} onProjectName={setPlanName} nameError={nameError} disabled={saving}
          projectLoading={projectsStatus === 'loading'} projectError={projectsStatus === 'error'} onProjectRetry={() => setProjectLoadAttempt(value => value + 1)}
          projectHint={t('boardSaveUi.projectHint')} createOnSaveHint={t('boardSaveUi.createOnSave')}
          status={<SectionStatus error={nameError ? t('boardSaveUi.enterName') : null} todo={projectsStatus !== 'ready' ? t('boardSaveUi.waitingForProjects') : saving ? t('common.saving') : !planName.trim() ? t('boardSaveUi.enterName') : null} done={t('boardSaveUi.ready')} />}
          editingProject={editingProject} onEditingProject={setEditingProject} saveMode={saveMode} onSaveMode={setSaveMode} userProjects={projects}
          projectGroups={groups} groupId={groupId} onGroupId={setGroupId} newName={newName} onNewName={setNewName} /></>}
      {saveError && !saved && <div className="board-save-error alert-danger" role="alert"><h2 tabIndex={-1} ref={saveErrorHeading}>{t(saveError.stage === 'project' ? 'boardSaveUi.projectFailed' : 'boardSaveUi.saveFailed')}</h2><p>{saveError.message}</p><p>{t('boardSaveUi.retryHint')}</p></div>}
      <div className="step-foot"><button type="button" className="btn-text" onClick={() => setStep(1)} disabled={saving}><ArrowLeft /> {t('workflow.backToPlan')}</button>
        <div className="step-foot-act">{saved ? <Link className="btn-order" to={`/sheet-cutting/plan/${encodeURIComponent(saved.id)}`}>{t('projectUi.openPlan')} <ArrowRight size={15} /></Link>
          : <button type="submit" className="btn-order" disabled={saving || projectsStatus !== 'ready'}>{saving ? <><Loader /> {t('common.saving')}</> : <>{t(saveError ? 'boardSaveUi.retrySave' : saveMode === 'update' ? 'workflow.updatePlan' : 'workflow.savePlan')} <ArrowRight size={15} /></>}</button>}</div></div>
      <p className={saving ? 'board-save-pending' : 'sr-only'} role="status">{saving ? t('boardSaveUi.pending') : saved ? t('workflow.planSaved') : ''}</p>
      {saved && <div className="board-save-links"><Link to="/dashboard" className="btn-text">{t('projects.myProjects')}</Link><Link to="/" className="btn-text">{t('ui.startAnotherPlan')}</Link></div>}
    </form>}
    <ConfirmDialog open={confirmUpdate} title={t('ui.updatePlanTitle')} message={t('ui.updatePlanConfirm', { name: editingProject?.name || planName })} confirmLabel={t('ui.updateExistingPlan')} danger={false} onConfirm={() => { setConfirmUpdate(false); savePlan(); }} onCancel={() => setConfirmUpdate(false)} />
    {loadOpen && <Modal aria-label={t('workflow.loadSavedPlan')} title={t('ui.savedPlans')} onClose={() => setLoadOpen(false)}><div className="sheet-load-plans">
      <PlannerLibraryStatus library={library}>{!projects.length ? <p>{t('ui.nothingSavedShort')}</p> : projects.map(project => <div key={project.id}><span>{project.name}</span><button type="button" className="btn-primary" onClick={() => loadProject(project)}>{t('ui.load')}</button></div>)}</PlannerLibraryStatus>
    </div></Modal>}
  </CatalogPage>;
};

export default SheetOptimizer;
