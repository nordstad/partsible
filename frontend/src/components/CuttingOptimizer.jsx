/*
  Board cutting, as three steps rather than one spread.

  The old page put required parts, stock lengths, cost analysis, the answer and
  the diagram side by side and let the user work out the order. The work is
  actually a sequence — say what you need, read the plan, keep it — so the page
  is a sequence, and only the step in hand is drawn. Everything most people never
  touch (prices and strategy) is folded away behind one line that says
  what is inside. Stock lengths are NOT among them: what a yard actually sells
  changes between jobs and has to be checked, so they stay in plain sight —
  matching the sheet page, where the sheet's own dimensions are visible for the
  same reason.

  A plan belongs to the inputs that produced it, so editing any of them retires
  the plan rather than leaving a diagram on screen that no longer matches. And
  running a plan no longer saves one: the save is step three, where the user has
  named it and chosen its project.
*/

import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import Modal, { modalTrigger } from './Modal';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { optimizeCutting, saveProject, getProjectGroups, getUserProjects, getUserSettings } from '../utils/api';
import { usePlannerLibrary } from '../hooks/usePlannerLibrary';
import PlanPageShell from './plan/PlanPageShell';
import PlannerLibraryStatus from './PlannerLibraryStatus';
import { materialLabel } from '../utils/materialLabel';
import { boardPartCount, restoreBoardParts } from '../utils/boardParts';
import { boardStockLabel } from '../utils/boardStockLabel';
import { localizeBoardDiagram } from '../utils/boardDiagram';
import ProductPicker, { CatalogueChoice, useCatalogue } from './ProductPicker';
import PlanningReadiness from './PlanningReadiness';
import {
  emptySelection, selectionName, buildSnapshot, selectionFromSnapshot, selectionFromLegacyMaterial,
  findType, freeTextSelection, largerBoard, sizeLabel, typeSelection,
} from '../utils/catalogue';
import {
  SAW_KERF_MAX,
  SAW_KERF_MIN,
  isValidBoardQuantity,
  validateBoards,
  validatePartFields,
} from '../utils/validators';
import { useAuth } from '../contexts/AuthContext';
import BoardLengthRow from './BoardLengthRow';
import BoardPreparation from './BoardPreparation';
import CatalogPage from './CatalogPage';
import { TimberPreview, BoardSectionPreview } from './MaterialPreviews';
import ConfirmDialog from './ConfirmDialog';
import CostAnalysisPanel from './CostAnalysisPanel';
import Disclosure from './Disclosure';
import FormField, { SectionCard, SectionStatus, splitUnit } from './FormField';
import SavePlanCard from './SavePlanCard';
import { useProjectChoice } from '../hooks/useProjectChoice';
import { useProjectDraft } from '../contexts/ProjectDraft';
import { millimetresError, isWholeMillimetres } from '../utils/measurementInput';
import { focusSection } from '../utils/focusSection';
import { focusDestination } from '../utils/focusDestination';
import Loader from './Loader';
import InfoTip from './InfoTip';
import PlanSteps from './PlanSteps';
import { ArrowLeft, ArrowRight, Plus, Tick } from './icons';
import PartInputRow from './PartInputRow';
import ResultDisplay from './ResultDisplay';

const mm = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('sv-SE') : '—');

const STEP_PARTS = 0;
const STEP_PLAN = 1;
const STEP_SAVE = 2;

const DEFAULT_CURRENCY = 'SEK';

const EXAMPLE_PARTS = [
  { length: "600", quantity: "4", name: "Short rails" },
  { length: "800", quantity: "2", name: "Shelf sides" },
  { length: "1200", quantity: "4", name: "Long rails" },
  { length: "1800", quantity: "4", name: "Uprights" },
];

const profileFields = profile => ({
  thickness: String(profile?.thickness ?? ''),
  width: String(profile?.width ?? ''),
});

const sameProfile = (a, b) => a.thickness === Number(b.thickness) && a.width === Number(b.width);

const motionAllowed = () => window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches;

