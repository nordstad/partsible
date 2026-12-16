import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import CatalogPage from './CatalogPage';
import sampleUrl from '../assets/bench.stl?url';
import Loader from './Loader';
import Disclosure from './Disclosure';
import ProjectPicker, { NEW_PROJECT } from './ProjectPicker';
import PlanSteps from './PlanSteps';
import PlanningReadiness from './PlanningReadiness';
import ModelGroupSettings from './ModelGroupSettings';
import ModelSourceParts from './ModelSourceParts';
import ModelPlanResults, { modelPlanDocument } from './ModelPlanResults';
import ProductPicker, { CatalogueChoice } from './ProductPicker';
import FormField, { FormLegend, SectionCard, SectionStatus } from './FormField';
import ConfirmDialog from './ConfirmDialog';
import { modalTrigger } from './Modal';
import { useAuth } from '../contexts/AuthContext';
import { ArrowLeft, ArrowRight, CubeIcon } from './icons';
import {
  process3DCutlist, processStepCutlist, optimizeCutting, saveProject,
  optimizeSheetCutting, saveSheetProject, getProjectGroups, createProjectGroup,
  getUserProjects, getUserSheetProjects, getUserSettings,
} from '../utils/api';
import {
  groupBoards, groupSheets, groupLabel, planNameFor, resolveMaterial,
  groupDimensions, groupDims, groupMemoryKey, initialConfig, boardCostPayloads,
  sheetPricingPayload, applySettingsToAll, validateGroupConfig, standaloneHandoff,
  boardPartsForGroup, sheetPartsForGroup,
} from '../utils/modelGroups';
import { loadCatalogue, buildSnapshot } from '../utils/catalogue';
import { focusDestination } from '../utils/focusDestination';
import { colourForModelGroup, colourForModelPart, partKey } from '../utils/modelPreview';
import { VISUALLY_HIDDEN } from '../utils/visuallyHidden';
import { modelFileAccept } from '../utils/modelFileAccept';
import { rememberProjectChoice } from '../hooks/useProjectChoice';
import { formatMillimetres as mm } from '../utils/measurements';
import { printProjectPlans } from '../utils/printProject';
import { buildBoardPlanHtml } from '../utils/boardPlanPrint';
import { buildSheetPlanHtml } from '../utils/sheetPlanPrint';

const ModelPreview = lazy(() => import('./ModelPreview'));
const ModelPartsPreview = lazy(() => import('./ModelPartsPreview'));
const extensionOf = name => name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] || '';
const baseName = name => name.replace(/\.[a-z0-9]+$/i, '');
const DEFAULT_MONEY = { currency: 'SEK', vatRate: 25, pricesIncludeVat: true };
const ACCEPTED = ['.stl', '.step', '.stp'];
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const planPath = plan => `/${plan.projectType === 'board' ? 'cutting' : 'sheet-cutting'}/plan/${encodeURIComponent(plan.id)}`;

