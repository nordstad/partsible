/*
  Tile / board / panel layout, in the same three steps as the other two
  optimizers — say what you're covering, read the candidates, keep one — so
  a third page doesn't teach a third habit.

  Where this page genuinely differs: the plan step doesn't auto-pick one
  answer. Safety (no ugly sliver at an edge), tile count, and left/right +
  top/bottom symmetry can conflict, so the solver returns several
  Pareto-ranked candidates and the person doing the cutting picks the
  tradeoff that fits the job — see .plans/tile-layout.md Decision #3.
*/

import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { localizeTileImage, tileDiagramLabels } from '../utils/tileLocalization';
import Modal, { modalTrigger } from './Modal';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  optimizeTileLayout, getProjectGroups,
  saveTileProject, getUserTileProjects, getUserSettings,
} from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { isStaticMode } from '../utils/mode';
import { isHeavyTileJob } from '../utils/tileLoad';
import CatalogPage from './CatalogPage';
import { SurfacePreview } from './MaterialPreviews';
import ConfirmDialog from './ConfirmDialog';
import Disclosure from './Disclosure';
import FormField, { SectionCard, SectionStatus } from './FormField';
import SavePlanCard from './SavePlanCard';
import { useProjectChoice } from '../hooks/useProjectChoice';
import { useProjectDraft } from '../contexts/ProjectDraft';
import { millimetresError, isWholeMillimetres } from '../utils/measurementInput';
import { focusSection } from '../utils/focusSection';
import { focusDestination } from '../utils/focusDestination';
import Loader from './Loader';
import PlanSteps from './PlanSteps';
import PlanningReadiness from './PlanningReadiness';
import InfoTip from './InfoTip';
import BondPatternGallery from './BondPatternGallery';
import TileLayoutCandidates from './TileLayoutCandidates';
import TileResultDisplay from './TileResultDisplay';
import OpeningEditor from './OpeningEditor';
import SurfaceKindPicker from './SurfaceKindPicker';
import { ArrowLeft, ArrowRight, Plus, Tick } from './icons';
import { smallestCutMm } from '../utils/tileCutList';
import { materialLabel } from '../utils/materialLabel';
import { DEFAULT_SURFACE_KIND, normalizeSurfaceKind, surfaceKind as kindConfig, switchedDefaults } from '../utils/tileSurfaceKinds';
import { ALL_SIDES, EMPTY_SIDE_GAPS, SIDES, effectiveGaps, perimeterFromBond, perimeterSummary } from '../utils/tilePerimeter';

const mm = (n) => (Number.isFinite(n) ? Math.round(n).toLocaleString('sv-SE') : '—');

const STEP_SURFACE = 0;
const STEP_LAYOUT = 1;
const STEP_KEEP = 2;
// 10 mm is a common floor tile thickness. Thickness is stored with the plan but
// does not affect the calculation yet, so it starts filled in.
const DEFAULT_TILE_THICKNESS = '10';

const isBlank = (value) => value == null || String(value).trim() === '';

// Validate current values; pristine empty fields reveal errors only on attempt.
const numberError = (value, { min, max, label, whole = true, t }) => {
  const n = Number(value);
  if (isBlank(value)) return whole ? millimetresError(value, min, max, t) : t('tileUi.numberRequired', { label });
  if (whole) return millimetresError(value, min, max, t);
  if (!Number.isFinite(n)) return t('tileUi.numberRequired', { label });
  if (n < min) return t('tileUi.greaterThan', { label, min });
  if (n > max) return t('tileUi.cannotExceed', { label, max });
  return '';
};

const validateCutouts = (cutouts, surfaceWidth, surfaceHeight, t) => cutouts.map((cutout) => {
  const errors = {};
  const x = parseFloat(cutout.x);
  const y = parseFloat(cutout.y);
  const width = parseFloat(cutout.width);
  const height = parseFloat(cutout.height);
  const sw = parseFloat(surfaceWidth);
  const sh = parseFloat(surfaceHeight);

  if (cutout.x === '' || isNaN(x) || x < 0) errors.x = t('tileUi.xMinimum');
  if (cutout.y === '' || isNaN(y) || y < 0) errors.y = t('tileUi.yMinimum');
  if (!cutout.width || isNaN(width) || width <= 0) errors.width = t('tileUi.positiveWidth');
  if (!cutout.height || isNaN(height) || height <= 0) errors.height = t('tileUi.positiveHeight');
  for (const field of ['x', 'y', 'width', 'height']) {
    if (!errors[field] && !isWholeMillimetres(cutout[field])) {
      errors[field] = millimetresError(cutout[field], field === 'x' || field === 'y' ? 0 : 1, 20000, t);
    }
  }

  if (!errors.x && !errors.width && !isNaN(sw) && x + width > sw) errors.width = t('tileUi.rightEdge');
  if (!errors.y && !errors.height && !isNaN(sh) && y + height > sh) errors.height = t('tileUi.topEdge');

  return Object.keys(errors).length > 0 ? errors : null;
});

const validateTileInputs = (values, t, keys) => ({
  cutouts: validateCutouts(values.cutouts, values.surfaceWidth, values.surfaceHeight, t),
  surfaceWidth: numberError(values.surfaceWidth, { min: 100, max: 20000, label: t('tileSurface.length'), t }),
  surfaceHeight: numberError(values.surfaceHeight, { min: 100, max: 20000, label: t('tileSurface.width'), t }),
  tileWidth: numberError(values.tileWidth, { min: 10, max: 3000, label: t('tileUi.tileWidth'), t }),
  tileHeight: numberError(values.tileHeight, { min: 10, max: 3000, label: t('tileUi.tileHeight'), t }),
  tileThickness: millimetresError(values.tileThickness, 1, Number.MAX_SAFE_INTEGER, t),
  customMaterial: values.materialType === 'custom' && isBlank(values.customMaterial) ? t('auditUi.nameRequired') : '',
  jointWidth: numberError(values.jointWidth, { min: 0, max: 50, label: t('tileUi.jointWidth'), allowZero: true, t }),
  perimeterGap: values.perimeterAdvanced ? '' : numberError(values.perimeterGap, { min: 0, max: 200, label: t(keys.perimeterGap), allowZero: true, t }),
  sideGaps: Object.fromEntries(SIDES.map((side) => [side, values.perimeterAdvanced
    ? numberError(values.perimeterSideGaps[side], { min: 0, max: 200, label: t(`tilePerimeter.${side}`), allowZero: true, t })
    : ''])),
  minEdgeCut: values.minEdgeCut === ''
    ? ''
    : numberError(values.minEdgeCut, { min: 0, max: 3000, label: t('tileUi.sliverThreshold'), allowZero: true, t }),
  wastePercent: numberError(values.wastePercent, { min: 0, max: 100, label: t('tileUi.breakageAllowance'), whole: false, t }),
  candidateCount: (() => {
    const n = Number(values.candidateCount);
    if (!Number.isInteger(n) || n < 1) return t('validation.positiveQuantity');
    if (n > 20) return t('tileUi.cannotExceed', { label: t('tileUi.candidateCount'), max: 20 });
    return '';
  })(),
  offsetFraction: values.bondPattern === 'running' && !(Number(values.offsetFraction) > 0 && Number(values.offsetFraction) < 1)
    ? t('tileForm.offsetRange') : '',
});