const CuttingOptimizer = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState(STEP_PARTS);

  const { plan: imported } = useProjectDraft();
  const [parts, setParts] = useState(() => imported ? restoreBoardParts(imported.parts) : [{ length: '', quantity: '', name: '' }]);
  const [boards, setBoards] = useState(() => imported ? imported.stockLengths?.map(String) || [''] : ["2500", "3600", "4200", "5100"]);
  const [sawKerf, setSawKerf] = useState(imported ? String(imported.kerf ?? '') : "3");
  const [productSel, setProductSel] = useState(() => imported?.material ? freeTextSelection('board', imported.material) : emptySelection());
  const [boardThickness, setBoardThickness] = useState(String(imported?.thickness ?? ''));
  const [boardWidth, setBoardWidth] = useState(String(imported?.width ?? ''));
  const [stock, setStock] = useState(null);
  const { catalogue } = useCatalogue();
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [vatRate, setVatRate] = useState(25);
  const [pricesIncludeVat, setPricesIncludeVat] = useState(true);

  const [result, setResult] = useState(null);
  const displayedResult = useMemo(() => result ? {
    ...result, visualization: localizeBoardDiagram(result.visualization, t),
  } : null, [result, t]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [planAttempted, setPlanAttempted] = useState(false);
  const [priceAttempted, setPriceAttempted] = useState(false);

  const [pricingOpen, setPricingOpen] = useState(false);
  const [costOpen, setCostOpen] = useState(false);

  /* the save step */
  const [projectGroups, setProjectGroups] = useState([]);
  const [projectsStatus, setProjectsStatus] = useState('loading');
  const [projectLoadAttempt, setProjectLoadAttempt] = useState(0);
  const [projectName, setProjectName] = useState(imported?.name || '');
  const { groupId, setGroupId, newName, setNewName, resolve: resolveProject } = useProjectChoice({
    groups: projectGroups,
    onCreated: (group) => setProjectGroups(prev => [group, ...prev]),
    fallbackName: projectName,
  });
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const saveRequest = useRef(null);
  const saveHeading = useRef(null);
  const saveErrorHeading = useRef(null);
  const [editingProject, setEditingProject] = useState(null);
  const [saveMode, setSaveMode] = useState('new');
  const [updateConfirmOpen, setUpdateConfirmOpen] = useState(false);

  /* loading one back */
  const library = usePlannerLibrary(user?.id, getUserProjects);
  const { plans: userProjects } = library;
  const editId = new URLSearchParams(location.search).get('edit');
  const requestedProject = userProjects.find(project => String(project.id) === editId);
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const inputRevision = useRef(0);
  const modelStockImported = useRef(Boolean(imported));
  const draftStarted = useRef(false);
  const calculatedInputs = useRef(null);

  /* prices: an input, so applying them re-runs the plan */
  // The priced figures the plan had before the run in hand, so the cost panel can
  // say what the new prices moved instead of silently swapping the numbers.
  const [pricedBefore, setPricedBefore] = useState(null);
  // Which prices produced the plan on screen. Edited past them and the breakdown
  // belongs to a set of prices that is no longer in the fields.
  const [appliedPriceKey, setAppliedPriceKey] = useState(null);
  const [boardCosts, setBoardCosts] = useState({});
  const [samePriceForAll, setSamePriceForAll] = useState(false);
  const [uniformPrice, setUniformPrice] = useState("");
  const [optimizeFor, setOptimizeFor] = useState("waste");
  // Which price fields to flag red: only once the user has touched them, or
  // tried to price a plan — flagging every field the instant the panel opens
  // reads as the page scolding the user for its own toggle.
  const stockSectionRef = useRef(null);
  const partsHeadingRef = useRef(null);
  const rowChange = useRef(null);

  // Only direct add/remove actions move focus. Loading, pasting and typing keep it.
  useLayoutEffect(() => {
    if (!rowChange.current) return;
    const { section, index, added } = rowChange.current;
    rowChange.current = null;
    const field = section === 'board-parts'
      ? document.getElementById(`length-${Math.min(index, parts.length - 1)}`)
      : stockSectionRef.current?.querySelectorAll('tbody input')[Math.min(index, boards.length - 1)];
    field?.focus();
    if (field && motionAllowed()) {
      field.closest('tr').animate?.([
        { opacity: .5, transform: `translateY(${added ? -4 : 5}px)` },
        { opacity: 1, transform: 'none' },
      ], { duration: added ? 180 : 130, easing: 'ease-out' });
    }
  }, [parts, boards]);

  // This page requires sign-in, so project groups and saved plans are always available.
  // Loaded defaults are also applied once so the user settings act as the real starting state.
  useEffect(() => {
    if (!user) return;
    let current = true;
    getUserSettings().then((settings) => {
      if (!current || draftStarted.current) return;
      if (!modelStockImported.current && Array.isArray(settings?.default_board_lengths) && settings.default_board_lengths.length > 0) {
        setBoards(settings.default_board_lengths.map(String));
      }
      if (!modelStockImported.current && Number.isFinite(settings?.default_saw_blade_width) && settings.default_saw_blade_width > 0) {
        setSawKerf(String(settings.default_saw_blade_width));
      }
      if (settings?.default_currency) {
        setCurrency(settings.default_currency);
      } else {
        setCurrency(DEFAULT_CURRENCY);
      }
      if (Number.isFinite(settings?.default_vat_rate)) setVatRate(settings.default_vat_rate);
      if (typeof settings?.default_prices_include_vat === 'boolean') setPricesIncludeVat(settings.default_prices_include_vat);
    }).catch(() => {});
    return () => { current = false; };
  }, [user?.id]);

  useEffect(() => {
    let current = true;
    setProjectsStatus('loading');
    getProjectGroups().then(groups => {
      if (!current) return;
      setProjectGroups(groups);
      setProjectsStatus('ready');
    }).catch(() => {
      if (current) setProjectsStatus('error');
    });
    return () => { current = false; };
  }, [user?.id, projectLoadAttempt]);

  useLayoutEffect(() => () => { saveRequest.current = null; }, [user?.id]);

  useLayoutEffect(() => {
    if (saved) focusDestination(saveHeading.current);
    else if (saveError) focusDestination(saveErrorHeading.current);
  }, [saved, saveError]);

  // A cutlist handed over from an uploaded model lands here as the starting parts
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    if (urlParams.get('import') !== '3d') return;
    try {
      const importData = localStorage.getItem('partsible-3d-import');
      if (!importData) throw new Error('Missing cutlist');
      const data = JSON.parse(importData);
      if (data.parts && data.source === 'model-cutlist') {
        setStock(null);
        setParts(restoreBoardParts(data.parts));
        setProjectName(data.projectName || '');
        if (data.product?.type) setProductSel(data.product);
        if (data.boardThickness != null) setBoardThickness(String(data.boardThickness));
        if (data.boardWidth != null) setBoardWidth(String(data.boardWidth));
        if (data.boards?.length) {
          modelStockImported.current = true;
          setBoards(data.boards.map(row => String(row.length)));
          setBoardCosts(Object.fromEntries(data.boards.map(row => [row.length, { price_per_meter: Number(row.price) || 0 }])));
        }
        if (data.sawKerf != null) setSawKerf(String(data.sawKerf));
        localStorage.removeItem('partsible-3d-import');
        navigate(location.pathname, { replace: true });
      }
    } catch {
      setApiError(t('measurementUi.handoffReadFailed'));
    }
  }, [location.pathname, location.search, navigate]);

  /* ── a plan belongs to its inputs ──────────────────────────────────────
     Anything that changes what gets cut retires the plan and the save that
     went with it, so the diagram on the plan step is never a plan for
     different parts. Prices are excluded: they have their own apply button. */
  const retirePlan = () => {
    draftStarted.current = true;
    calculatedInputs.current = null;
    saveRequest.current = null;
    setSaving(false);
    setSaveError(null);
    inputRevision.current += 1;
    setLoading(false);
    setResult(null);
    setSaved(null);
    setApiError("");
    setPricedBefore(null);
    setAppliedPriceKey(null);
  };

  const handlePartChange = (index, field, value) => {
    retirePlan();
    setParts(parts.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
  };

  const handleBoardChange = (index, value) => {
    retirePlan();
    const previousBoard = boards[index];
    setBoards(boards.map((b, i) => (i === index ? value : b)));
    const previousLength = parseFloat(previousBoard);
    const nextLength = parseFloat(value);
    setBoardCosts((previous) => {
      const next = { ...previous };
      if (Number.isFinite(previousLength)) delete next[previousLength];
      if (Number.isFinite(nextLength) && previous[previousLength] && !next[nextLength]) {
        next[nextLength] = previous[previousLength];
      }
      return next;
    });
  };

  const handleKerfChange = (value) => {
    retirePlan();
    setSawKerf(value);
  };

  // Pasting multiple lines (e.g. from a spreadsheet) expands into one row per
  // line instead of dumping raw text into a single length field. A one-line
  // paste falls through to the input's own default behaviour.
  const handlePartsPaste = (index, e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    e.preventDefault();
    const rows = text.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const [length, quantity] = line.split(/[,\t]|\s+/).filter(Boolean);
      return { length: length || '', quantity: quantity || '1', name: '' };
    });
    if (!rows.length) return;
    retirePlan();
    const newParts = [...parts];
    newParts.splice(index, 1, ...rows);
    setParts(newParts);
  };

  const handleBoardsPaste = (index, e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    e.preventDefault();
    const rows = text.split('\n').map(line => line.trim()).filter(Boolean)
      .map(line => line.split(/[,\t]|\s+/)[0]);
    if (!rows.length) return;
    retirePlan();
    const newBoards = [...boards];
    newBoards.splice(index, 1, ...rows);
    setBoards(newBoards);
    setBoardCosts((previous) => Object.fromEntries(
      Object.entries(previous).filter(([length]) => newBoards.some((board) => parseFloat(board) === parseFloat(length)))
    ));
  };

  const addPart = () => {
    retirePlan();
    rowChange.current = { section: 'board-parts', index: parts.length, added: true };
    setParts([...parts, { length: "", quantity: "", name: "" }]);
  };
  const loadExample = () => { retirePlan(); setParts(EXAMPLE_PARTS.map((part) => ({ ...part }))); };
  const removePart = (index) => {
    if (parts.length <= 1) return;
    retirePlan();
    rowChange.current = { section: 'board-parts', index };
    setParts(parts.filter((_, i) => i !== index));
  };
  const addBoard = () => {
    retirePlan();
    rowChange.current = { section: 'board-stock', index: boards.length, added: true };
    setBoards([...boards, ""]);
  };
  const removeBoard = (index) => {
    if (boards.length <= 1) return;
    retirePlan();
    rowChange.current = { section: 'board-stock', index };
    const removedLength = parseFloat(boards[index]);
    const remainingBoards = boards.filter((_, i) => i !== index);
    setBoards(remainingBoards);
    if (!remainingBoards.some((board) => parseFloat(board) === removedLength)) {
      setBoardCosts((previous) => {
        const next = { ...previous };
        delete next[removedLength];
        return next;
      });
    }
  };

  const loadProject = (project) => {
    setPlanAttempted(false);
    setPriceAttempted(false);
    retirePlan();
    setParts(restoreBoardParts(project.parts_data));
    setBoards(project.board_lengths.map(String));
    setSawKerf(project.saw_blade_width.toString());
    setProductSel(project.product
      ? selectionFromSnapshot(project.product)
      : selectionFromLegacyMaterial('board', materialLabel(project.material_type || '', t)));
    const finished = project.optimization_result?.finished_profile;
    const purchased = profileFields({ thickness: project.board_thickness, width: project.board_width });
    const profile = finished ? profileFields(finished) : purchased;
    setStock(finished ? purchased : null);
    setBoardThickness(profile.thickness);
    setBoardWidth(profile.width);
    setGroupId(project.project_group_id || '');
    setProjectName(project.name);
    setEditingProject(project);
    setSaveMode('update');

    // A plan's prices come back with it — a supplier's quote belongs to the job,
    // not to the app, so a loaded plan is ready to re-run at the prices it was
    // costed at rather than asking for every figure again.
    const priced = project.board_costs;
    if (priced) setCurrency(priced.currency || DEFAULT_CURRENCY);
    setBoardCosts(priced?.board_costs || {});
    setSamePriceForAll(!!priced?.same_price_for_all);
    setUniformPrice(priced?.uniform_price != null ? String(priced.uniform_price) : '');
    setOptimizeFor(priced?.optimize_for || 'waste');
    setVatRate(priced?.vat_rate ?? 25);
    setPricesIncludeVat(priced?.prices_include_vat ?? true);
    setCostOpen(!!priced);

    setLoadModalOpen(false);
    setStep(STEP_PARTS);
  };

  useEffect(() => {
    if (!requestedProject) return;
    loadProject(requestedProject);
    navigate(location.pathname, { replace: true });
  }, [location.pathname, navigate, requestedProject]);

  /* ── derived facts ─────────────────────────────────────────────────────── */
  const currentPartErrors = parts.map((part) => validatePartFields(part, t));
  const visiblePartError = (part, index) => {
    const errors = currentPartErrors[index];
    if (!errors) return null;
    const visible = Object.fromEntries(Object.entries(errors).filter(([field]) => planAttempted || part[field] !== ''));
    return Object.keys(visible).length > 0 ? visible : null;
  };
  const partCount = parts.reduce((n, p) => n + (isValidBoardQuantity(p.quantity) ? Number(p.quantity) : 0), 0);
  const demand = parts.reduce(
    (sum, p) => sum + (parseFloat(p.length) || 0) * (isValidBoardQuantity(p.quantity) ? Number(p.quantity) : 0), 0);
  const finished = { thickness: Number(boardThickness), width: Number(boardWidth) };
  const purchased = stock || { thickness: boardThickness, width: boardWidth };
  const sectionDims = { thickness: parseFloat(purchased.thickness), width: parseFloat(purchased.width) };
  const material = selectionName(productSel, i18n.language, sectionDims);
  const purchaseLabel = boardStockLabel(material, purchased.thickness, purchased.width);
  const replaceStock = next => {
    if (!sameProfile(sectionDims, next || finished)) {
      setBoardCosts({});
      setUniformPrice('');
    }
    setStock(next);
  };
  const useSize = entry => {
    retirePlan();
    const profile = profileFields(entry);
    if (motionAllowed()) {
      for (const axis of ['thickness', 'width']) {
        const field = document.getElementById(`${stock ? 'stock' : 'board'}-${axis}`);
        field.animate?.([{ backgroundColor: 'var(--accent-bg)' }, { backgroundColor: 'var(--field)' }], 360);
      }
    }
    if (stock) replaceStock(profile);
    else {
      setBoardThickness(profile.thickness);
      setBoardWidth(profile.width);
    }
  };
  const changeStock = next => {
    replaceStock(next);
    // Keep the material details, but don't label a manually resized board with a catalogue size.
    if (productSel.product && !sameProfile(productSel.product, next || finished)) {
      setProductSel({ ...productSel, product: null, suggested: false });
    }
  };
  const currentBoardErrors = validateBoards(boards, t);
  const currentKerfError = millimetresError(sawKerf, SAW_KERF_MIN, SAW_KERF_MAX, t);
  const inputErrors = {
    boards: currentBoardErrors.map((error, index) => planAttempted || boards[index] !== '' ? error : null),
    sawKerf: planAttempted || sawKerf !== '' ? currentKerfError : null,
  };
  const validBoards = boards.filter((_, index) => !currentBoardErrors[index]);
  const longestBoard = Math.max(0, ...validBoards);
  const uniqueValidBoards = [...new Set(validBoards.map((board) => parseFloat(board)))];
  const missingPrices = uniqueValidBoards.filter((board) => !Number.isFinite(boardCosts[board]?.price_per_meter) || boardCosts[board].price_per_meter <= 0);
  const pricedBoardCount = uniqueValidBoards.length - missingPrices.length;
  const pricingComplete = uniqueValidBoards.length > 0 && pricedBoardCount === uniqueValidBoards.length;
  const pricingPartial = pricedBoardCount > 0 && !pricingComplete;

  /* ── section status and actionable planning requirements ──────────────── */
  const unitless = (key) => splitUnit(t(key)).text;
  const profileLabels = stock
    ? ['boardPrep.finishedThickness', 'boardPrep.finishedWidth', 'boardPrep.stockThickness', 'boardPrep.stockWidth']
    : ['workflow.thicknessMm', 'workflow.widthMm'];
  const profileValues = [boardThickness, boardWidth];
  if (stock) profileValues.push(stock.thickness, stock.width);
  const materialMissing = profileLabels.filter((_, index) => profileValues[index] === '').map(unitless);
  if (!sawKerf) materialMissing.push(unitless('workflow.sawBlade'));
  const currentProfileErrors = profileValues.map((value) => !isWholeMillimetres(value) || Number(value) < 1
    ? t('measurementUi.whole', { min: 1 }) : '');
  if (stock) {
    for (const [index, field] of ['thickness', 'width'].entries()) {
      if (!currentProfileErrors[index] && !currentProfileErrors[index + 2] && sectionDims[field] < finished[field]) {
        currentProfileErrors[index + 2] = t('boardPrep.tooSmall', { min: finished[field] });
      }
    }
    if (!currentProfileErrors.some(Boolean) && sameProfile(sectionDims, finished)) {
      currentProfileErrors[2] = t('boardPrep.sameSize');
    }
  }
  const profileInput = (index, id, update) => (
    <FormField label={t(profileLabels[index])} required error={planAttempted || profileValues[index] !== '' ? currentProfileErrors[index] : ''}>
      <input id={id} type="number" min="1" value={profileValues[index]} className="form-input dimension-input"
        onChange={event => { retirePlan(); update(event.target.value); }} />
    </FormField>
  );
  const suggestion = stock && !currentProfileErrors[0] && !currentProfileErrors[1]
    ? largerBoard(catalogue, finished, productSel) : null;
  const previewStock = stock && !currentProfileErrors.some(Boolean);
  const suggestedStock = suggestion && (!previewStock || suggestion.width * suggestion.thickness < sectionDims.width * sectionDims.thickness)
    && typeSelection(findType(catalogue, suggestion.type), suggestion);
  const partRowsWrong = parts.some((part, index) => visiblePartError(part, index));
  const stockWrong = inputErrors.boards.some(Boolean);
  const materialIncomplete = !!currentKerfError || currentProfileErrors.some(Boolean);
  const partsIncomplete = parts.length === 0 || currentPartErrors.some(Boolean);
  const stockIncomplete = boards.length === 0 || currentBoardErrors.some(Boolean);
  const costIncomplete = optimizeFor === 'cost' && !pricingComplete;
  const focusPrices = () => {
    setPricingOpen(true);
    window.setTimeout(() => {
      const input = document.getElementById(samePriceForAll ? 'uniform-stock-price' : `board-price-${missingPrices[0] ?? uniqueValidBoards[0]}`);
      input?.scrollIntoView?.({
        block: 'center',
        behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
      input?.focus({ preventScroll: true });
    }, 0);
  };
  const requirements = [
    materialIncomplete && { name: t('boardUi.checkMaterial'), go: () => focusSection('board-material') },
    partsIncomplete && { name: t('boardUi.checkParts'), go: () => { if (!parts.length) addPart(); focusSection('board-parts'); } },
    stockIncomplete && { name: t('boardUi.checkStock'), go: () => focusSection('board-stock') },
    costIncomplete && uniqueValidBoards.length > 0 && { name: t('boardUi.addPrices', { count: missingPrices.length }), go: focusPrices },
  ].filter(Boolean);
  const hasErrors = materialIncomplete || partsIncomplete || stockIncomplete || costIncomplete;
  const pricingSummary = [
    pricingComplete ? t('ui.pricesComplete', { total: uniqueValidBoards.length })
      : pricingPartial ? t('ui.pricesProgress', { priced: pricedBoardCount, total: uniqueValidBoards.length })
        : t('boardUi.noPrices'),
    optimizeFor === 'cost' ? t('ui.leastMoney') : t('ui.leastWaste'),
  ].join(' · ');

  const handleBoardPriceChange = (board, value) => {
    retirePlan();
    setSamePriceForAll(false);
    const boardLength = parseFloat(board);
    const pricePerMeter = parseFloat(value) || 0;
    setBoardCosts((previous) => ({
      ...previous,
      [boardLength]: {
        price_per_meter: pricePerMeter,
        price_per_board: pricePerMeter * (boardLength / 1000),
      },
    }));
  };

  // A common price also covers stock added, pasted or selected afterwards.
  useEffect(() => {
    if (!samePriceForAll) return;
    const pricePerMeter = parseFloat(uniformPrice) || 0;
    setBoardCosts(Object.fromEntries(boards.map(Number).filter((length) => Number.isFinite(length) && length > 0).map((length) => [
      length, {
        price_per_meter: pricePerMeter,
        price_per_board: pricePerMeter * (length / 1000),
      },
    ])));
  }, [boards, samePriceForAll, uniformPrice]);

  const handleUniformPriceChange = (value) => {
    retirePlan();
    setUniformPrice(value);
  };

  /* Only the solver's own figures go in the answer. Deriving a second yield here
     once put 98.9% beside the diagram's 91.7% — the same quantity, two numbers,
     on one page. Anything the response does not state is omitted. */
  const plan = (() => {
    if (!result) return null;
    const used = result.board_lengths_used;
    const byType = used
      ? used.reduce((acc, len) => ({ ...acc, [len]: (acc[len] || 0) + 1 }), {})
      : result.cost_analysis?.boards_needed_by_type
        ?? { [result.optimal_board_length]: result.cut_list.length };
    const bought = result.material_bought
      ?? (used ? used.reduce((a, l) => a + l, 0) : null);
    return {
      boardsUsed: result.cut_list.length,
      bought,
      offcut: Number.isFinite(result.total_waste) ? result.total_waste : null,
      kerfLoss: Number.isFinite(result.kerf_loss) ? result.kerf_loss : null,
      efficiency: result.cost_analysis?.material_efficiency
        ?? (bought ? +((demand / bought) * 100).toFixed(1) : null),
      byType,
    };
  })();

  const appliedCost = result?.cost_analysis && plan ? {
    currency: result.cost_analysis.currency,
    totalCost: result.cost_analysis.total_cost,
    wasteCost: result.cost_analysis.waste_cost,
    costPerUseful: result.cost_analysis.cost_per_useful_material,
    materialEfficiency: result.cost_analysis.material_efficiency,
    costPerBoardType: result.cost_analysis.cost_per_board_type,
    byType: plan.byType,
  } : null;

  /* Exactly what gets sent as prices, so "changed" means the payload changed and
     not merely that a control was touched and put back. */
  const priceKey = () => JSON.stringify([
    optimizeFor,
    ...Object.keys(boardCosts)
      .sort((a, b) => a - b)
      .map(key => `${key}:${boardCosts[key]?.price_per_meter ?? 0}`),
  ]);
  const pricesDirty = !!appliedCost && appliedPriceKey !== null && appliedPriceKey !== priceKey();

  /* ── running a plan ────────────────────────────────────────────────────── */
  const runPlan = async (withPrices) => {
    setApiError("");
    if (hasErrors) return;

    const requestRevision = ++inputRevision.current;
    draftStarted.current = true;

    /* The plan stays on screen while the new one computes. Clearing it here
       unmounted the whole plan step mid-request — including the button that
       started it — which collapsed the page, dropped the scroll position to the
       top, and made a finished re-price look like nothing had happened. Any
       input that would invalidate the plan already retires it explicitly. */
    setLoading(true);
    setSaved(null);
    setSaveError(null);
    setSaveAttempted(false);
    // Captured before the await so the comparison is against the plan the user
    // was actually looking at when they pressed the button.
    const before = withPrices && appliedCost ? {
      totalCost: appliedCost.totalCost,
      boardsUsed: plan.boardsUsed,
      offcut: plan.offcut,
    } : null;
    const key = priceKey();
    try {
      const costData = withPrices
        ? { enabled: true, currency, boardCosts, optimizeFor }
        : null;
      const solved = await optimizeCutting(parts, boards, sawKerf, costData);
      if (requestRevision !== inputRevision.current) return;
      const response = stock ? { ...solved, finished_profile: finished } : solved;
      calculatedInputs.current = {
        parts, boards, sawKerf, boardThickness: purchased.thickness, boardWidth: purchased.width, materialType: material, result: response,
        product: buildSnapshot(productSel, i18n.language, sectionDims),
        boardCosts: withPrices ? { same_price_for_all: samePriceForAll,
          uniform_price: samePriceForAll ? parseFloat(uniformPrice) || null : null,
          currency, vat_rate: vatRate, prices_include_vat: pricesIncludeVat,
          optimize_for: optimizeFor, board_costs: boardCosts } : null,
      };
      setResult(response);
      setPricedBefore(before);
      setAppliedPriceKey(withPrices ? key : null);
      setStep(STEP_PLAN);
    } catch (error) {
      if (requestRevision !== inputRevision.current) return;
      setApiError(error.message || t('auditUi.unknownError'));
    } finally {
      if (requestRevision === inputRevision.current) setLoading(false);
    }
  };

  const handlePlanSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    setPlanAttempted(true);
    if (optimizeFor === 'cost') setPriceAttempted(true);
    if (hasErrors) {
      requirements[0]?.go();
      return;
    }
    runPlan(pricingComplete);
  };

  const addStockPrices = () => {
    setStep(STEP_PARTS);
    focusPrices();
  };

  /* ── keeping a plan ────────────────────────────────────────────────────── */
  const nameError = saveAttempted && !projectName.trim()
    ? t('auditUi.nameRequired')
    : '';

  const savePlan = async () => {
    const calculation = calculatedInputs.current;
    if (saveRequest.current || saved || projectsStatus !== 'ready' || !calculation) return;
    const request = {};
    saveRequest.current = request;
    const isCurrent = () => saveRequest.current === request;
    let stage = 'project';
    setSaveError(null);
    setSaving(true);
    try {
      const projectGroupId = await resolveProject({ isCurrent });
      if (!isCurrent()) return;
      stage = 'plan';
      const project = await saveProject({
        id: saveMode === 'update' ? editingProject?.id : undefined,
        name: projectName.trim(),
        projectGroupId,
        ...calculation,
      });
      if (!isCurrent()) return;
      setSaved(project);
      library.retry();
    } catch (error) {
      if (isCurrent()) setSaveError({ stage, message: error.message || t('auditUi.saveFailed') });
    } finally {
      if (isCurrent()) {
        saveRequest.current = null;
        setSaving(false);
      }
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saveRequest.current || saved || projectsStatus !== 'ready') return;
    setSaveAttempted(true);
    setApiError("");
    if (!projectName.trim()) {
      focusSection('board-save');
      return;
    }
    if (saveMode === 'update') {
      setUpdateConfirmOpen(true);
      return;
    }
    await savePlan();
  };

  const savedGroupName = saved
    ? projectGroups.find(g => g.id === saved.project_group_id)?.name
    : null;
  /* ── the rail ──────────────────────────────────────────────────────────── */
  const steps = [
    {
      label: t('workflow.parts'),
      reachable: true,
      // Name the actual state: no parts, something wrong, or the parts so far
      // (a missing board size is shown on its own card, not as a broken row).
      summary: parts.length === 0
        ? t('workflow.partsNeeded')
        : partRowsWrong || stockWrong || inputErrors.sawKerf
          ? t('workflow.someLinesNeedFixing')
          : t('workflow.partsSummary', { count: partCount, demand: mm(demand), kerf: sawKerf || 0 }),
    },
    {
      label: t('workflow.thePlan'),
      reachable: !!plan,
      summary: plan ? t('workflow.boardsSummary', { count: plan.boardsUsed, offcut: mm(plan.offcut) }) : '',
      locked: t('workflow.runsFromParts'),
    },
    {
      label: t('workflow.save'),
      reachable: !!plan,
      summary: saved ? t('workflow.savedAs', { name: saved.name }) : t('workflow.planDetails'),
      locked: t('workflow.waitsForPlan'),
    },
  ];

  if (editId) return <PlanPageShell t={t} loading error={library.error} retry={library.retry}
    missing={!library.loading && !library.error && !requestedProject} />;
  return (
    <CatalogPage bodyClassName="workbench">
      <PlanSteps steps={steps} current={step} onSelect={setStep} disabled={saving} />

      {apiError && (
        <div className="alert-danger" style={{ marginBottom: '20px' }} role="alert" data-testid="api-error">
          {apiError}
        </div>
      )}

      {/* ── 01 · what needs cutting ───────────────────────────────────────── */}
      {step === STEP_PARTS && (
        <form className="step-view is-form board-workbench planner-input" onChangeCapture={() => { draftStarted.current = true; }} onSubmit={handlePlanSubmit} noValidate>
          <div className="step-head">
            <div>
              <h1 className="step-h1">{t('common.boardCutting')}</h1>
              <p className="step-lede">{t('boardUi.workbenchIntro')}</p>
              <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p>
            </div>
            <div className="workbench-actions">
              {parts.every(part => !part.length && !part.quantity && !part.name) &&
                <button type="button" className="btn-text" onClick={loadExample}>{t('workflow.tryExample')}</button>}
              <button type="button" className="btn-text" onClick={modalTrigger(() => setLoadModalOpen(true))}>
                {t('workflow.loadSavedPlan')}
              </button>
            </div>
          </div>

          <SectionCard
            id="board-material"
            title={t('workflow.materialProfile')}
            status={materialIncomplete
              ? <SectionStatus todo={materialMissing.length ? t('boardUi.materialNeeded', { fields: materialMissing.map(field => field.toLocaleLowerCase(i18n.language)).join(', ') }) : t('boardUi.checkMaterial')} />
              : <SectionStatus done={t('boardUi.profileDone')} />}
          >
            <div className="material-pair" data-species={productSel.details?.species}>
            <div className="board-material-fields">
              <div className="board-product-field">
                <span className="form-label">{t('productUi.product')}{' '}<span className="opt-mark">{t('formUi.optionalMark')}</span></span>
                <ProductPicker
                  kind="board"
                  value={productSel}
                  onChange={(next) => { retirePlan(); setProductSel(next); }}
                  dims={sectionDims}
                  label={t('productUi.product')}
                  showCatalogue={false}
                  hideEmptySummary
                  onUseDimensions={useSize}
                  onUseLengths={(lengths) => { retirePlan(); setBoards(lengths.map(String)); }}
                />
              </div>
              <CatalogueChoice board />
              <div className="board-dimensions">
                {profileInput(0, 'board-thickness', setBoardThickness)}
                {profileInput(1, 'board-width', setBoardWidth)}
                <FormField label={t('workflow.sawBlade')} unit="mm" required tip={t('workflow.kerfHint')} error={inputErrors.sawKerf}>
                  <input
                    id="saw-kerf"
                    type="number"
                    min={SAW_KERF_MIN}
                    max={SAW_KERF_MAX}
                    step="1"
                    value={sawKerf}
                    onChange={(e) => handleKerfChange(e.target.value)}
                    className="form-input kerf-input dimension-input"
                  />
                </FormField>
              </div>
              <div className="board-preparation">
                <div className="relative flex items-center min-h-8">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={!!stock} onChange={() => {
                      retirePlan();
                      changeStock(stock ? null : profileFields(productSel.product));
                    }} />
                    {t('boardPrep.start')}
                  </label>
                  <InfoTip label={t('boardPrep.start')}>{t('boardPrep.hint')}</InfoTip>
                </div>
                {stock && <div className="stock-fields">
                  <div className="board-dimensions">
                    {profileInput(2, 'stock-thickness', thickness => changeStock({ ...stock, thickness }))}
                    {profileInput(3, 'stock-width', width => changeStock({ ...stock, width }))}
                    {suggestedStock && <button className="btn-text board-stock-suggestion" type="button"
                      onClick={() => {
                        setProductSel({ ...suggestedStock, details: productSel.details });
                        useSize(suggestion);
                        document.getElementById('stock-thickness').focus();
                      }}>
                      {t('productUi.useSize', { size: selectionName(suggestedStock, i18n.language) })}
                    </button>}
                  </div>
                  <p className="synthetic">{t('boardPrep.yield')}</p>
                </div>}
              </div>
            </div>
            <div className="board-art">
              <TimberPreview width={boardWidth} thickness={boardThickness} kerf={sawKerf} />
              {previewStock && <BoardSectionPreview stock={sectionDims} finished={finished} />}
            </div>
            </div>
          </SectionCard>

          <div className="board-workspace">
          <SectionCard
            id="board-parts"
            title={t('workflow.requiredParts')}
            titleRef={partsHeadingRef}
            status={partsIncomplete
              ? <SectionStatus todo={t('boardUi.checkParts')} />
              : <SectionStatus done={t('boardUi.partsDone', { count: partCount, demand: mm(demand) })} />}
          >
            <table className="cat-table parts-table">
              <colgroup>
                <col className="part-item-col" />
                <col className="part-size-col" />
                <col className="part-quantity-col" />
                <col />
                <col className="part-remove-col" />
              </colgroup>
              <thead>
                <tr>
                  <th>{t('workflow.item')}</th>
                  <th>{t('workflow.lengthMm')}<span className="req-mark" aria-hidden="true" /></th>
                  <th>{t('workflow.qty')}<span className="req-mark" aria-hidden="true" /></th>
                  <th>{t('workflow.name')}{' '}<span className="opt-mark">{t('formUi.optionalMark')}</span></th>
                  <th aria-label={t('common.remove')} />
                </tr>
              </thead>
              <tbody>
                {parts.map((part, index) => (
                  <PartInputRow
                    key={index}
                    part={part}
                    index={index}
                    handlePartChange={handlePartChange}
                    handlePartsPaste={handlePartsPaste}
                    removePart={removePart}
                    error={visiblePartError(part, index)}
                    canRemove={parts.length > 1}
                  />
                ))}
                {parts.length > 0 ? (
                  <tr className="is-sum">
                    <td>Σ</td><td>{mm(demand)}</td><td>{partCount}</td><td /><td />
                  </tr>
                ) : (
                  <tr>
                    <td colSpan="5" className="synthetic">{t('workflow.emptyParts')}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="flex items-center gap-3" style={{ marginTop: '14px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-primary" onClick={addPart}>
                <Plus /> {t('workflow.addPart')}
              </button>
              <InfoTip label={t('workflow.parts')}>{t('workflow.pasteParts')}</InfoTip>
            </div>
          </SectionCard>

          {/* Stock stays in plain sight. It was folded away on the first pass on
              the theory that most people never touch it, which is wrong: what a
              yard actually stocks changes between jobs, and a plan against the
              wrong lengths is wrong at the till. Mirrors the sheet page, where
              the sheet's own dimensions are visible for the same reason. */}
          <SectionCard
            id="board-stock"
            sectionRef={stockSectionRef}
            title={t('boardUi.availableLengths')}
            summary={t('workflow.supplierStock')}
            status={stockIncomplete
              ? <SectionStatus todo={t('boardUi.checkStock')} />
              : <SectionStatus neutral={t('workflow.lengthCount', { count: validBoards.length })} />}
          >
            <div className="stock-table-wrap">
              <table className="cat-table">
                <thead>
                  <tr>
                    <th>{t('workflow.lengthMm')}<span className="req-mark" aria-hidden="true" /></th>
                    <th>{t('workflow.metres')}</th>
                    <th aria-label={t('common.remove')} />
                  </tr>
                </thead>
                <tbody>
                  {boards.map((board, index) => (
                    <BoardLengthRow
                      longest={longestBoard}
                      key={index}
                      board={board}
                      index={index}
                      handleBoardChange={handleBoardChange}
                      handleBoardsPaste={handleBoardsPaste}
                      removeBoard={removeBoard}
                      error={inputErrors.boards[index]}
                      canRemove={boards.length > 1}
                      inPlan={null}
                      showPrice={false}
                    />
                  ))}
                  <tr className="is-sum">
                    <td>{t('workflow.offered')}</td>
                    <td>{t('workflow.lengthCount', { count: validBoards.length })}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            <button type="button" className="btn-primary" style={{ marginTop: '14px' }} onClick={addBoard}>
              <Plus /> {t('workflow.addStockLength')}
            </button>
          </SectionCard>
          </div>

          <div id="board-pricing"><Disclosure
            title={t('ui.pricesAndCost')}
            hint={pricingSummary}
            open={pricingOpen}
            onToggle={() => setPricingOpen((open) => !open)}
          >
            {previewStock && <p>{t('boardPrep.priceStock', { size: sizeLabel(sectionDims) })}</p>}
            <p className="synthetic">{t(optimizeFor === 'cost' ? 'boardUi.costPricesIntro' : 'ui.stockPricingOptional')}</p>
            <label className="flex items-center gap-2" style={{ cursor: 'pointer', fontSize: '13.5px', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={samePriceForAll}
                onChange={(e) => {
                  retirePlan();
                  setSamePriceForAll(e.target.checked);
                }}
              />
              {t('ui.onePriceAll')}
            </label>
            {samePriceForAll && (
              <FormField
                label={t('ui.uniformPrice', { currency })}
                required={optimizeFor === 'cost'}
                error={priceAttempted && costIncomplete ? t('boardUi.priceRequired') : ''}
                className="mt-3"
              >
                <input
                  id="uniform-stock-price"
                  type="number"
                  min="0"
                  step="0.1"
                  value={uniformPrice}
                  onChange={(e) => handleUniformPriceChange(e.target.value)}
                  className="form-input dimension-input"
                />
              </FormField>
            )}
            {!samePriceForAll && (
              <table className="cat-table board-price-table">
                <thead><tr>
                  <th>{t('workflow.lengthMm')}</th>
                  <th>{currency} / m{' '}{optimizeFor === 'cost'
                    ? <span className="req-mark" aria-hidden="true" />
                    : <span className="opt-mark">{t('formUi.optionalMark')}</span>}</th>
                </tr></thead>
                <tbody>
                  {uniqueValidBoards.map((board) => {
                    const priceError = priceAttempted && costIncomplete && missingPrices.includes(board);
                    return (
                      <tr key={board}>
                        <td>{mm(board)}</td>
                        <td><input
                          id={`board-price-${board}`}
                          aria-label={t('ui.priceLengthAria', { currency, length: board })}
                          type="number"
                          min="0"
                          step="0.1"
                          value={boardCosts[board]?.price_per_meter || ''}
                          onChange={(e) => handleBoardPriceChange(board, e.target.value)}
                          required={optimizeFor === 'cost'}
                          aria-invalid={priceError || undefined}
                          aria-describedby={priceError ? `board-price-${board}-error` : undefined}
                          className={`cell-input stock-price-input${optimizeFor === 'cost' ? '' : ' is-optional'}${priceError ? ' is-error' : ''}`}
                        />
                        {priceError && <p id={`board-price-${board}-error`} className="board-price-error">{t('boardUi.priceRequired')}</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <fieldset style={{ marginTop: '16px', border: 0, padding: 0, minWidth: 0 }}>
              <legend className="form-label" style={{ padding: 0 }}>{t('ui.whatChase')}</legend>
              <label className="flex items-start gap-3" style={{ cursor: 'pointer', padding: '5px 0' }}>
                <input
                  type="radio"
                  name="optimizeFor-input"
                  value="waste"
                  checked={optimizeFor === 'waste'}
                  onChange={() => { retirePlan(); setOptimizeFor('waste'); setPriceAttempted(false); }}
                  style={{ marginTop: '3px' }}
                />
                <span><b style={{ fontSize: '13.5px' }}>{t('ui.leastWaste')}</b><span className="block synthetic">{t('ui.leastWasteHint')}</span></span>
              </label>
              <label className="flex items-start gap-3" style={{ cursor: 'pointer', padding: '5px 0' }}>
                <input
                  type="radio"
                  name="optimizeFor-input"
                  value="cost"
                  checked={optimizeFor === 'cost'}
                  onChange={() => { retirePlan(); setOptimizeFor('cost'); setPriceAttempted(false); }}
                  aria-describedby={costIncomplete ? 'lowest-cost-help' : undefined}
                  style={{ marginTop: '3px' }}
                />
                <span><b style={{ fontSize: '13.5px' }}>{t('ui.leastMoney')}</b><span className="block synthetic">{t('ui.leastMoneyHint')}</span></span>
              </label>
              {costIncomplete && <div id="lowest-cost-help" className="board-cost-guidance">
                <p>{uniqueValidBoards.length ? t('boardUi.costNeedsPrices', { count: missingPrices.length }) : t('boardUi.checkStock')}</p>
                <button type="button" className="btn-link" onClick={uniqueValidBoards.length ? focusPrices : () => focusSection('board-stock')}>
                  {uniqueValidBoards.length ? t('boardUi.addPrices', { count: missingPrices.length }) : t('boardUi.checkStock')} <span aria-hidden="true">↗</span>
                </button>
              </div>}
            </fieldset>
          </Disclosure></div>

          <div className="step-foot">
            <PlanningReadiness id="board-readiness-title" ready={!hasErrors} title={t(hasErrors ? 'boardUi.beforePlanning' : 'boardUi.readyToPlan')}
              action={<>
                <button type="submit" className="btn-order" disabled={loading}>
                  {loading ? <><Loader /> {t('workflow.planning')}</> : <>{t('workflow.planTheCuts')} <ArrowRight size={15} /></>}
                </button>
                {hasErrors && <p>{t('boardUi.planShowsMissing')}</p>}
              </>}>
                {hasErrors ? <div className="board-readiness-links">
                  {requirements.map((requirement) => <button type="button" className="btn-link" key={requirement.name} onClick={requirement.go}>{requirement.name} <span aria-hidden="true">↗</span></button>)}
                </div> : <p>{t('ui.partsAgainstStock', { parts: partCount, stock: validBoards.length, unit: t(validBoards.length === 1 ? 'ui.stockUnit' : 'ui.stockUnits') })}</p>}
            </PlanningReadiness>
            <p className="sr-only" role="status">{t(hasErrors ? 'boardUi.sectionsRemaining' : 'boardUi.readyToPlan', { count: requirements.length })}</p>
          </div>
        </form>
      )}

      {/* ── 02 · the plan ─────────────────────────────────────────────────── */}
      {step === STEP_PLAN && plan && (
        <div className="step-view board-result">
          <div className="step-head" style={{ marginBottom: '20px' }}>
            <div>
              <h1 className="step-h1">{t('workflow.yourCuttingPlan')}</h1>
              <p className="plan-material-summary" data-testid="plan-material-summary">
                {purchaseLabel}{stock && <> → {t('boardPrep.finished')}: {sizeLabel(finished)}</>}
              </p>
              {stock && <p className="synthetic">{t('boardPrep.lengthOnly')}</p>}
            </div>
          </div>

          {/* The plan stays on screen while a re-price computes, so it has to stop
              asserting itself: these are last run's figures until the new ones
              land. Dimmed rather than removed — the whole point of re-pricing is
              comparing against what is here now. */}
          <div
            aria-busy={loading}
            style={{ opacity: loading ? 0.45 : 1, transition: 'opacity .15s linear' }}
          >
            <div className="plan-answer board-plan-answer">
              <dl className="plan-facts">
                <div className="plan-fact"><dt>{t('boardResultUi.boardsToBuy')}</dt><dd>{plan.boardsUsed}</dd></div>
                {plan.bought !== null && (
                   <div className="plan-fact"><dt>{t('ui.materialBought')}</dt><dd>{mm(plan.bought)} <span className="board-fact-unit">mm</span></dd></div>
                )}
                {plan.offcut !== null && (
                   <div className="plan-fact"><dt>{t('ui.offcut')}</dt><dd>{mm(plan.offcut)} <span className="board-fact-unit">mm</span></dd></div>
                )}
                {plan.kerfLoss !== null && (
                   <div className="plan-fact"><dt>{t('ui.bladeTakes')}</dt><dd>{mm(plan.kerfLoss)} <span className="board-fact-unit">mm</span></dd></div>
                )}
                {plan.efficiency !== null && (
                   <div className="plan-fact"><dt>{t('ui.efficiency')}</dt><dd>{Number(plan.efficiency).toLocaleString(i18n.language, { maximumFractionDigits: 20 })} <span className="board-fact-unit">%</span></dd></div>
                )}
              </dl>
            </div>

            <BoardPreparation stock={sectionDims} result={displayedResult} t={t} />
            <ResultDisplay result={displayedResult} projectName={projectName} parts={parts} materialLabel={purchaseLabel} appliedCost={appliedCost} onAddStockPrices={addStockPrices}>
              {appliedCost && <div className="board-cost-details">
                <Disclosure
                  title={t('boardResultUi.costDetails')}
                  open={costOpen}
                  onToggle={() => setCostOpen(v => !v)}
                >
                  <CostAnalysisPanel
                    optimizeFor={optimizeFor}
                    appliedCost={appliedCost}
                    pricesDirty={pricesDirty}
                    previous={pricedBefore}
                    boardsUsed={plan.boardsUsed}
                    offcut={plan.offcut}
                  />
                </Disclosure>
              </div>}
            </ResultDisplay>
          </div>
          {loading && <p role="status" className="synthetic">{t('boardResultUi.recalculating')}</p>}

          <div className="step-foot">
            <button type="button" className="btn-text" onClick={() => setStep(STEP_PARTS)}>
               <ArrowLeft /> {t('ui.changeParts')}
            </button>
            <div className="step-foot-act">
              <button type="button" className="btn-order" onClick={() => setStep(STEP_SAVE)} disabled={loading}>
                 {saved ? t('ui.backToSave') : t('ui.nameAndSave')} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 03 · keep it ──────────────────────────────────────────────────── */}
      {step === STEP_SAVE && plan && (
        <form className="step-view is-form board-save" onSubmit={modalTrigger(handleSave)} noValidate>
          <div className="step-head">
            <div>
               <h1 ref={saveHeading} className="step-h1" tabIndex={-1}>{saved ? t('boardSaveUi.savedTitle') : t('workflow.saveThisPlan')}</h1>
              <p className="step-lede">
                {saved
                    ? t('boardSaveUi.savedIntro')
                    : t('boardSaveUi.intro')}
              </p>
            </div>
          </div>

          {saved ? (
            <div className="saved-mark">
              <Tick size={16} />
              <div>
                   <h2>{saved.name}</h2>
                <p>
                    {savedGroupName ? t('boardSaveUi.inProject', { group: savedGroupName }) : t('ui.unfiled')}
                </p>
              </div>
            </div>
          ) : (
            <>
            <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p>
            <SavePlanCard
              id="board-save"
              nameId="plan-name"
              modeId="board-save-mode"
              nameLabel={t('workflow.planName')}
              nameTip={false}
              disabled={saving}
              projectLoading={projectsStatus === 'loading'}
              projectError={projectsStatus === 'error'}
              onProjectRetry={() => setProjectLoadAttempt(attempt => attempt + 1)}
              projectHint={t('boardSaveUi.projectHint')}
              createOnSaveHint={t('boardSaveUi.createOnSave')}
              status={<SectionStatus
                error={nameError ? t('boardSaveUi.enterName') : null}
                todo={projectsStatus !== 'ready' ? t('boardSaveUi.waitingForProjects') : saving ? t('common.saving') : !projectName.trim() ? t('boardSaveUi.enterName') : null}
                done={t('boardSaveUi.ready')}
              />}
              projectName={projectName}
              onProjectName={setProjectName}
              nameError={nameError}
              editingProject={editingProject}
              onEditingProject={setEditingProject}
              saveMode={saveMode}
              onSaveMode={setSaveMode}
              userProjects={userProjects}
              projectGroups={projectGroups}
              groupId={groupId}
              onGroupId={setGroupId}
              newName={newName}
              onNewName={setNewName}
            />
            </>
          )}

          {saveError && !saved && <div className="board-save-error alert-danger" role="alert">
            <h2 ref={saveErrorHeading} tabIndex={-1}>{t(saveError.stage === 'project' ? 'boardSaveUi.projectFailed' : 'boardSaveUi.saveFailed')}</h2>
            <p>{saveError.message}</p>
            <p>{t('boardSaveUi.retryHint')}</p>
          </div>}
          <div className="step-foot">
            <button type="button" className="btn-text" onClick={() => setStep(STEP_PLAN)} disabled={saving}>
              <ArrowLeft /> {t('workflow.backToPlan')}
            </button>
            {saved ? (
              <div className="step-foot-act">
                <Link to={`/cutting/plan/${encodeURIComponent(saved.id)}`} className="btn-order">
                   {t('projectUi.openPlan')} <ArrowRight size={15} />
                </Link>
              </div>
            ) : (
              <div className="step-foot-act">
                <button type="submit" className="btn-order" disabled={saving || projectsStatus !== 'ready'}>
                    {saving ? <><Loader /> {t('common.saving')}</> : <>{saveError ? t('boardSaveUi.retrySave') : saveMode === 'update' ? t('workflow.updatePlan') : t('workflow.savePlan')} <ArrowRight size={15} /></>}
                </button>
              </div>
            )}
          </div>
          <p className={saving ? 'board-save-pending' : 'sr-only'} role="status">{saving ? t('boardSaveUi.pending') : saved ? t('workflow.planSaved') : ''}</p>
          {saved && <div className="board-save-links">
            <Link to="/dashboard" className="btn-text">{t('projects.myProjects')}</Link>
            <Link to="/" className="btn-text">{t('ui.startAnotherPlan')}</Link>
          </div>}
        </form>
      )}

      {/* ── load a saved plan ─────────────────────────────────────────────── */}
      <ConfirmDialog
        open={updateConfirmOpen}
        title={t('ui.updatePlanTitle')}
        message={t('ui.updatePlanConfirm', { name: editingProject?.name || projectName })}
        confirmLabel={t('ui.updateExistingPlan')}
        danger={false}
        onConfirm={() => { setUpdateConfirmOpen(false); savePlan(); }}
        onCancel={() => setUpdateConfirmOpen(false)}
      />

      {loadModalOpen && (
         <Modal aria-label={t('workflow.loadSavedPlan')} title={t('ui.savedPlans')} onClose={() => setLoadModalOpen(false)}>
            <div style={{ padding: '14px 16px 18px' }}>
              <PlannerLibraryStatus library={library}>{userProjects.length === 0 ? (
                <p style={{ color: 'var(--ink-3)', fontSize: '13px' }}>
                   {t('ui.nothingSavedShort')}
                </p>
              ) : (
                <table className="cat-table">
                   <thead><tr><th>{t('ui.name')}</th><th>{t('ui.parts')}</th><th aria-label={t('ui.actions')} /></tr></thead>
                  <tbody>
                    {(() => {
                      const projectRow = (project) => (
                        <tr key={project.id}>
                          <td style={{ textAlign: 'left', color: 'var(--ink)', fontSize: '13px' }}>{project.name}</td>
                          <td>{boardPartCount(project.parts_data)}</td>
                          <td style={{ width: '90px' }}>
                            <button className="btn btn-primary btn-sm" onClick={() => loadProject(project)}>
                               {t('ui.load')}
                            </button>
                          </td>
                        </tr>
                      );

                      // Grouped only when the account actually has projects;
                      // otherwise this stays the flat list it always was.
                      if (projectGroups.length === 0) return userProjects.map(projectRow);

                      const byGroup = new Map();
                      userProjects.forEach(project => {
                        const gid = project.project_group_id || '';
                        if (!byGroup.has(gid)) byGroup.set(gid, []);
                        byGroup.get(gid).push(project);
                      });

                      const headingRow = (key, label) => (
                        <tr key={`heading-${key}`}>
                          <td colSpan={3} style={{ textAlign: 'left', paddingTop: '14px', border: 0 }}>
                            <span className="kicker">{label}</span>
                          </td>
                        </tr>
                      );

                      const rows = [];
                      projectGroups.forEach(group => {
                        const projects = byGroup.get(group.id);
                        if (!projects) return;
                        rows.push(headingRow(group.id, group.name));
                        projects.forEach(p => rows.push(projectRow(p)));
                        byGroup.delete(group.id);
                      });
                      const ungrouped = [...byGroup.values()].flat();
                      if (ungrouped.length) {
                        rows.push(headingRow('ungrouped', t('auditUi.ungrouped')));
                        ungrouped.forEach(p => rows.push(projectRow(p)));
                      }
                      return rows;
                    })()}
                  </tbody>
                </table>
              )}</PlannerLibraryStatus>
              <p className="synthetic" style={{ marginTop: '12px' }}>
                 {t('ui.renameDeleteHint')}
              </p>
            </div>
         </Modal>
      )}
    </CatalogPage>
  );
};

export default CuttingOptimizer;