const ModelCutlistOptimizer = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [file, setFile] = useState(null), [dragActive, setDragActive] = useState(false);
  const sampleRequest = useRef(null);
  const [pinnedGroup, setPinnedGroup] = useState(null);
  const [reading, setReading] = useState(false), [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]), [limitsOpen, setLimitsOpen] = useState(false);
  const [skippedOpen, setSkippedOpen] = useState(false);
  const [groups, setGroups] = useState([]), [configs, setConfigs] = useState({});
  const [selectedIds, setSelectedIds] = useState(new Set()), [expandedIds, setExpandedIds] = useState(new Set());
  const [highlightedGroupId, setHighlightedGroupId] = useState(null), [highlightedPartKey, setHighlightedPartKey] = useState(null);
  const [money, setMoney] = useState(DEFAULT_MONEY);
  const defaultsRequest = useRef(null);
  const [attempted, setAttempted] = useState(false), [notice, setNotice] = useState('');
  const [plans, setPlans] = useState({}), [calculationErrors, setCalculationErrors] = useState({});
  const [calculationStarted, setCalculationStarted] = useState(false), [calculating, setCalculating] = useState(false);
  const [runningId, setRunningId] = useState(null), [activeId, setActiveId] = useState(null);
  const [priceFocus, setPriceFocus] = useState(null), [printing, setPrinting] = useState(false);
  const [projectGroups, setProjectGroups] = useState([]), [projectsStatus, setProjectsStatus] = useState('loading');
  const [projectAttempt, setProjectAttempt] = useState(0), [selectedGroupId, setSelectedGroupId] = useState(NEW_PROJECT);
  const [newProjectName, setNewProjectName] = useState(''), [planNames, setPlanNames] = useState({});
  const [lookup, setLookup] = useState({ id: null, status: 'loading', plans: [] }), [lookupAttempt, setLookupAttempt] = useState(0);
  const [replacementIds, setReplacementIds] = useState({}), [confirmation, setConfirmation] = useState(null);
  const [saving, setSaving] = useState(false), [savedPlans, setSavedPlans] = useState({});
  const [saveErrors, setSaveErrors] = useState({}), [saveAttempted, setSaveAttempted] = useState(false);
  const [savedDestination, setSavedDestination] = useState(null);
  const readRequest = useRef(null), calculationRequest = useRef(null), saveRequest = useRef(null);
  const projectTouched = useRef(false), errorHeading = useRef(null), saveHeading = useRef(null);
  const saveErrorHeading = useRef(null), calculationErrorHeading = useRef(null);
  const lookupRetryFocus = useRef(false), lookupRetryButton = useRef(null);

  const modelName = file ? baseName(file.name) : t('workflow.model');
  const selectedGroups = groups.filter(group => selectedIds.has(group.id));
  const labelOf = group => groupLabel(group, configs[group.id] || {}, t, i18n.language);
  const nameOf = group => planNames[group.id] ?? planNameFor(modelName, group, configs[group.id] || {}, t, i18n.language);
  const groupDomId = group => `model-group-${groups.indexOf(group)}`;
  const validation = Object.fromEntries(selectedGroups.map(group => [group.id, validateGroupConfig(group, configs[group.id], t)]));
  const blockedGroup = selectedGroups.find(group => validation[group.id].hasErrors);
  const allCalculated = selectedGroups.length > 0 && selectedGroups.every(group => plans[group.id]);
  const savedCount = selectedGroups.filter(group => savedPlans[group.id]).length;
  const allSaved = selectedGroups.length > 0 && savedCount === selectedGroups.length;
  const busy = saving || !!confirmation;
  const currentLookup = lookup.id === selectedGroupId && lookup.status === 'ready';

  useLayoutEffect(() => () => {
    sampleRequest.current?.abort();
    readRequest.current = null;
    calculationRequest.current = null;
    saveRequest.current = null;
  }, [user?.id]);
  useLayoutEffect(() => {
    if (error) focusDestination(errorHeading.current);
  }, [error]);
  useLayoutEffect(() => {
    if (allSaved) focusDestination(saveHeading.current);
    else if (Object.keys(saveErrors).length && !saving) focusDestination(saveErrorHeading.current);
  }, [allSaved, saveErrors, saving]);
  useLayoutEffect(() => {
    if (!lookupRetryFocus.current || lookup.id !== selectedGroupId || lookup.status === 'loading' || step !== 3) return;
    lookupRetryFocus.current = false;
    focusDestination(lookup.status === 'error' ? lookupRetryButton.current
      : document.querySelector('.model-replacements select') || document.getElementById('plan-project'));
  }, [lookup, selectedGroupId, step]);
  useEffect(() => {
    let current = true;
    defaultsRequest.current = user ? getUserSettings().then(settings => {
      if (!current) return;
      setMoney({
        currency: settings?.default_currency || DEFAULT_MONEY.currency,
        vatRate: Number.isFinite(settings?.default_vat_rate) ? settings.default_vat_rate : DEFAULT_MONEY.vatRate,
        pricesIncludeVat: typeof settings?.default_prices_include_vat === 'boolean' ? settings.default_prices_include_vat : true,
      });
      return {
        sheetSize: settings?.default_sheet_sizes?.[0],
        sheetKerf: settings?.default_sheet_kerf,
        ...(settings?.default_board_lengths?.length ? { boards: settings.default_board_lengths.map(String) } : {}),
        ...(settings?.default_saw_blade_width > 0 ? { boardKerf: String(settings.default_saw_blade_width) } : {}),
      };
    }).catch(() => ({})) : null;
    return () => { current = false; };
  }, [user?.id]);
  useEffect(() => {
    if (step !== 3 || !user) return;
    let current = true;
    setProjectsStatus('loading');
    getProjectGroups().then(list => {
      if (!current) return;
      setProjectGroups(list);
      setProjectsStatus('ready');
      const existing = list.find(group => group.name.trim().toLowerCase() === modelName.trim().toLowerCase());
      if (existing && !projectTouched.current) setSelectedGroupId(existing.id);
    }).catch(() => { if (current) setProjectsStatus('error'); });
    return () => { current = false; };
  }, [step === 3, user?.id, projectAttempt]);
  useEffect(() => {
    if (step !== 3 || !user) return;
    let current = true;
    if (!selectedGroupId || selectedGroupId === NEW_PROJECT) {
      setLookup({ id: selectedGroupId, status: 'ready', plans: [] });
      return;
    }
    setLookup({ id: selectedGroupId, status: 'loading', plans: [] });
    Promise.all([getUserProjects(), getUserSheetProjects()]).then(([boards, sheets]) => {
      if (!current) return;
      const tagged = [...boards.map(plan => ({ ...plan, kind: 'board' })), ...sheets.map(plan => ({ ...plan, kind: 'sheet' }))];
      setLookup({ id: selectedGroupId, status: 'ready', plans: tagged.filter(plan => String(plan.project_group_id) === String(selectedGroupId)) });
    }).catch(() => { if (current) setLookup({ id: selectedGroupId, status: 'error', plans: [] }); });
    return () => { current = false; };
  }, [step === 3, selectedGroupId, user?.id, lookupAttempt]);

  const retirePlans = () => {
    calculationRequest.current = null;
    setCalculating(false);
    setRunningId(null);
    setPlans({});
    setCalculationErrors({});
    setCalculationStarted(false);
    setSavedPlans({});
    setSaveErrors({});
    setReplacementIds({});
    setConfirmation(null);
    setNotice(t('modelFlow.inputsChanged'));
  };
  const retireModel = () => {
    setPinnedGroup(null);
    readRequest.current = null;
    setReading(false);
    retirePlans();
    setWarnings([]);
    setSkippedOpen(false);
    setGroups([]);
    setConfigs({});
    setSelectedIds(new Set());
    setExpandedIds(new Set());
    setHighlightedGroupId(null);
    setHighlightedPartKey(null);
    setPlanNames({});
    setAttempted(false);
    setNotice('');
    setPriceFocus(null);
    projectTouched.current = false;
  };
  const acceptFile = candidate => {
    if (!candidate || busy) return;
    sampleRequest.current?.abort();
    if (!ACCEPTED.includes(extensionOf(candidate.name))) { setError(t('ui.modelFileRequired')); return; }
    retireModel();
    if (candidate.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setError(t('measurementUi.uploadTooLarge'));
      return;
    }
    setFile(candidate);
    setError('');
    setSelectedGroupId(NEW_PROJECT);
    setNewProjectName(baseName(candidate.name));
  };
  const loadSample = async () => {
    sampleRequest.current?.abort();
    const request = new AbortController();
    sampleRequest.current = request;
    try {
      const response = await fetch(sampleUrl, { signal: request.signal });
      if (!response.ok) throw new Error();
      const data = await response.blob();
      if (!request.signal.aborted) acceptFile(new File([data], 'bench.stl'));
    } catch {
      if (!request.signal.aborted) setError(t('workbench.exampleError'));
    }
  };
  const removeFile = () => { if (!busy) { retireModel(); setFile(null); setError(''); } };
  const readModel = async () => {
    if (readRequest.current || busy) return;
    if (!file) { setError(t('ui.modelFileRequired')); return; }
    const request = {};
    readRequest.current = request;
    const isCurrent = () => readRequest.current === request;
    retirePlans();
    setReading(true);
    setError('');
    setWarnings([]);
    try {
      const data = extensionOf(file.name) === '.stl' ? await process3DCutlist(file) : await processStepCutlist(file);
      if (!isCurrent()) return;
      setWarnings(data.warnings || []);
      const [catalogue, defaults] = await Promise.all([loadCatalogue().catch(() => null), defaultsRequest.current]);
      if (!isCurrent()) return;
      const found = [...groupBoards(data.boards || [], catalogue), ...groupSheets(data.sheets || [], catalogue)];
      if (!found.length) { setError(t('ui.noModelComponents')); return; }
      setGroups(found);
      setConfigs(Object.fromEntries(found.map(group => [group.id, initialConfig(group, defaults ?? {}, catalogue)])));
      setSelectedIds(new Set(found.map(group => group.id)));
      setExpandedIds(new Set());
      setNotice('');
      setStep(1);
    } catch (failure) {
      if (isCurrent()) setError(failure.message || t('ui.modelReadFailed'));
    } finally {
      if (isCurrent()) { readRequest.current = null; setReading(false); }
    }
  };
  const updateConfig = (id, patch) => {
    if (busy) return;
    retirePlans();
    setConfigs(previous => ({ ...previous, [id]: { ...previous[id], ...patch } }));
  };
  const toggleSelected = id => {
    if (busy) return;
    retirePlans();
    setSelectedIds(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };
  const clearHighlight = () => { setHighlightedGroupId(null); setHighlightedPartKey(null); };
  const focusCorrection = group => requestAnimationFrame(() => {
    const section = document.getElementById(groupDomId(group));
    focusDestination(section?.querySelector('[aria-invalid="true"]') || section);
  });
  const planGroupAlone = group => {
    if (validation[group.id]?.hasErrors || validateGroupConfig(group, configs[group.id], t).hasErrors) {
      setAttempted(true); focusCorrection(group); return;
    }
    const { key, path, data } = standaloneHandoff(group, configs[group.id], nameOf(group));
    try { localStorage.setItem(key, JSON.stringify(data)); window.location.href = path; }
    catch { setNotice(t('measurementUi.handoffFailed')); }
  };
  const calculatePlans = async event => {
    event?.preventDefault();
    if (calculationRequest.current || busy) return;
    setAttempted(true);
    if (!selectedGroups.length) { focusDestination(document.querySelector('.model-include')); return; }
    if (blockedGroup) { focusCorrection(blockedGroup); return; }
    const request = {};
    calculationRequest.current = request;
    const isCurrent = () => calculationRequest.current === request;
    const batch = selectedGroups.map(group => ({
      group, config: configs[group.id], money: { ...money }, name: nameOf(group),
      parts: group.kind === 'board' ? boardPartsForGroup(group) : sheetPartsForGroup(group),
      material: resolveMaterial(configs[group.id], i18n.language, group),
      product: buildSnapshot(configs[group.id].product, i18n.language, groupDimensions(group)),
    }));
    setCalculationStarted(true);
    setCalculating(true);
    setCalculationErrors({});
    setNotice('');
    setActiveId(batch[0].group.id);
    setStep(2);
    let failed = false;
    for (const entry of batch) {
      if (!isCurrent()) return;
      if (plans[entry.group.id]) continue;
      setRunningId(entry.group.id);
      try {
        const { group, config, parts, material } = entry;
        const cost = group.kind === 'board' ? boardCostPayloads(config, entry.money) : null;
        const result = group.kind === 'board'
          ? await optimizeCutting(parts, config.boards.map(row => row.length), config.kerf, cost.costData)
          : await optimizeSheetCutting(parts, config.sheetWidth, config.sheetHeight, config.kerf, material, undefined, config.allowRotation);
        if (!isCurrent()) return;
        setPlans(previous => ({ ...previous, [group.id]: {
          ...entry, result, boardCosts: cost?.saved || null,
          pricing: group.kind === 'sheet' ? sheetPricingPayload(config, entry.money) : null,
        } }));
        setPlanNames(previous => ({ ...previous, [group.id]: previous[group.id] ?? entry.name }));
      } catch (failure) {
        if (!isCurrent()) return;
        failed = true;
        setCalculationErrors(previous => ({ ...previous, [entry.group.id]: failure.message || t('ui.modelReadFailed') }));
      }
    }
    if (isCurrent()) {
      calculationRequest.current = null;
      setCalculating(false);
      setRunningId(null);
      if (failed) requestAnimationFrame(() => focusDestination(calculationErrorHeading.current));
    }
  };
  const chooseProject = id => {
    if (busy || savedCount) return;
    projectTouched.current = true;
    setSelectedGroupId(id);
    setReplacementIds({});
    setSaveErrors({});
  };
  const captureSave = () => ({
    groupId: selectedGroupId, newName: newProjectName.trim() || modelName,
    entries: selectedGroups.filter(group => !savedPlans[group.id]).map(group => ({
      ...plans[group.id], name: nameOf(group).trim(),
      target: lookup.plans.find(plan => plan.id === replacementIds[group.id] && plan.kind === group.kind),
    })),
  });
  const saveBatch = async batch => {
    if (saveRequest.current || !allCalculated || projectsStatus !== 'ready' || !currentLookup) return;
    const request = {};
    saveRequest.current = request;
    const isCurrent = () => saveRequest.current === request;
    setConfirmation(null);
    setSaving(true);
    setSaveErrors({});
    let groupId = batch.groupId;
    let destinationName = projectGroups.find(group => group.id === groupId)?.name || '';
    try {
      if (groupId === NEW_PROJECT) {
        const project = await createProjectGroup(batch.newName);
        if (!isCurrent()) return;
        groupId = project.id;
        destinationName = project.name;
        projectTouched.current = true;
        setProjectGroups(previous => [project, ...previous]);
        setSelectedGroupId(project.id);
      }
      if (!isCurrent()) return;
      setSavedDestination({ id: groupId, name: destinationName });
      rememberProjectChoice(groupId);
      for (const entry of batch.entries) {
        if (!isCurrent()) return;
        const { group, config, parts, material, product, result, name, target } = entry;
        try {
          const saved = group.kind === 'board' ? await saveProject({
            id: target?.id, name, projectGroupId: groupId, parts,
            boards: config.boards.map(row => row.length), sawKerf: config.kerf,
            materialType: material, product, boardThickness: group.thickness, boardWidth: group.width,
            boardCosts: entry.boardCosts, result,
          }) : await saveSheetProject({
            id: target?.id, name, projectGroupId: groupId, parts,
            sheetWidth: config.sheetWidth, sheetHeight: config.sheetHeight, sheetThickness: group.thickness,
            kerfWidth: config.kerf, materialType: material, product, allowRotation: config.allowRotation,
            result, pricing: entry.pricing,
          });
          if (!isCurrent()) return;
          setSavedPlans(previous => ({ ...previous, [group.id]: { ...saved, name: saved.name || name, projectType: group.kind } }));
        } catch (failure) {
          if (!isCurrent()) return;
          setSaveErrors(previous => ({ ...previous, [group.id]: failure.message || t('auditUi.saveFailed') }));
        }
      }
    } catch (failure) {
      if (isCurrent()) setSaveErrors({ project: failure.message || t('boardSaveUi.projectFailed') });
    } finally {
      if (isCurrent()) { saveRequest.current = null; setSaving(false); }
    }
  };
  const submitSave = event => {
    event?.preventDefault();
    if (busy || saveRequest.current || allSaved || !allCalculated || projectsStatus !== 'ready' || !currentLookup) return;
    setSaveAttempted(true);
    const missing = selectedGroups.find(group => !nameOf(group).trim());
    if (missing) { focusDestination(document.getElementById(`model-name-${groups.indexOf(missing)}`)); return; }
    const batch = captureSave();
    if (batch.entries.some(entry => entry.target)) modalTrigger(() => setConfirmation(batch))(event);
    else saveBatch(batch);
  };
  const navigateStep = next => {
    if (busy) return;
    if (next === 1 && !groups.length || next === 2 && !calculationStarted || next === 3 && (!allCalculated || calculating)) return;
    setStep(next);
  };
  const printPlans = async () => {
    if (printing || !allCalculated) return;
    setPrinting(true);
    try {
      await printProjectPlans({
        title: modelName, meta: t('modelFlow.notSaved'), paper: 'a4',
        plans: selectedGroups.map(group => {
          const project = modelPlanDocument(plans[group.id], nameOf(group), t, i18n.language);
          return { name: project.name, facts: [], bodyHtml: group.kind === 'board' ? buildBoardPlanHtml(project, t, i18n.language) : buildSheetPlanHtml(project, t, i18n.language) };
        }),
      });
    } catch (failure) { setNotice(t('projectUi.exportFailed', { format: 'Print', message: failure.message })); }
    finally { setPrinting(false); }
  };
  const currentGroup = selectedGroups.find(group => group.id === activeId) || selectedGroups[0];
  const steps = [
    { label: t('workflow.model'), reachable: true, summary: file?.name || t('ui.noFileYet') },
    { label: t('workflow.cutlists'), reachable: groups.length > 0, summary: t('modelFlow.selectedCount', { count: selectedGroups.length }), locked: t('ui.readsFromModel') },
    { label: t('modelFlow.plans'), reachable: calculationStarted, summary: allCalculated ? t('modelFlow.readyReview') : t('modelFlow.waitingPlans'), locked: t('modelFlow.calculateFirst') },
    { label: t('workflow.save'), reachable: allCalculated && !calculating, summary: allSaved ? t('modelUi.savedCount', { saved: savedCount, total: selectedGroups.length }) : t('modelFlow.notSaved'), locked: t('modelFlow.calculateFirst') },
  ];
  const skippedNote = warnings.length > 0 && <div className="model-warnings">
    <Disclosure title={t('modelUi.skippedSummary', { count: warnings.length })} hint={t('modelUi.skippedHint')}
      open={skippedOpen} onToggle={() => setSkippedOpen(value => !value)}>
      <ul>{warnings.map((warning, index) => <li key={index}>{warning.name}: {t(warning.reason === 'zero_thickness' ? 'modelUi.skippedZeroThickness' : warning.reason === 'too_few_points' ? 'modelUi.skippedTooFewPoints' : 'modelUi.skippedGeometry')}</li>)}</ul>
    </Disclosure>
  </div>;

  const stl = file && extensionOf(file.name) === '.stl';
  return <CatalogPage bodyClassName="workbench model-cutlist">
    <PlanSteps steps={steps} current={step} onSelect={navigateStep} disabled={busy} />
    {notice && <p className="synthetic model-notice" role="status">{notice}</p>}
    {step === 0 && <div className="step-view">
      <div className="step-head"><div><h1 className="step-h1">{t('workflow.uploadModel')}</h1><p className="step-lede">{t('workflow.uploadModelIntroCorrect')}</p></div>
        {!file && <button type="button" className="btn-text" onClick={loadSample}>{t('workflow.tryExample')}</button>}
      </div>
      {error && <div className="alert-danger" role="alert"><h2 ref={errorHeading} tabIndex={-1}>{t('modelFlow.importFailed')}</h2><p>{error}</p></div>}
      {skippedNote}
      <div className={stl ? 'model-pair' : undefined}>
      <div className={`model-upload${dragActive ? ' is-dragging' : ''}`}
        onDragOver={event => { event.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={event => { event.preventDefault(); setDragActive(false); acceptFile(event.dataTransfer.files?.[0]); }}>
        {file ? <><p className="model-file-name">{file.name}</p><p className="synthetic">{(file.size / 1024).toLocaleString(i18n.language, { maximumFractionDigits: 1 })} KB</p>
          <button type="button" className="btn-text is-quiet" onClick={removeFile}>{t('workflow.removeFile')}</button></>
          : <><CubeIcon size={28} /><p className="model-file-name">{t('workflow.dropModel')}</p><p className="synthetic">{t('modelUi.acceptedModelFiles')}</p></>}
        <label className="btn-primary file-picker"><input type="file" accept={modelFileAccept()} style={VISUALLY_HIDDEN}
          onChange={event => { acceptFile(event.target.files?.[0]); event.target.value = ''; }} />{t('workflow.browseFiles')}</label>
      </div>
      {file && (stl
        ? <Suspense fallback={<p role="status">{t('modelUi.previewLoading')}</p>}><ModelPreview key={`${file.name}-${file.lastModified}`} file={file} /></Suspense>
        : <p className="synthetic model-notice">{t('modelUi.stepPreviewUnavailable')}</p>)}
      </div>
      <p className="synthetic model-notice">{t('modelFlow.units')}</p>
      <Disclosure title={t('ui.whatPageReturns')} hint={t('ui.modelHint')} open={limitsOpen} onToggle={() => setLimitsOpen(value => !value)}>
        <p>{t('modelFlow.solids')}</p><p>{t('legacy.readStepStl')}</p><p>{t('modelUi.acceptedModelFiles')}</p>
      </Disclosure>
      <div className="step-foot"><p className="synthetic">{t(file ? 'ui.readyToRead' : 'ui.chooseFileContinue')}</p>
        <div className="step-foot-act"><button type="button" className="btn-order" onClick={readModel} disabled={!file || reading}>
          {reading ? <><Loader /> {t('workflow.readingModel')}</> : <>{t('workflow.readModel')} <ArrowRight /></>}
        </button></div>
      </div>
    </div>}
    {step === 1 && <form className="step-view planner-input" noValidate onSubmit={calculatePlans}>
      <div className="step-head"><div><h1 className="step-h1">{t('ui.cutlistsFound')}</h1><p className="step-lede">{t('modelFlow.cutlistsIntro')}</p></div></div>
      <div className="model-pair">
      <div className="model-key">
        <h2 className="section-title">{file.name}</h2>
        {groups.map(group => <button key={group.id} type="button"
          aria-label={t('workbench.highlight', { name: labelOf(group) })}
          aria-pressed={pinnedGroup === group.id}
          onClick={() => setPinnedGroup(pinnedGroup === group.id ? null : group.id)}
          onMouseEnter={() => setHighlightedGroupId(group.id)} onMouseLeave={clearHighlight}>
          <span className="model-group-swatch" aria-hidden="true" style={{ background: colourForModelGroup(group.id) }} />
          <span>{labelOf(group)}{configs[group.id].labelEdited && <small>{groupDims(group)}</small>}</span>
          <span>{t('modelForm.partCount', { count: group.quantity })}</span>
        </button>)}
        <button type="button" className="btn-text" onClick={() => { setPinnedGroup(null); clearHighlight(); }}>{t('workbench.allParts')}</button>
      </div>
      <Suspense fallback={<p role="status">{t('modelUi.partsPreviewLoading')}</p>}>
        <ModelPartsPreview file={stl ? file : null} groups={groups} selectedIds={selectedIds} highlightedGroupId={highlightedGroupId || pinnedGroup} highlightedPartKey={highlightedPartKey} />
      </Suspense>
      </div>
      <FormLegend /><p className="synthetic">{t('measurementUi.modelRounding')}</p>
      {skippedNote}
      <div className="model-catalogue"><CatalogueChoice kind={groups.some(group => group.kind === 'board') ? 'board' : 'sheet'} /></div>
      <div className="model-settings-grid">{groups.map(group => {
        const config = configs[group.id], label = labelOf(group), included = selectedIds.has(group.id);
        const expanded = expandedIds.has(group.id);
        const errors = validateGroupConfig(group, config, t);
        const visibleErrors = attempted ? errors : { source: errors.source };
        const parts = group.kind === 'board' ? boardPartsForGroup(group) : sheetPartsForGroup(group);
        return <section key={group.id} id={groupDomId(group)} tabIndex={-1} className={`sec-card${included ? '' : ' is-excluded'}`}
          aria-labelledby={`${groupDomId(group)}-title`}
          onMouseEnter={() => setHighlightedGroupId(group.id)} onMouseLeave={clearHighlight}
          onFocus={() => setHighlightedGroupId(group.id)}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) clearHighlight(); }}>
          <div className="sec-card-head">
            <input className="model-include" type="checkbox" checked={included} onChange={() => toggleSelected(group.id)} aria-label={`${t('ui.include')} ${label}`} />
            <span className="model-group-swatch" data-testid="model-group-colour" aria-hidden="true" style={{ background: colourForModelGroup(group.id) }} />
            <span className="sec-card-text"><h2 id={`${groupDomId(group)}-title`} className="sec-card-title">{label}</h2>
              <span className="sec-card-summary">{groupDims(group)} · {t('modelForm.partCount', { count: group.quantity })}</span></span>
            <SectionStatus neutral={t(included ? 'modelForm.included' : 'modelForm.notIncluded')} />
          </div>
          <div className="sec-card-body">
            <FormField label={t('workflow.name')} required><input type="text" className="form-input"
              value={config.labelEdited ? config.label : label}
              aria-label={t('modelUi.renameCutlist', { name: groupLabel(group, { ...config, label: '' }, t, i18n.language) })}
              onChange={event => updateConfig(group.id, { label: event.target.value, labelEdited: true })}
              onBlur={event => { if (!event.target.value.trim()) updateConfig(group.id, { label: '', labelEdited: false }); }} /></FormField>
            <div className="model-product"><span className="form-label">{t('productUi.product')} <span className="opt-mark">{t('formUi.optionalMark')}</span></span>
              <ProductPicker kind={group.kind} value={config.product} dims={groupDimensions(group)} memoryKey={groupMemoryKey(group)}
                label={t('productUi.chooseProductFor', { name: label })} showCatalogue={false}
                onChange={product => updateConfig(group.id, { product, ...(group.kind === 'board' ? { boards: config.boards.map(row => ({ ...row, price: '' })) } : { sheetPrice: '' }) })} />
            </div>
            <button type="button" className="btn-text" aria-expanded={expanded} aria-controls={`${groupDomId(group)}-parts`}
              onClick={() => setExpandedIds(previous => { const next = new Set(previous); if (next.has(group.id)) next.delete(group.id); else next.add(group.id); return next; })}>
              {t(group.kind === 'board' ? expanded ? 'modelUi.hideLengths' : 'modelUi.showLengths' : expanded ? 'modelUi.hideSizes' : 'modelUi.showSizes')}
            </button>
            {expanded && <div id={`${groupDomId(group)}-parts`}>
              <ul className="model-size-summary" data-testid={`breakdown-${group.id}`}>{(group.kind === 'board' ? group.lengths : group.sizes).map((entry, index, entries) => {
                const key = partKey(group, entry);
                const highlight = () => { setHighlightedGroupId(group.id); setHighlightedPartKey(key); };
                return <li key={key} tabIndex={0} onMouseEnter={highlight} onMouseLeave={clearHighlight} onFocus={highlight} onBlur={clearHighlight}>
                  <span className="model-part-swatch" data-testid="model-part-swatch" style={{ background: colourForModelPart(group.id, index, entries.length) }} aria-hidden="true" />
                  {group.kind === 'board' ? `${mm(entry.length)} mm × ${entry.qty}` : `${mm(entry.length)} × ${mm(entry.width)} mm × ${entry.qty}`}
                </li>;
              })}</ul>
              <ModelSourceParts parts={parts} kind={group.kind}
                onHighlight={part => { setHighlightedGroupId(group.id); setHighlightedPartKey(partKey(group, { length: part.length ?? part.height, width: part.width })); }}
                onClear={clearHighlight} />
            </div>}
            <ModelGroupSettings embedded group={group} config={config} errors={visibleErrors} label={label} currency={money.currency} money={money}
              focusPrices={priceFocus === group.id} onChange={patch => updateConfig(group.id, patch)}
              onApplyAll={groups.filter(other => other.kind === group.kind).length > 1 ? () => {
                retirePlans(); setConfigs(previous => applySettingsToAll(previous, groups, group.id));
                setNotice(t(group.kind === 'board' ? 'modelUi.appliedBoards' : 'modelUi.appliedSheets'));
              } : null} />
            <button type="button" className="btn-text model-alone" onClick={() => planGroupAlone(group)}>{t('ui.planAlone')}</button>
          </div>
        </section>;
      })}</div>
      <PlanningReadiness id="model-readiness" ready={selectedGroups.length > 0 && !blockedGroup}
        title={t(!selectedGroups.length ? 'modelFlow.chooseCutlist' : blockedGroup ? 'formUi.checkValues' : 'modelFlow.readyCalculate')}
        action={<button type="submit" className="btn-order" disabled={calculating}>{t('modelFlow.calculate')} <ArrowRight /></button>}>
        {blockedGroup && <button type="button" className="btn-text" onClick={() => { setAttempted(true); focusCorrection(blockedGroup); }}>{t('formUi.goTo', { name: labelOf(blockedGroup) })}</button>}
      </PlanningReadiness>
      <div className="step-foot"><button type="button" className="btn-text" onClick={() => navigateStep(0)}><ArrowLeft /> {t('ui.chooseFile')}</button></div>
    </form>}
    {step === 2 && <div className="step-view">
      <div className="step-head"><div><h1 className="step-h1">{t('modelFlow.resultsTitle')}</h1><p className="step-lede">{modelName} · {t('modelFlow.notSaved')}</p></div></div>
      <div className="model-plan-picker" role="group" aria-label={t('modelFlow.selectCutlist')}>{selectedGroups.map(group => <button type="button" key={group.id}
        className="btn-primary" aria-pressed={currentGroup?.id === group.id} onClick={() => setActiveId(group.id)}>
        {labelOf(group)}{calculationErrors[group.id] ? ` · ${t('legacy.failed')}` : runningId === group.id ? ` · ${t('legacy.planning')}` : ''}
      </button>)}</div>
      {calculating && <p className="synthetic" role="status"><Loader /> {t('modelFlow.calculating')}</p>}
      {Object.keys(calculationErrors).length > 0 && <div className="alert-danger" role="alert">
        <h2 ref={calculationErrorHeading} tabIndex={-1}>{t('modelFlow.calculationFailed')}</h2>
        <ul>{selectedGroups.filter(group => calculationErrors[group.id]).map(group => <li key={group.id}>{labelOf(group)}: {calculationErrors[group.id]}</li>)}</ul>
        <button type="button" className="btn-primary" disabled={calculating} onClick={calculatePlans}>{t('modelFlow.retryCalculations')}</button>
      </div>}
      {currentGroup && plans[currentGroup.id] && <ModelPlanResults key={currentGroup.id} plan={plans[currentGroup.id]} name={nameOf(currentGroup)}
        onEditPrices={() => { setPriceFocus(currentGroup.id); setStep(1); }} />}
      <div className="model-result-actions"><button type="button" className="btn-text" disabled={!allCalculated || printing || calculating} onClick={printPlans}>{t(printing ? 'projectUi.preparing' : 'modelFlow.printAll')}</button></div>
      <div className="step-foot"><button type="button" className="btn-text" onClick={() => navigateStep(1)}><ArrowLeft /> {t('modelUi.backToCutlists')}</button>
        <div className="step-foot-act"><button type="button" className="btn-order" disabled={!allCalculated || calculating} onClick={() => navigateStep(3)}>{t('modelFlow.nameAndSave')} <ArrowRight /></button></div>
      </div>
    </div>}
    {step === 3 && <div className="step-view is-form board-save model-batch-save">
      {allSaved ? <>
        <div className="step-head"><div><h1 className="step-h1" tabIndex={-1} ref={saveHeading}>{t('modelUi.cutlistsSaved')}</h1></div></div>
        <p>{savedDestination?.name ? t('boardSaveUi.inProject', { group: savedDestination.name }) : t('ui.unfiled')}</p>
        <ul className="model-batch-list">{selectedGroups.map(group => <li key={group.id}>
          <Link to={planPath(savedPlans[group.id])} className="btn-text">{savedPlans[group.id].name}</Link></li>)}</ul>
        <Link className="btn-order" to={savedDestination?.id ? `/dashboard/project/${savedDestination.id}` : '/dashboard'}>{t(savedDestination?.id ? 'modelUi.openProject' : 'ui.openDashboard')} <ArrowRight /></Link>
        <div className="model-result-actions"><Link className="btn-text" to="/dashboard">{t('common.myProjects')}</Link><button type="button" className="btn-text" onClick={() => { removeFile(); setStep(0); }}>{t('ui.startAnotherPlan')}</button></div>
      </> : <form noValidate onSubmit={submitSave}>
        <div className="step-head"><div><h1 className="step-h1">{t('modelFlow.saveTitle')}</h1></div></div>
        <FormLegend />
        <SectionCard id="model-save" title={t('workflow.planDetails')}
          status={projectsStatus !== 'ready' || !currentLookup
            ? <SectionStatus todo={t('boardSaveUi.waitingForProjects')} />
            : selectedGroups.some(group => !nameOf(group).trim()) ? <SectionStatus todo={t('boardSaveUi.enterName')} />
              : <SectionStatus done={t('boardSaveUi.ready')} />}>
          <fieldset className="save-plan-fields" disabled={busy} aria-busy={saving}>
            {selectedGroups.map(group => <FormField key={group.id} label={`${t('projectUi.planName')} · ${labelOf(group)}`} required error={saveAttempted && !nameOf(group).trim() ? t('auditUi.nameRequired') : ''}>
              <input id={`model-name-${groups.indexOf(group)}`} type="text" className="form-input" value={savedPlans[group.id]?.name || nameOf(group)}
                disabled={!!savedPlans[group.id]} onChange={event => setPlanNames(previous => ({ ...previous, [group.id]: event.target.value }))} />
            </FormField>)}
            <fieldset className="save-plan-fields" disabled={savedCount > 0}>
              <ProjectPicker groups={projectGroups} value={selectedGroupId} onChange={chooseProject} newName={newProjectName}
                onNewNameChange={setNewProjectName} fallbackName={modelName} allowNone
                loading={projectsStatus === 'loading'} error={projectsStatus === 'error'} onRetry={() => setProjectAttempt(value => value + 1)}
                hint={t('boardSaveUi.projectHint')} createOnSaveHint={t('boardSaveUi.createOnSave')} />
            </fieldset>
            {selectedGroupId && selectedGroupId !== NEW_PROJECT && projectsStatus === 'ready' && (!currentLookup
              ? <div className="model-notice" role={lookup.status === 'error' ? 'alert' : 'status'}><p>{t(lookup.status === 'error' ? 'modelFlow.lookupFailed' : 'modelFlow.lookupLoading')}</p>
                {lookup.status === 'error' && <button ref={lookupRetryButton} type="button" className="btn-text" onClick={() => { lookupRetryFocus.current = true; setLookupAttempt(value => value + 1); }}>{t('recoveryUi.retry')}</button>}</div>
              : lookup.plans.length > 0 && <div className="model-replacements"><h3 className="section-title">{t('modelFlow.replacements')}</h3><p className="synthetic">{t('modelFlow.replacementHint')}</p>
                {selectedGroups.map(group => <FormField key={group.id} label={labelOf(group)} optional>
                  <select className="form-select" value={replacementIds[group.id] || ''} disabled={!!savedPlans[group.id]}
                    onChange={event => setReplacementIds(previous => ({ ...previous, [group.id]: event.target.value }))}>
                    <option value="">{t('ui.createNewPlan')}</option>
                    {lookup.plans.filter(plan => plan.kind === group.kind).map(plan => <option key={plan.id} value={plan.id}
                      disabled={Object.entries(replacementIds).some(([id, target]) => id !== group.id && target === plan.id)}>{plan.name}</option>)}
                  </select>
                </FormField>)}
              </div>)}
          </fieldset>
          <ul className="model-batch-list" aria-label={t('modelFlow.saveProgress')}>{selectedGroups.map(group => <li key={group.id}>
            <span>{savedPlans[group.id]?.name || nameOf(group)}</span><span>{t(savedPlans[group.id] ? 'legacy.saved' : saveErrors[group.id] ? 'legacy.failed' : 'modelFlow.notSaved')}</span>
          </li>)}</ul>
        </SectionCard>
        {Object.keys(saveErrors).length > 0 && <div className="alert-danger model-notice" role="alert"><h2 ref={saveErrorHeading} tabIndex={-1}>{t('modelFlow.saveFailed')}</h2>
          <ul>{Object.entries(saveErrors).map(([id, message]) => <li key={id}>{id === 'project' ? '' : `${nameOf(groups.find(group => group.id === id))}: `}{message}</li>)}</ul>
          <p>{t('modelFlow.retryHint')}</p>
        </div>}
        <p className="synthetic model-notice" role="status">{saving ? t('modelFlow.saving') : t('modelUi.savedCount', { saved: savedCount, total: selectedGroups.length })}</p>
        <div className="step-foot"><button type="button" className="btn-text" disabled={busy} onClick={() => navigateStep(2)}><ArrowLeft /> {t('modelFlow.backToPlans')}</button>
          <div className="step-foot-act"><button type="submit" className="btn-order" disabled={busy || projectsStatus !== 'ready' || !currentLookup}>{saving ? <><Loader /> {t('modelFlow.saving')}</> : t(Object.keys(saveErrors).length ? 'modelFlow.retrySaves' : 'modelFlow.savePlans')}</button></div>
        </div>
      </form>}
    </div>}
    <ConfirmDialog open={!!confirmation} title={t('modelFlow.confirmTitle')} confirmLabel={t('modelFlow.confirmUpdate')}
      message={confirmation ? t('modelFlow.confirmMessage', { names: confirmation.entries.filter(entry => entry.target).map(entry => `“${entry.target.name}” → “${entry.name}”`).join('; ') }) : ''}
      onCancel={() => setConfirmation(null)} onConfirm={() => saveBatch(confirmation)} />
  </CatalogPage>;
};

export default ModelCutlistOptimizer;