const TileOptimizer = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState(STEP_SURFACE);

  const { plan: imported } = useProjectDraft();
  const [surfaceKind, setSurfaceKind] = useState(imported?.surface || DEFAULT_SURFACE_KIND);
  const kind = kindConfig(surfaceKind);
  const [surfaceWidth, setSurfaceWidth] = useState(String(imported?.width ?? ''));
  const [surfaceHeight, setSurfaceHeight] = useState(String(imported?.height ?? ''));
  const [cutouts, setCutouts] = useState([]);
  const openingToFocus = useRef(null);
  const addOpeningButton = useRef(null);
  useLayoutEffect(() => {
    if (openingToFocus.current === null) return;
    const opening = document.getElementById(`tile-opening-${openingToFocus.current}`);
    (opening?.querySelector('select') || addOpeningButton.current)?.focus();
    openingToFocus.current = null;
  }, [cutouts.length]);

  const [tileWidth, setTileWidth] = useState(String(imported?.tileWidth ?? ''));
  const [tileHeight, setTileHeight] = useState(String(imported?.tileHeight ?? ''));
  const [materialType, setMaterialType] = useState(imported?.material ? 'custom' : kind.defaults.materialType);
  const [customMaterial, setCustomMaterial] = useState(imported?.material || '');
  const [tileThickness, setTileThickness] = useState(String(imported?.thickness ?? DEFAULT_TILE_THICKNESS));
  const [allowRotation, setAllowRotation] = useState(!!imported?.allowRotation);
  const [unitPrice, setUnitPrice] = useState('');
  const [pricingDefaults, setPricingDefaults] = useState({ currency: 'SEK', vatRate: 25, pricesIncludeVat: true });
  const pricingLoadedFromProject = useRef(false);

  const [jointWidth, setJointWidth] = useState(String(imported?.joint ?? kind.defaults.jointWidth));
  const [perimeterGap, setPerimeterGap] = useState(String(imported?.perimeterGap ?? kind.defaults.perimeterGap));
  const [perimeterSides, setPerimeterSides] = useState({ ...ALL_SIDES });
  const [perimeterAdvanced, setPerimeterAdvanced] = useState(false);
  const [perimeterSideGaps, setPerimeterSideGaps] = useState({ ...EMPTY_SIDE_GAPS });
  const perimeter = { perimeterGap, perimeterSides, perimeterAdvanced, perimeterSideGaps };

  const [bondPattern, setBondPattern] = useState(imported?.pattern || 'running');
  const [offsetFraction, setOffsetFraction] = useState('0.5');

  const [minEdgeCut, setMinEdgeCut] = useState('');
  const [wastePercent, setWastePercent] = useState('10');
  const [candidateCount, setCandidateCount] = useState('5');
  const [reuseOffcuts, setReuseOffcuts] = useState(true);
  const [guardOpen, setGuardOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);

  const [rawResult, setResult] = useState(null);
  const perimeterLabel = t(kind.keys.perimeterGap);
  const result = useMemo(() => rawResult && ({
    ...rawResult,
    candidates: rawResult.candidates.map((candidate) => ({
      ...candidate, visualization: localizeTileImage(candidate.visualization, t, rawResult.namedDiagram, perimeterLabel),
      diagram_labels: tileDiagramLabels(candidate.distinct_cut_sizes, t, perimeterLabel),
    })),
  }), [rawResult, t, perimeterLabel]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [surfaceAttempted, setSurfaceAttempted] = useState(false);
  const apiErrorHeading = useRef(null);
  useEffect(() => {
    if (apiError && step === STEP_SURFACE) apiErrorHeading.current?.focus();
  }, [apiError, step]);

  useEffect(() => {
    if (!user) return;
    getUserSettings().then((settings) => {
      if (!pricingLoadedFromProject.current) setPricingDefaults({ currency: settings.default_currency || 'SEK', vatRate: settings.default_vat_rate ?? 25, pricesIncludeVat: settings.default_prices_include_vat ?? true });
    }).catch(() => {});
  }, [user]);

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
  const saveRequest = useRef(null), saveHeading = useRef(null), saveErrorHeading = useRef(null);
  const [editingProject, setEditingProject] = useState(null);
  const [saveMode, setSaveMode] = useState('new');
  const [updateConfirmOpen, setUpdateConfirmOpen] = useState(false);

  /* loading one back */
  const [userProjects, setUserProjects] = useState([]);
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const inputRevision = useRef(0);

  const inputErrors = validateTileInputs({
    surfaceWidth, surfaceHeight, cutouts, tileWidth, tileHeight, tileThickness, materialType, customMaterial,
    jointWidth, perimeterGap, perimeterAdvanced, perimeterSideGaps, minEdgeCut, wastePercent, candidateCount, bondPattern, offsetFraction,
  }, t, kind.keys);
  const sideError = (side) => surfaceAttempted || !isBlank(perimeterSideGaps[side]) ? inputErrors.sideGaps[side] : '';
  const fieldError = (field, value) => surfaceAttempted || !isBlank(value) ? inputErrors[field] : '';

  useEffect(() => {
    if (user) {
      getUserTileProjects().then(setUserProjects).catch(() => {});
    }
  }, [user]);
  useEffect(() => {
    let current = true;
    setProjectsStatus('loading');
    getProjectGroups().then(items => {
      if (current) { setProjectGroups(items); setProjectsStatus('ready'); }
    }).catch(() => { if (current) setProjectsStatus('error'); });
    return () => { current = false; };
  }, [user?.id, projectLoadAttempt]);
  useLayoutEffect(() => () => { saveRequest.current = null; inputRevision.current += 1; }, [user?.id]);
  useLayoutEffect(() => {
    if (saveError) focusDestination(saveErrorHeading.current);
    else if (saved) focusDestination(saveHeading.current);
  }, [saved, saveError]);

  /* ── a layout belongs to its inputs ────────────────────────────────────── */
  const retireLayout = () => {
    inputRevision.current += 1;
    setLoading(false);
    setResult(null);
    setSelectedIndex(0);
    setApiError('');
    setSaved(null);
    setSaveError(null);
  };

  const setField = (setter) => (value) => { retireLayout(); setter(value); };
  const offsetPercent = Math.round(parseFloat(offsetFraction) * 100) || '';
  const changeOffsetPercent = (value) => setField(setOffsetFraction)(value === '' ? '' : (Number(value) / 100).toString());

  const loadExample = () => {
    retireLayout();
    setSurfaceWidth(kind.example.surfaceWidth);
    setSurfaceHeight(kind.example.surfaceHeight);
    setTileWidth(kind.example.tileWidth);
    setTileHeight(kind.example.tileHeight);
    setSurfaceAttempted(false);
  };

  const changeSurfaceKind = (next) => {
    if (next === surfaceKind) return;
    retireLayout();
    const defaults = switchedDefaults(surfaceKind, next, { materialType, jointWidth, perimeterGap });
    if (defaults.materialType !== undefined) setMaterialType(defaults.materialType);
    if (defaults.jointWidth !== undefined) setJointWidth(defaults.jointWidth);
    if (defaults.perimeterGap !== undefined) setPerimeterGap(defaults.perimeterGap);
    const openings = kindConfig(next).openings;
    setCutouts(cutouts.map((cutout) => (cutout.kind && !openings[cutout.kind] ? { ...cutout, kind: undefined } : cutout)));
    setSurfaceKind(next);
  };

  const togglePerimeterMode = () => {
    retireLayout();
    const gaps = effectiveGaps(perimeter);
    if (!perimeterAdvanced) {
      setPerimeterSideGaps(Object.fromEntries(SIDES.map((side) => [side, String(gaps[side])])));
      setPerimeterAdvanced(true);
      return;
    }
    const used = SIDES.filter((side) => gaps[side] > 0);
    if (used.length) setPerimeterGap(String(Math.max(...used.map((side) => gaps[side]))));
    setPerimeterSides(used.length ? Object.fromEntries(SIDES.map((side) => [side, gaps[side] > 0])) : { ...ALL_SIDES });
    setPerimeterAdvanced(false);
  };

  const handleCutoutChange = (index, field, value) => {
    retireLayout();
    setCutouts(cutouts.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const addCutout = () => {
    retireLayout();
    openingToFocus.current = cutouts.length;
    setCutouts([...cutouts, { x: '', y: '', width: '', height: '', label: '' }]);
  };

  const removeCutout = (index) => {
    retireLayout();
    openingToFocus.current = Math.min(index, cutouts.length - 2);
    setCutouts(cutouts.filter((_, i) => i !== index));
  };

  const loadProject = (project) => {
    retireLayout();
    setSurfaceKind(normalizeSurfaceKind(project.surface_data.kind));
    setSurfaceWidth(project.surface_data.width.toString());
    setSurfaceHeight(project.surface_data.height.toString());
    setCutouts((project.surface_data.cutouts || []).map((c) => ({
      x: c.x.toString(), y: c.y.toString(), width: c.width.toString(), height: c.height.toString(),
      label: c.label || '',
    })));
    setTileWidth(project.tile_data.width.toString());
    setTileHeight(project.tile_data.height.toString());
    setMaterialType(project.tile_data.material_type || 'ceramic');
    setCustomMaterial('');
    setTileThickness(project.tile_data.thickness ? String(project.tile_data.thickness) : DEFAULT_TILE_THICKNESS);
    setAllowRotation(!!project.tile_data.allow_rotation);
    setJointWidth((project.bond_data.joint_width ?? 3).toString());
    const savedPerimeter = perimeterFromBond(project.bond_data);
    setPerimeterGap(savedPerimeter.perimeterGap);
    setPerimeterSides(savedPerimeter.perimeterSides);
    setPerimeterAdvanced(savedPerimeter.perimeterAdvanced);
    setPerimeterSideGaps(savedPerimeter.perimeterSideGaps);
    setBondPattern(project.bond_data.pattern || 'stack');
    setOffsetFraction((project.bond_data.offset_fraction ?? 0.5).toString());
    const options = project.options_data || {};
    setMinEdgeCut(options.min_edge_cut === null || options.min_edge_cut === undefined ? '' : options.min_edge_cut.toString());
    setWastePercent((options.waste_percent ?? 10).toString());
    setCandidateCount((options.candidate_count ?? 5).toString());
    setReuseOffcuts(options.reuse_offcuts !== false);
    setGroupId(project.project_group_id || '');
    setProjectName(project.name);
    setEditingProject(project);
    setSaveMode('update');
    setUnitPrice(project.pricing?.price_per_unit != null ? String(project.pricing.price_per_unit) : '');
    if (project.pricing) {
      pricingLoadedFromProject.current = true;
      setPricingDefaults({ currency: project.pricing.currency, vatRate: project.pricing.vat_rate ?? 25, pricesIncludeVat: project.pricing.prices_include_vat ?? true });
    }
    setLoadModalOpen(false);
    setStep(STEP_SURFACE);
  };

  useEffect(() => {
    const editId = new URLSearchParams(location.search).get('edit');
    if (!editId || !userProjects.length) return;
    const project = userProjects.find((item) => String(item.id) === editId);
    if (!project) return;
    loadProject(project);
    navigate(location.pathname, { replace: true });
  }, [location.pathname, location.search, navigate, userProjects]);

  /* ── derived facts ─────────────────────────────────────────────────────── */
  const surfaceMissing = [
    isBlank(surfaceWidth) && t('tileSurface.length'),
    isBlank(surfaceHeight) && t('tileSurface.width'),
  ].filter(Boolean);
  const tileMissing = [
    isBlank(tileWidth) && t('tileUi.tileWidth'),
    isBlank(tileHeight) && t('tileUi.tileHeight'),
    materialType === 'custom' && isBlank(customMaterial) && t('tileForm.customMaterial'),
    isBlank(tileThickness) && t('workflow.thickness'),
  ].filter(Boolean);
  const jointMissing = [
    isBlank(jointWidth) && t(kind.keys.joint),
    !perimeterAdvanced && isBlank(perimeterGap) && t(kind.keys.perimeterGap),
    ...SIDES.filter((side) => perimeterAdvanced && isBlank(perimeterSideGaps[side])).map((side) => t(`tilePerimeter.${side}`)),
    bondPattern === 'running' && !(parseFloat(offsetFraction) > 0) && t('workflow.rowOffset'),
  ].filter(Boolean);
  const guardMissing = [
    isBlank(wastePercent) && t('tileUi.breakageAllowance'),
    isBlank(candidateCount) && t('tileUi.candidateCount'),
  ].filter(Boolean);
  const surfaceWrong = !!(fieldError('surfaceWidth', surfaceWidth) || fieldError('surfaceHeight', surfaceHeight));
  // A just-added opening with nothing typed is still to fill, not wrong.
  const cutoutPristine = (cutout) => ['x', 'y', 'width', 'height'].every((field) => isBlank(cutout[field]));
  const cutoutsWrong = cutouts.some((cutout, index) => inputErrors.cutouts[index] && (surfaceAttempted || !cutoutPristine(cutout)));
  const cutoutsEmpty = cutouts.some(cutoutPristine);
  const tileWrong = !!(fieldError('tileWidth', tileWidth) || fieldError('tileHeight', tileHeight)
    || fieldError('tileThickness', tileThickness) || fieldError('customMaterial', customMaterial));
  const jointWrong = !!(fieldError('jointWidth', jointWidth) || fieldError('perimeterGap', perimeterGap) || SIDES.some(sideError) || fieldError('offsetFraction', offsetFraction));
  const guardWrong = !!(fieldError('minEdgeCut', minEdgeCut) || fieldError('wastePercent', wastePercent) || fieldError('candidateCount', candidateCount));
  const hasErrors = surfaceWrong || cutoutsWrong || cutoutsEmpty || tileWrong || jointWrong || guardWrong || !materialType
    || [...surfaceMissing, ...tileMissing, ...jointMissing, ...guardMissing].length > 0;
  const goToSection = focusSection;
  const goTo = (id, name) => ({ name: t('formUi.goTo', { name }), go: () => goToSection(id) });
  const goToGuard = { name: t('formUi.goTo', { name: t('workflow.sliverGuardBreakage') }), go: () => { setGuardOpen(true); goToSection('tile-guard'); } };
  const fillToSolve = (fields) => t('tileForm.fillToSolve', { fields: fields.join(', ') });
  const blocker = surfaceWrong ? { text: t('tileUi.fixFields'), ...goTo('tile-surface', t('workflow.surface')) }
    : surfaceMissing.length ? { text: fillToSolve(surfaceMissing), ...goTo('tile-surface', t('workflow.surface')) }
      : cutoutsWrong || cutoutsEmpty ? { text: t('tileForm.fixOpenings'), ...goTo('tile-openings', t('workflow.openings')) }
        : tileWrong ? { text: t('tileUi.fixFields'), ...goTo('tile-tile', t('workflow.tile')) }
          : tileMissing.length ? { text: fillToSolve(tileMissing), ...goTo('tile-tile', t('workflow.tile')) }
            : jointWrong ? { text: t('tileUi.fixFields'), ...goTo('tile-joint', t('workflow.jointBond')) }
              : jointMissing.length ? { text: fillToSolve(jointMissing), ...goTo('tile-joint', t('workflow.jointBond')) }
                : guardWrong ? { text: t('tileUi.fixFields'), ...goToGuard }
                  : guardMissing.length ? { text: fillToSolve(guardMissing), ...goToGuard }
                    : null;

  const bondSummary = bondPattern === 'running'
    ? `${t('tileUi.running')} ${Math.round(parseFloat(offsetFraction) * 100)}%`
    : {
        stack: t('tileUi.stack'), herringbone: t('tileUi.herringbone'), diagonal: t('tileUi.diagonal'),
        diagonal_herringbone: t('tileUi.diagonalHerringbone'), double_herringbone: t('tileUi.doubleHerringbone'),
        diagonal_double_herringbone: t('tileUi.diagonalDoubleHerringbone'), basketweave: t('tileUi.basketweave'), chevron: t('tileUi.chevron'),
      }[bondPattern] || t('tileUi.stack');

  const surfaceSummary = `${mm(parseFloat(surfaceWidth))} × ${mm(parseFloat(surfaceHeight))} mm`
    + ` · ${t('tileForm.tileSize', { width: mm(parseFloat(tileWidth)), height: mm(parseFloat(tileHeight)) })}`
    + ` · ${mm(parseFloat(jointWidth))} mm ${t(kind.keys.joint).toLowerCase()}`
    + ` · ${bondSummary}`;

  const selected = result ? result.candidates[selectedIndex] : null;

  /* ── running a layout ──────────────────────────────────────────────────── */
  const handleLayoutSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setApiError('');
    setSurfaceAttempted(true);
    if (hasErrors) { blocker?.go(); return; }

    setLoading(true);
    setResult(null);
    setSaved(null);
    const requestRevision = ++inputRevision.current;
    try {
      const response = await optimizeTileLayout({
        surfaceWidth, surfaceHeight, cutouts,
         tile: { width: tileWidth, height: tileHeight, allowRotation, materialType: materialType === 'custom' ? customMaterial.trim() : materialType, thickness: tileThickness },
        joint: { jointWidth, ...perimeter },
        bond: { pattern: bondPattern, offsetFraction },
        minEdgeCut, reuseOffcuts, wastePercent, candidateCount,
        projectName,
      });
      if (requestRevision !== inputRevision.current) return;
      setResult({ ...response, namedDiagram: !!projectName.trim() });
      setSelectedIndex(response.recommended_index);
      setStep(STEP_LAYOUT);
    } catch (error) {
      if (requestRevision !== inputRevision.current) return;
      setApiError(error.message || t('auditUi.unknownError'));
    } finally {
      if (requestRevision === inputRevision.current) setLoading(false);
    }
  };

  /* ── keeping a layout ──────────────────────────────────────────────────── */
  const nameError = saveAttempted && !projectName.trim()
    ? t('auditUi.nameRequired')
    : '';

  const savePlan = async () => {
    if (saveRequest.current || saved || projectsStatus !== 'ready' || !selected) return;
    const request = {};
    saveRequest.current = request;
    const isCurrent = () => saveRequest.current === request;
    let stage = 'project';
    setSaving(true);
    setSaveError(null);
    try {
      const projectGroupId = await resolveProject({ isCurrent });
      if (!isCurrent()) return;
      stage = 'plan';
      const project = await saveTileProject({
        id: saveMode === 'update' ? editingProject?.id : undefined,
        name: projectName.trim(),
        projectGroupId,
        surfaceKind,
        surfaceWidth, surfaceHeight, cutouts,
         tile: { width: tileWidth, height: tileHeight, allowRotation, materialType: materialType === 'custom' ? customMaterial.trim() : materialType, thickness: tileThickness },
        joint: { jointWidth, ...perimeter },
        bond: { pattern: bondPattern, offsetFraction },
        minEdgeCut, reuseOffcuts, wastePercent, candidateCount,
        candidate: selected,
        pricing: parseFloat(unitPrice) > 0 ? { price_per_unit: parseFloat(unitPrice), currency: pricingDefaults.currency, vat_rate: pricingDefaults.vatRate, prices_include_vat: pricingDefaults.pricesIncludeVat } : null,
      });
      if (!isCurrent()) return;
      setSaved(project);
      setUserProjects(prev => saveMode === 'update'
        ? prev.map(p => p.id === project.id ? project : p)
        : [project, ...prev]);
    } catch (error) {
      if (isCurrent()) setSaveError({ stage, message: error.message || t('auditUi.saveFailed') });
    } finally {
      if (isCurrent()) { saveRequest.current = null; setSaving(false); }
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saveRequest.current || saved || projectsStatus !== 'ready') return;
    setSaveAttempted(true);
    setSaveError(null);
    if (!projectName.trim()) { focusSection('tile-save'); return; }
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
      label: t('workflow.surface'),
      reachable: true,
      summary: surfaceWrong || cutoutsWrong || tileWrong || jointWrong || guardWrong
        ? t('workflow.someFieldsNeedFixing')
        : hasErrors ? t('tileForm.enterDetails') : surfaceSummary,
    },
    {
      label: t('workflow.layout'),
      reachable: !!result,
      summary: result
         ? t('ui.tileSummary', {
             count: selected.tiles_to_purchase_with_waste,
             cut: smallestCutMm(selected) === null ? t('ui.noneCut') : `${mm(smallestCutMm(selected))} mm`,
             offcuts: selected.reused_offcut_count,
           })
        : '',
      locked: t('workflow.solvesFromSurface'),
    },
    {
      label: t('workflow.save'),
      reachable: !!result,
      summary: saved ? t('workflow.savedAs', { name: saved.name }) : t('workflow.planDetails'),
      locked: t('workflow.waitsForLayout'),
    },
  ];

  return (
    <CatalogPage bodyClassName="workbench">
      <PlanSteps steps={steps} current={step} onSelect={setStep} disabled={saving} />

      {apiError && (
        <div className="alert-danger" style={{ marginBottom: '20px' }} role="alert" data-testid="api-error">
          {step === STEP_SURFACE ? <h2 ref={apiErrorHeading} tabIndex={-1}>{apiError}</h2> : apiError}
        </div>
      )}

      {/* ── 01 · what you're covering ─────────────────────────────────────── */}
      {step === STEP_SURFACE && (
        <form className="step-view tile-planner planner-input" onSubmit={handleLayoutSubmit} noValidate>
          <div className="step-head">
            <div>
              <h1 className="step-h1">{t('common.tileLayout')}</h1>
              <p className="step-lede">{t('workbench.tileIntro')}</p>
              <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('formUi.requiredLegend')}</p>
            </div>
            <div className="workbench-actions">
              <span className="tile-example-action"><button type="button" className="btn-text" onClick={loadExample}>{t('workflow.tryExample')}</button>
                <InfoTip label={t('workflow.tryExample')}>{t(kind.keys.exampleHint)}</InfoTip></span>
              <button type="button" className="btn-text" onClick={modalTrigger(() => setLoadModalOpen(true))}>
                {t('workflow.loadSavedPlan')}
              </button>
            </div>
          </div>

          <SectionCard
            id="tile-surface"
            title={t('workflow.surface')}
            status={surfaceWrong ? <SectionStatus error={t('formUi.checkValues')} /> : <SectionStatus missing={surfaceMissing} />}
          >
            <div className="material-pair"><div>
            <div className="tile-surface-kind">
              <span id="tile-surface-kind-label" className="form-label">{t('tileSurface.legend')}</span>
              <SurfaceKindPicker value={surfaceKind} onChange={changeSurfaceKind} labelId="tile-surface-kind-label" />
            </div>
            <div className="tile-dimensions">
              <FormField label={t('tileSurface.length')} unit="mm" required error={fieldError('surfaceWidth', surfaceWidth)}>
                <input id="tile-surface-width" type="number" step="1" min="100" max="20000" value={surfaceWidth} onChange={(e) => setField(setSurfaceWidth)(e.target.value)} className="form-input dimension-input" />
              </FormField>
              <FormField label={t('tileSurface.width')} unit="mm" required error={fieldError('surfaceHeight', surfaceHeight)}>
                <input id="tile-surface-height" type="number" step="1" min="100" max="20000" value={surfaceHeight} onChange={(e) => setField(setSurfaceHeight)(e.target.value)} className="form-input dimension-input" />
              </FormField>
            </div>
            <p className="synthetic tile-field-hint">{t(kind.keys.measure)}</p>
            </div>
            <SurfacePreview width={surfaceWidth} height={surfaceHeight} kind={surfaceKind}
              tileWidth={tileWidth} tileHeight={tileHeight} joint={jointWidth} pattern={bondPattern} offsetPercent={offsetPercent} />
            </div>
          </SectionCard>

          <SectionCard
            id="tile-openings"
            title={t('workflow.openings')}
            optional
            summary={cutouts.length ? t('wallpaperUi.openingCount', { count: cutouts.length }) : t(kind.keys.openingsHint)}
            status={cutoutsWrong ? <SectionStatus error={t('formUi.checkValues')} />
              : cutoutsEmpty ? <SectionStatus todo={t('tileForm.emptyOpening')} /> : null}
          >
            {cutouts.length > 0 && (
              <div>
                <p className="synthetic">{t('tileUi.openingPositionHint')}</p>
                {cutouts.map((cutout, index) => (
                  <fieldset key={index} id={`tile-opening-${index}`} className="tile-opening">
                    <legend>{t('tileForm.openingNumber', { number: index + 1 })}</legend>
                    <OpeningEditor cutout={cutout} fromVertical={kind.keys.fromTop} kinds={kind.openings} defaultKind={kind.defaultOpening}
                      onChange={(field, value) => handleCutoutChange(index, field, value)} onRemove={() => removeCutout(index)}
                      errors={surfaceAttempted || !cutoutPristine(cutout) ? inputErrors.cutouts[index] || {} : {}} />
                  </fieldset>
                ))}
              </div>
            )}
            <button ref={addOpeningButton} type="button" className="btn-primary" style={{ marginTop: cutouts.length ? '14px' : 0 }} onClick={addCutout}>
              <Plus /> {t('workflow.addOpening')}
            </button>
          </SectionCard>

          <SectionCard
            id="tile-tile"
            title={t('workflow.tile')}
            status={tileWrong ? <SectionStatus error={t('formUi.checkValues')} /> : <SectionStatus missing={tileMissing} />}
          >
            <div className="tile-dimensions">
              <FormField label={t('tileUi.tileWidth')} unit="mm" required error={fieldError('tileWidth', tileWidth)}>
                <input id="tile-width" type="number" step="1" min="10" max="3000" value={tileWidth} onChange={(e) => setField(setTileWidth)(e.target.value)} className="form-input dimension-input" />
              </FormField>
              <FormField label={t('tileUi.tileHeight')} unit="mm" required error={fieldError('tileHeight', tileHeight)}>
                <input id="tile-height" type="number" step="1" min="10" max="3000" value={tileHeight} onChange={(e) => setField(setTileHeight)(e.target.value)} className="form-input dimension-input" />
              </FormField>
            </div>
            <div className="tile-specification">
              <div>
                <FormField label={t('workflow.material')} required>
                  <select id="tile-material" value={materialType} onChange={(e) => setField(setMaterialType)(e.target.value)} className="form-select">
                    {kind.materials.map((material) => <option key={material} value={material}>{materialLabel(material, t)}</option>)}
                    <option value="custom">{t('ui.materialCustom')}</option>
                  </select>
                </FormField>
                {materialType === 'custom' && (
                  <FormField label={t('tileForm.customMaterial')} required className="mt-3" error={fieldError('customMaterial', customMaterial)}>
                    <input id="custom-tile-material" className="form-input" value={customMaterial} onChange={(e) => setField(setCustomMaterial)(e.target.value)} />
                  </FormField>
                )}
              </div>
              <div>
                <FormField label={t('workflow.thicknessMm')} required error={fieldError('tileThickness', tileThickness)} tip={t('tileForm.thicknessHint')}>
                  <input id="tile-thickness" type="number" min="1" step="1" value={tileThickness} onChange={(e) => setField(setTileThickness)(e.target.value)} className="form-input dimension-input" />
                </FormField>
              </div>
            </div>
            <label className="tile-checkbox">
              <input type="checkbox" aria-describedby="tile-rotation-hint" checked={allowRotation} onChange={(e) => setField(setAllowRotation)(e.target.checked)} />
              {t('workflow.allowRotation')}
            </label>
            <p id="tile-rotation-hint" className="tile-checkbox-hint">{t('workflow.rotationHintCorrect')}</p>
          </SectionCard>

          <SectionCard
            id="tile-joint"
            title={t('workflow.jointBond')}
            status={jointWrong ? <SectionStatus error={t('formUi.checkValues')} /> : <SectionStatus missing={jointMissing} />}
          >
            <div className="tile-dimensions">
              <FormField label={t(kind.keys.joint)} unit="mm" required error={fieldError('jointWidth', jointWidth)}>
                <input id="tile-joint-width" type="number" step="1" min="0" max="50" value={jointWidth} onChange={(e) => setField(setJointWidth)(e.target.value)} className="form-input dimension-input" />
              </FormField>
              {!perimeterAdvanced && (
                <FormField label={t(kind.keys.perimeterGap)} unit="mm" required error={fieldError('perimeterGap', perimeterGap)}>
                  <input id="tile-perimeter" type="number" step="1" min="0" max="200" value={perimeterGap} onChange={(e) => setField(setPerimeterGap)(e.target.value)} className="form-input dimension-input" />
                </FormField>
              )}
            </div>
            {perimeterAdvanced ? (
              <fieldset className="tile-perimeter-sides">
                <legend className="form-label">{t(kind.keys.perimeterGap)}</legend>
                <div className="tile-dimensions">
                  {SIDES.map((side) => (
                    <FormField key={side} label={t(`tilePerimeter.${side}`)} unit="mm" required error={sideError(side)}>
                      <input id={`tile-perimeter-${side}`} type="number" step="1" min="0" max="200" value={perimeterSideGaps[side]}
                        onChange={(e) => setField(setPerimeterSideGaps)({ ...perimeterSideGaps, [side]: e.target.value })} className="form-input dimension-input" />
                    </FormField>
                  ))}
                </div>
              </fieldset>
            ) : Number(perimeterGap) > 0 && (
              <fieldset className="tile-perimeter-sides">
                <legend className="form-label">{t('tilePerimeter.appliesTo')}</legend>
                <div className="tile-perimeter-checks">
                  {SIDES.map((side) => (
                    <label key={side} className="tile-checkbox">
                      <input type="checkbox" checked={perimeterSides[side]} onChange={(e) => setField(setPerimeterSides)({ ...perimeterSides, [side]: e.target.checked })} />
                      {t(`tilePerimeter.${side}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {(perimeterAdvanced || Number(perimeterGap) > 0) && <p className="tile-field-hint synthetic">{t(perimeterAdvanced ? 'tilePerimeter.asDrawn' : 'tilePerimeter.sidesHint')}</p>}
            <button type="button" className="btn-text tile-perimeter-mode" onClick={togglePerimeterMode}>
              {t(perimeterAdvanced ? 'tilePerimeter.sameWidth' : 'tilePerimeter.perSide')}
            </button>
            <p className="tile-field-hint synthetic">{t(kind.keys.gapsHint)}</p>
            <div className="tile-bond">
              <div className="form-field-head">
                <span className="form-label" id="tile-bond-label">
                  {t('tileUi.bondPattern')}<span className="req-mark" aria-hidden="true" />
                </span>
                <InfoTip label={t('tileUi.bondPattern')}>
                  {{ herringbone: t('tileUi.herringboneHint'), diagonal: t('tileUi.diagonalHint'), diagonal_herringbone: t('tileUi.diagonalHerringboneHint'), double_herringbone: t('tileUi.doubleHerringboneHint'), diagonal_double_herringbone: t('tileUi.diagonalDoubleHerringboneHint'), basketweave: t('tileUi.basketweaveHint'), chevron: t('tileUi.chevronHint') }[bondPattern] || t('tileUi.defaultBondHint')}
                </InfoTip>
              </div>
              <BondPatternGallery
                value={bondPattern}
                onChange={setField(setBondPattern)}
                tileWidth={tileWidth}
                tileHeight={tileHeight}
                joint={jointWidth}
                offsetPercent={offsetPercent}
                onOffsetPercentChange={changeOffsetPercent}
                offsetError={fieldError('offsetFraction', offsetFraction)}
              />
              {bondPattern === 'running' && (
                <FormField label={t('workflow.rowOffset')} unit="%" required tip={t('tileUi.rowOffsetUnit')} error={fieldError('offsetFraction', offsetFraction)}>
                  <input id="tile-offset" type="number" step="1" min="1" max="99" value={offsetPercent} onChange={(e) => changeOffsetPercent(e.target.value)} className="form-input dimension-input" />
                </FormField>
              )}
            </div>
            {isStaticMode() && isHeavyTileJob(bondPattern, surfaceWidth, surfaceHeight) && (
              <p className="synthetic" role="note" style={{ marginTop: '6px', color: 'var(--accent)' }}>{t('lite.solver.heavyTile')}</p>
            )}
          </SectionCard>

          <div id="tile-pricing" className="tile-options">
            <Disclosure title={t('tileForm.pricesTitle')} hint={Number(unitPrice) > 0 ? `${unitPrice} ${pricingDefaults.currency}` : t('boardUi.noPrices')} open={pricingOpen} onToggle={() => setPricingOpen(open => !open)}>
              <p className="synthetic">{pricingDefaults.currency} · {t(pricingDefaults.pricesIncludeVat ? 'ui.includingVat' : 'ui.excludingVat')} ({pricingDefaults.vatRate}%)</p>
              <FormField label={t('ui.pricePerTile', { currency: pricingDefaults.currency })} optional>
                <input id="tile-unit-price" type="number" min="0" step="0.01" className="form-input dimension-input" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
              </FormField>
            </Disclosure>
          </div>

          <div id="tile-guard" className="tile-options">
            <Disclosure
              title={t('workflow.sliverGuardBreakage')}
               hint={t('tileUi.sliverSummary', { value: minEdgeCut ? `${mm(parseFloat(minEdgeCut))} mm` : t('tileUi.off'), waste: wastePercent, count: candidateCount })}
              open={guardOpen}
              onToggle={() => setGuardOpen(v => !v)}
            >
              <div className="tile-advanced-fields">
              <FormField label={t('workflow.sliverThreshold')} unit="mm" optional error={inputErrors.minEdgeCut} tip={t('tileUi.ruleOfThumb')}>
                <input
                  id="tile-min-edge" type="number" step="1" min="0" max="3000"
                  value={minEdgeCut}
                  onChange={(e) => setField(setMinEdgeCut)(e.target.value)}
                  className="form-input dimension-input"
                  aria-describedby="tile-min-edge-hint"
                />
              </FormField>
              <p id="tile-min-edge-hint" className="synthetic">{t('tileForm.emptyMeansOff')}</p>
              <FormField label={t('tileUi.breakageAllowance')} unit="%" required error={fieldError('wastePercent', wastePercent)}>
                <input
                  id="tile-waste" type="number" step="any" min="0" max="100"
                  value={wastePercent}
                  onChange={(e) => setField(setWastePercent)(e.target.value)}
                  className="form-input dimension-input"
                />
              </FormField>
              <FormField label={t('tileUi.candidateCount')} required error={fieldError('candidateCount', candidateCount)}>
                <input
                  id="tile-candidates" type="number" step="1" min="1" max="20"
                  value={candidateCount}
                  onChange={(e) => setField(setCandidateCount)(e.target.value)}
                  className="form-input dimension-input"
                />
              </FormField>
              </div>

              <label className="flex items-start gap-3" style={{ marginTop: '18px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={reuseOffcuts}
                  onChange={(e) => setField(setReuseOffcuts)(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <span>
                  <b style={{ fontSize: '13.5px' }}>{t('workflow.reuseOffcuts')}</b>
                  <span className="block synthetic">
                     {t('tileUi.reuseHint')}
                  </span>
                </span>
              </label>
            </Disclosure>
          </div>

          <PlanningReadiness className="tile-readiness" id="tile-readiness-title" ready={!hasErrors} title={t(hasErrors ? 'boardUi.beforePlanning' : 'boardUi.readyToPlan')}
            action={
              <button type="submit" className="btn-order" disabled={loading}>
                {loading ? <><Loader /> {t('workflow.solving')}</> : <>{t('workflow.solveLayout')} <ArrowRight size={15} /></>}
              </button>
            }>
            <p>
              {blocker ? blocker.text : surfaceSummary}
              {blocker && <> <button type="button" className="btn-link" onClick={blocker.go}>{blocker.name}</button></>}
            </p>
          </PlanningReadiness>
        </form>
      )}

      {/* ── 02 · the layout ───────────────────────────────────────────────── */}
      {step === STEP_LAYOUT && result && (
        <div className="step-view board-result tile-result">
          <div className="step-head" style={{ marginBottom: '20px' }}>
             <div>
               <h1 className="step-h1">{t('tileResultUi.title')}</h1>
               <p className="plan-material-summary">
                 {materialType === 'custom' ? customMaterial : materialLabel(materialType, t)}
                 {' · '}{mm(Number(tileWidth))} × {mm(Number(tileHeight))} mm
                 {' · '}{mm(Number(tileThickness))} mm
               </p>
            </div>
          </div>

          <div className="board-plan-answer">
            <dl className="plan-facts">
              <div className="plan-fact"><dt>{t('workflow.tilesToBuy')}</dt><dd>{selected.tiles_to_purchase_with_waste}</dd></div>
              <div className="plan-fact">
                 <dt>{t('workflow.fullTiles')}</dt><dd>{selected.full_tile_count}</dd>
              </div>
              <div className="plan-fact">
                  <dt>{t('tileResultUi.cutPieces')}</dt><dd>{selected.cut_tile_count + selected.notched_count}</dd>
              </div>
              <div className="plan-fact">
                  <dt>{t('ui.offcutsReused')}</dt><dd>{selected.reused_offcut_count}</dd>
               </div>
               <div className="plan-fact"><dt>{t('tileResultUi.coverage')}</dt><dd>{(selected.efficiency * 100).toFixed(1)}%</dd></div>
            </dl>
          </div>

          <TileLayoutCandidates result={result} selectedIndex={selectedIndex} onSelect={setSelectedIndex} minEdgeCut={minEdgeCut} />
          <p className="sr-only" role="status">{t('tileResultUi.selectionStatus', { number: selectedIndex + 1, count: selected.tiles_to_purchase_with_waste })}</p>
          <TileResultDisplay candidate={selected} projectName={projectName} surfaceWidth={surfaceWidth} surfaceHeight={surfaceHeight}
            bondSummary={bondSummary} jointWidth={jointWidth} jointLabel={t(kind.keys.joint)} perimeterText={perimeterSummary(perimeter, perimeterLabel, t, mm)} perimeterLabel={perimeterLabel}
            openingCount={cutouts.length} minEdgeCut={minEdgeCut}
            tileWidth={tileWidth} tileHeight={tileHeight} wastePercent={wastePercent} reuseOffcuts={reuseOffcuts}
            unitPrice={unitPrice} pricing={pricingDefaults} onEditPrice={() => {
              setStep(STEP_SURFACE);
              setPricingOpen(true);
              goToSection('tile-pricing');
            }} />

          <div className="step-foot">
            <button type="button" className="btn-text" onClick={() => setStep(STEP_SURFACE)}>
               <ArrowLeft /> {t('workflow.changeSurface')}
            </button>
            <div className="step-foot-act">
              <button type="button" className="btn-order" onClick={() => setStep(STEP_KEEP)}>
                 {t('ui.nameAndSave')} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 03 · keep it ──────────────────────────────────────────────────── */}
      {step === STEP_KEEP && result && (
        <form className="step-view is-form board-save" onSubmit={modalTrigger(handleSave)} noValidate>
          <div className="step-head">
             <div>
                <h1 ref={saveHeading} className="step-h1" tabIndex={-1}>{t(saved ? 'boardSaveUi.savedTitle' : 'workflow.saveThisPlan')}</h1>
              <p className="step-lede">
                 {t(saved ? 'boardSaveUi.savedIntro' : 'boardSaveUi.intro')}
              </p>
            </div>
          </div>

          {saved ? (
            <div className="saved-mark">
              <Tick size={16} />
              <div>
                   <h2>{saved.name}</h2>
                 <p>
                     {savedGroupName
                      ? <>{t('boardSaveUi.inProject', { group: savedGroupName })}</>
                       : <>{t('ui.unfiled')}</>}
                 </p>
              </div>
            </div>
          ) : (
            <>
            <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p>
            <SavePlanCard
              id="tile-save"
              nameId="tile-plan-name"
              modeId="tile-save-mode"
              nameLabel={t('workflow.planName')}
              nameTip={false}
              disabled={saving}
              projectLoading={projectsStatus === 'loading'}
              projectError={projectsStatus === 'error'}
              onProjectRetry={() => setProjectLoadAttempt(value => value + 1)}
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

          {saveError && !saved && (
            <div className="board-save-error alert-danger" role="alert">
              <h2 tabIndex={-1} ref={saveErrorHeading}>{t(saveError.stage === 'project' ? 'boardSaveUi.projectFailed' : 'boardSaveUi.saveFailed')}</h2>
              <p>{saveError.message}</p><p>{t('boardSaveUi.retryHint')}</p>
            </div>
          )}
          <div className="step-foot">
            <button type="button" className="btn-text" onClick={() => setStep(STEP_LAYOUT)} disabled={saving}>
               <ArrowLeft /> {t('workflow.backToLayout')}
            </button>
            {saved ? (
              <div className="step-foot-act">
                <Link to={`/tile-layout/plan/${encodeURIComponent(saved.id)}`} className="btn-order">
                   {t('projectUi.openPlan')} <ArrowRight size={15} />
                </Link>
              </div>
            ) : (
              <div className="step-foot-act">
                <button type="submit" className="btn-order" disabled={saving || projectsStatus !== 'ready'}>
                    {saving ? <><Loader /> {t('common.saving')}</> : <>{t(saveError ? 'boardSaveUi.retrySave' : saveMode === 'update' ? 'workflow.updatePlan' : 'workflow.savePlan')} <ArrowRight size={15} /></>}
                </button>
              </div>
            )}
          </div>
          <p className={saving ? 'board-save-pending' : 'sr-only'} role="status">{saving ? t('boardSaveUi.pending') : saved ? t('workflow.planSaved') : ''}</p>
          {saved && <div className="board-save-links"><Link to="/dashboard" className="btn-text">{t('projects.myProjects')}</Link><Link to="/" className="btn-text">{t('ui.startAnotherPlan')}</Link></div>}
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
         <Modal aria-label={t('workflow.loadSavedPlan')} title={t('tileUi.savedPlans')} onClose={() => setLoadModalOpen(false)}>
            <div style={{ padding: '14px 16px 18px' }}>
              {userProjects.length === 0 ? (
                <p style={{ color: 'var(--ink-3)', fontSize: '13px' }}>
                   {t('tileUi.nothingSaved')}
                </p>
              ) : (
                 <table className="cat-table">
                   <thead><tr><th>{t('tileUi.name')}</th><th>{t('tileUi.surface')}</th><th aria-label={t('tileUi.actions')} /></tr></thead>
                  <tbody>
                    {userProjects.map(project => (
                      <tr key={project.id}>
                        <td style={{ textAlign: 'left', color: 'var(--ink)', fontSize: '13px' }}>{project.name}</td>
                        <td>{mm(project.surface_data.width)} × {mm(project.surface_data.height)} mm</td>
                        <td style={{ width: '90px' }}>
                          <button className="btn btn-primary btn-sm" onClick={() => loadProject(project)}>
                             {t('tileUi.load')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="synthetic" style={{ marginTop: '12px' }}>
                 {t('tileUi.renameDelete')}
              </p>
            </div>
        </Modal>
      )}
    </CatalogPage>
  );
};

export default TileOptimizer;
