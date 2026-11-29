import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import CatalogPage from './CatalogPage';
import PlanSteps from './PlanSteps';
import SavePlanCard from './SavePlanCard';
import ConfirmDialog from './ConfirmDialog';
import Disclosure from './Disclosure';
import PlanningReadiness from './PlanningReadiness';
import WallpaperPlanResult from './WallpaperPlanResult';
import { modalTrigger } from './Modal';
import { useProjectChoice } from '../hooks/useProjectChoice';
import WallOutlineEditor from './WallOutlineEditor';
import { ArrowLeft, ArrowRight, Tick } from './icons';
import FormField, { SectionStatus, splitUnit } from './FormField';
import InfoTip from './InfoTip';
import WallpaperPlanDocument from './WallpaperPlanDocument';
import { printWallpaperPlan } from '../utils/wallpaperPlanPrint';
import { KIND_KEYS } from './WallpaperPieceDiagram';
import OpeningEditor from './OpeningEditor';
import { cutoutFieldIssues } from '../utils/wallpaperValidation';
import { wallIssues, wallFieldIssues, wallpaperNumberError, overlapIssue, wallCrossings } from '../utils/wallpaperValidation';
import { translateWallpaperMessage } from '../utils/wallpaperMessages';
import RoomOverview, { linkColour } from './RoomOverview';
import { createWallpaperPlan, getProjectGroups, getUserSettings, getWallpaperProjects, saveWallpaper, saveWallpaperProject, updateWallpaperProject } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';
import { useAccountContext } from '../contexts/useAccountContext';
import { isStaticMode } from '../utils/mode';
import { millimetresError } from '../utils/measurementInput';
import { focusSection } from '../utils/focusSection';
import { focusDestination } from '../utils/focusDestination';
import { isOnWall, letterOf, pieceLabels, segmentsOf, stripLabel } from '../utils/wallpaperPlan';

const numeric = (value) => Number(value) || 0;
const wallLetter = (index, t) => t('wallpaperUi.wallName', { letter: letterOf(index) });
const isBlank = (value) => value == null || String(value).trim() === '';
const isDesktop = () => window.matchMedia?.('(min-width: 1024px)').matches ?? true;

const initialWall = (t) => ({
  name: wallLetter(0, t), profile: 'rectangle', width_top: '', width_middle: '', width_bottom: '',
  height_left: '', height_middle: '', height_right: '', confirmed: true,
});

const SHAPE_PATHS = {
  rectangle: '2,3 26,3 26,19 2,19',
  sloped: '2,3 26,11 26,19 2,19',
};
const ShapeIcon = ({ profile }) => <svg width="34" height="24" viewBox="0 0 28 22" aria-hidden="true"><polygon points={SHAPE_PATHS[profile]} fill="var(--ground-2)" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" /></svg>;

const wallShapes = [['rectangle', 'wallpaperUi.shapeRectangle'], ['sloped', 'wallpaperUi.shapeSloped']];

// The middle height is not asked for on sloped walls; keep it consistent with the measured edges.
const withDerivedMiddle = (wall) => {
  const left = numeric(wall.height_left);
  const right = numeric(wall.height_right);
  if (wall.profile === 'sloped') return { ...wall, height_middle: isBlank(wall.height_left) || isBlank(wall.height_right) ? '' : String(Math.max(left, right)) };
  return wall;
};

// Inside corners lap the final strip a little round the corner so it stays crisp; outside corners must wrap.
const defaultContinuation = (kind) => ({ inside: 'overlap', outside: 'continue' }[kind] || '');

const initialCorner = () => ({
  kind: 'inside',
  confirmed_continuation: defaultContinuation('inside'),
});

// Only standard values are pre-filled: outlet and switch boxes and their usual
// heights, and a standard door. Anything that differs from room to room starts
// empty, because a guessed value that is never corrected silently skews the plan.
const CUTOUT_DEFAULTS = {
  door: { y: '0', width: '900', height: '2100' },
  opening: { y: '0' },
  outlet: { y: '250', width: '85', height: '85' },
  switch: { y: '1100', width: '85', height: '85' },
};
const CUTOUT_FIELDS = ['x', 'y', 'width', 'height'];

const defaultCutout = (kind) => ({ kind, x: '', y: '', width: '', height: '', ...CUTOUT_DEFAULTS[kind], tuck_edges: [] });
// Changing the type swaps in the new type's standard values, but never over a
// value the user typed.
const changeCutoutKind = (cutout, kind) => {
  const before = CUTOUT_DEFAULTS[cutout.kind] || {};
  const after = CUTOUT_DEFAULTS[kind] || {};
  const untouched = (field) => isBlank(cutout[field]) || cutout[field] === before[field];
  return { ...cutout, kind, ...Object.fromEntries(CUTOUT_FIELDS.filter(untouched).map((field) => [field, after[field] ?? ''])) };
};

const pieceCount = (count, t) => t('wallpaperUi.pieceCount', { count });
const rollFitHint = (fit, rollLength, repeat, t) => {
  // Only worth saying when a slightly longer roll would fit one more piece on every roll.
  if (!fit || fit.shortfall <= 0 || fit.shortfall > rollLength * 0.2 || fit.full_pieces <= fit.pieces_per_roll) return null;
  return t('wallpaperUi.rollFitHint', { pieces: fit.pieces_per_roll, length: Math.round(rollLength), repeat: repeat ? t('wallpaperUi.rollFitRepeat', { repeat: Math.round(repeat) }) : '', next: fit.pieces_per_roll + 1, needed: Math.round(fit.length_for_next), short: Math.round(fit.shortfall) });
};
const leftoverSentence = (material, t) => {
  const used = [];
  if (material.short_pieces_count > 0) used.push(t('wallpaperUi.leftoverShort', { pieces: pieceCount(material.short_pieces_count, t), length: Math.round(material.short_pieces_length) }));
  if (material.offcuts_reused_count > 0) used.push(t('wallpaperUi.leftoverGaps', { pieces: pieceCount(material.offcuts_reused_count, t), length: Math.round(material.offcuts_reused_length) }));
  const reuse = used.length ? t('wallpaperUi.leftoversUsed', { list: used.join('; ') }) : t('wallpaperUi.leftoversNone');
  return material.largest_leftover > 0 ? t('wallpaperUi.largestLeftover', { reuse, length: Math.round(material.largest_leftover) }) : reuse;
};

export const WallElevation = ({ wall, wallIndex, plan, wallNames, labels = new Map(), idPrefix = '', interactive = false }) => {
  const { t } = useTranslation();
  const elevation = useRef(null);
  const [selectedStrip, setSelectedStrip] = useState(null);
  const [hoveredStrip, setHoveredStrip] = useState(null);
  const activeStrip = hoveredStrip ?? selectedStrip;
  const toggleStrip = number => setSelectedStrip(current => current === number ? null : number);
  const selectFromKey = number => {
    toggleStrip(number);
    const scroller = elevation.current?.querySelector('.wallpaper-elevation-scroll');
    const strip = scroller?.querySelector(`.wallpaper-strip[data-strip="${number}"]`);
    if (!strip) return;
    const bounds = strip.getBoundingClientRect(), viewport = scroller.getBoundingClientRect();
    if (bounds.left < viewport.left || bounds.right > viewport.right) {
      scroller.scrollLeft += bounds.left + bounds.width / 2 - viewport.left - viewport.width / 2;
    }
  };
  const stripInteraction = number => interactive ? {
    role: 'button', tabIndex: 0, 'aria-label': t('wallpaperFlow.highlightStrip', { strip: stripLabel(t, number) }),
    'aria-pressed': selectedStrip === number,
    onClick: () => toggleStrip(number),
    onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleStrip(number); } },
    onMouseEnter: () => setHoveredStrip(number), onMouseLeave: () => setHoveredStrip(null),
    onFocus: () => setHoveredStrip(number), onBlur: () => setHoveredStrip(null),
  } : {};
  const displayLabels = labels.size ? labels : pieceLabels(plan, t);
  const widthTop = numeric(wall.width_top);
  const widthMiddle = numeric(wall.width_middle);
  const widthBottom = numeric(wall.width_bottom);
  const heightLeft = numeric(wall.height_left);
  const heightMiddle = numeric(wall.height_middle);
  const heightRight = numeric(wall.height_right);
  const width = Math.max(widthTop, widthMiddle, widthBottom);
  const height = Math.max(heightLeft, heightMiddle, heightRight);
  const isSloped = wall.profile === 'sloped';
  const lowerLeft = isSloped ? numeric(wall.lower_left) : 0;
  const lowerRight = isSloped ? numeric(wall.lower_right) : 0;
  const isDetailed = widthTop !== widthMiddle || widthMiddle !== widthBottom || heightLeft !== heightMiddle || heightMiddle !== heightRight;
  const segments = (plan?.strips || []).flatMap((strip) => {
    const all = segmentsOf(strip);
    return all.map((segment, position) => ({
      ...segment,
      number: strip.number,
      link: all.length > 1 ? { colour: linkColour(strip.number), before: all[position - 1] ? wallNames[all[position - 1].wall_index] : null, after: all[position + 1] ? wallNames[all[position + 1].wall_index] : null } : null,
    })).filter((segment) => segment.wall_index === wallIndex);
  });
  const wrapOut = (plan?.strips || []).find((strip) => strip.return_overlap > 0 && strip.segments?.[strip.segments.length - 1]?.wall_index === wallIndex);
  const wrapIn = (plan?.strips || []).find((strip) => strip.return_overlap > 0 && strip.return_wall_index === wallIndex);
  const scaleX = (value) => 60 + (value / width) * 600;
  const scaleY = (value) => 290 - (value / height) * 240;
  // Details can move into the key, but the drawing must always identify strips.
  const useStripKey = segments.some((segment) => scaleX(segment.x_end) - scaleX(segment.x_start) < 88);
  const identifiers = segments.flatMap(segment => {
    const text = stripLabel(t, segment.number);
    const pieces = (plan.pieces || []).filter(piece => piece.strip_number === segment.number && isOnWall(piece, wallIndex));
    const split = pieces.some(piece => displayLabels.get(piece.id) !== text);
    return [
      { key: segment.number, text, segment, split },
      ...(split ? pieces.map(piece => ({ key: `piece-${piece.id}`, text: displayLabels.get(piece.id) || piece.id, segment, piece })) : []),
    ];
  });
  const calloutRows = [];
  const stripLabels = new Map(identifiers.map(identifier => {
    const { text, segment } = identifier;
    const left = scaleX(segment.x_start), right = scaleX(segment.x_end);
    const center = (left + right) / 2;
    const labelWidth = text.length * 9 + 12;
    const pieceFits = !identifier.piece || Math.abs(scaleY(identifier.piece.y_end) - scaleY(identifier.piece.y_start)) >= 24;
    if (!identifier.split && pieceFits && right - left >= labelWidth) return [identifier.key, { text, x: center }];
    const x = Math.max(60 + labelWidth / 2, Math.min(660 - labelWidth / 2, center));
    let row = calloutRows.findIndex(end => end + 8 <= x - labelWidth / 2);
    if (row < 0) row = calloutRows.length;
    calloutRows[row] = x + labelWidth / 2;
    return [identifier.key, { text, x, y: 324 + row * 24 }];
  }));
  const dimensionY = calloutRows.length ? 350 + (calloutRows.length - 1) * 24 : 316;
  const directionY = dimensionY + 44;
  const hasOpenings = !!wall.cutouts?.length;
  const svgHeight = Math.max(390, directionY + (hasOpenings ? 40 : 20));
  const outlinePath = isSloped
    ? `M ${scaleX(0)} ${scaleY(lowerLeft)} L ${scaleX(widthTop)} ${scaleY(lowerRight)} L ${scaleX(widthTop)} ${scaleY(heightRight)} L ${scaleX(0)} ${scaleY(heightLeft)} Z`
    : `M ${scaleX(0)} ${scaleY(0)} L ${scaleX(widthBottom)} ${scaleY(0)} L ${scaleX(widthMiddle)} ${scaleY(heightMiddle / 2)} L ${scaleX(widthTop)} ${scaleY(heightRight)} L ${scaleX(0)} ${scaleY(heightLeft)} Z`;
  const clipId = `${idPrefix}wall-outline-${wallIndex}`;
  const arrowId = `${idPrefix}wall-arrow-${wallIndex}`;
  return <div className="wallpaper-elevation" ref={elevation}><div className="wallpaper-elevation-scroll" {...(interactive ? { role: 'region', tabIndex: 0, 'aria-label': t('wallpaperUi.elevationAria', { name: wall.name }) } : {})}><svg viewBox={`0 0 720 ${svgHeight}`} className="wallpaper-wall-drawing" role={interactive ? 'group' : 'img'} aria-label={t('wallpaperUi.elevationAria', { name: wall.name })}>
    <defs><marker id={arrowId} markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M6 0L0 3L6 6" fill="none" stroke="var(--ink-3)" /></marker><clipPath id={clipId}><path d={outlinePath} /></clipPath></defs>
    <path d={outlinePath} fill="var(--ground-2)" stroke="var(--ink)" strokeWidth="2" />
    {segments.map((segment) => {
      const { link } = segment;
      const left = scaleX(segment.x_start);
      const right = scaleX(segment.x_end);
      return <g key={`${segment.number}-${segment.x_start}`} data-strip={segment.number} className={`wallpaper-strip${activeStrip === segment.number ? ' is-highlighted' : ''}`} {...stripInteraction(segment.number)}>
        {interactive && <rect className="wallpaper-strip-hit" x={left} y="0" width={right - left} height="390" clipPath={`url(#${clipId})`} />}
        {link && <rect x={left} y="0" width={right - left} height="390" fill={link.colour} opacity="0.18" clipPath={`url(#${clipId})`} />}
        <line x1={right} x2={right} y1="50" y2="290" stroke={link ? link.colour : 'var(--accent)'} strokeWidth={link ? 2 : 1} strokeDasharray="5 4" clipPath={`url(#${clipId})`} />
        {link?.after && <g><line x1={right} x2={right} y1="0" y2="390" stroke={link.colour} strokeWidth="6" clipPath={`url(#${clipId})`} /><text x={right} y="36" textAnchor="end" className="wallpaper-svg-small" style={{ fill: link.colour, fontWeight: 700 }}>{t('wallpaperUi.stripContinuesOn', { strip: stripLabel(t, segment.number), wall: link.after })}</text></g>}
        {link?.before && <g><line x1={left} x2={left} y1="0" y2="390" stroke={link.colour} strokeWidth="6" clipPath={`url(#${clipId})`} /><text x={left} y="36" textAnchor="start" className="wallpaper-svg-small" style={{ fill: link.colour, fontWeight: 700 }}>{t('wallpaperUi.stripFrom', { strip: stripLabel(t, segment.number), wall: link.before })}</text></g>}
      </g>;
    })}
    {!isSloped && (plan?.pieces || []).filter((piece) => isOnWall(piece, wallIndex) && piece.y_end - piece.y_start < height - 1).map((piece) => {
      const segment = segments.find((item) => item.number === piece.strip_number);
      if (!segment) return null;
      const top = scaleY(piece.y_end);
      const bottom = scaleY(piece.y_start);
      return <g key={piece.id} data-testid="partial-piece"><rect x={scaleX(segment.x_start)} y={top} width={scaleX(segment.x_end) - scaleX(segment.x_start)} height={bottom - top} fill="var(--accent)" opacity="0.28" stroke="var(--accent)" strokeWidth="1.5" />{!useStripKey && <text x={(scaleX(segment.x_start) + scaleX(segment.x_end)) / 2} y={(top + bottom) / 2} textAnchor="middle" dominantBaseline="central" className="wallpaper-svg-small" style={{ fill: 'var(--accent)', fontWeight: 700 }}>{t('wallpaperUi.partialPiece', { height: Math.round(piece.y_end - piece.y_start) })}</text>}</g>;
    })}
    {wrapIn && <g data-testid="corner-overlap-in"><rect x={scaleX(0)} y="0" width={Math.max(6, (wrapIn.return_overlap / width) * 600)} height="390" fill="var(--accent)" opacity="0.3" clipPath={`url(#${clipId})`} /><text x={scaleX(0)} y="22" textAnchor="start" className="wallpaper-svg-small" style={{ fill: 'var(--accent)', fontWeight: 700 }}>{t('wallpaperUi.coversWrapped', { mm: Math.round(wrapIn.return_overlap), wall: wallNames[wrapIn.segments[wrapIn.segments.length - 1].wall_index], strip: stripLabel(t, wrapIn.number) })}</text></g>}
    {wrapOut && <g data-testid="corner-overlap-out"><rect x={scaleX(width)} y={scaleY(isSloped ? heightRight : height)} width={Math.max(6, (wrapOut.return_overlap / width) * 600)} height={scaleY(isSloped ? lowerRight : 0) - scaleY(isSloped ? heightRight : height)} fill="var(--accent)" opacity="0.55" /><text x={scaleX(width)} y="22" textAnchor="end" className="wallpaper-svg-small" style={{ fill: 'var(--accent)', fontWeight: 700 }}>{t('wallpaperUi.wrapsOnto', { strip: stripLabel(t, wrapOut.number), mm: Math.round(wrapOut.return_overlap), wall: wallNames[wrapOut.return_wall_index] })}</text></g>}
    {wall.cutouts?.map((cutout, index) => {
      const x = scaleX(numeric(cutout.x));
      const lowerAtCutout = isSloped ? lowerLeft + (lowerRight - lowerLeft) * numeric(cutout.x) / width : 0;
      const y = scaleY(lowerAtCutout + numeric(cutout.y) + numeric(cutout.height));
      const cutoutWidth = (numeric(cutout.width) / width) * 600;
      const cutoutHeight = (numeric(cutout.height) / height) * 240;
      const label = cutout.label || (KIND_KEYS[cutout.kind] ? t(KIND_KEYS[cutout.kind]).toLowerCase() : cutout.kind.replace('_', ' '));
      const lines = [label, `${numeric(cutout.width)} × ${numeric(cutout.height)} mm`, t('wallpaperUi.cutoutPosition', { x: numeric(cutout.x), ref: isSloped ? t('wallpaperUi.refLowerEdge') : t('wallpaperUi.refFloor'), y: numeric(cutout.y) })];
      // A box too small for its three lines gets them beside it, on the side with room, with a halo to stay legible.
      const small = cutoutWidth < 140 || cutoutHeight < 50;
      const leftSide = x + cutoutWidth + 190 > 720;
      const textX = small ? (leftSide ? x - 6 : x + cutoutWidth + 6) : x + cutoutWidth / 2;
      const anchor = small ? (leftSide ? 'end' : 'start') : 'middle';
      const textY = y + cutoutHeight / 2 - 10;
      return <g key={index}><rect x={x} y={y} width={cutoutWidth} height={cutoutHeight} fill="var(--card)" stroke="var(--ink)" />{lines.map((line, row) => <text key={row} x={textX} y={textY + row * 15} textAnchor={anchor} className="wallpaper-svg-small" style={small ? { paintOrder: 'stroke', stroke: 'var(--ground-2)', strokeWidth: 4 } : undefined}>{line}</text>)}</g>;
    })}
    {identifiers.map(identifier => {
      const { segment, piece } = identifier;
      const label = stripLabels.get(identifier.key);
      const center = (scaleX(segment.x_start) + scaleX(segment.x_end)) / 2;
      const pieces = (plan.pieces || []).filter(piece => piece.strip_number === segment.number && isOnWall(piece, wallIndex));
      const largest = pieces.reduce((best, piece) => !best || piece.y_end - piece.y_start > best.y_end - best.y_start ? piece : best, null);
      const sourceY = scaleY(piece ? (piece.y_start + piece.y_end) / 2 : segment.bottom_height ?? 0);
      const y = label.y ?? scaleY(piece ? (piece.y_start + piece.y_end) / 2 : largest ? (largest.y_start + largest.y_end) / 2 : ((segment.top_height ?? height) + (segment.bottom_height ?? 0)) / 2);
      return <g key={`strip-label-${identifier.key}`} className={`wallpaper-strip-label${activeStrip === segment.number ? ' is-highlighted' : ''}`} pointerEvents="none">
        {label.y != null && <path data-testid="strip-label-leader" d={`M ${center} ${sourceY} L ${center} ${label.y - 16} L ${label.x} ${label.y - 16} L ${label.x} ${label.y - 6}`} fill="none" stroke="var(--ink-3)" />}
        <text data-testid={piece ? 'piece-id' : 'strip-id'} data-strip={segment.number} x={label.x} y={y} textAnchor="middle" dominantBaseline="middle" className="wallpaper-strip-id" style={{ fill: 'var(--ink)', paintOrder: 'stroke', stroke: label.y == null ? 'var(--ground-2)' : 'var(--card)', strokeWidth: 4, fontWeight: 700 }}>{label.text}</text>
      </g>;
    })}
    <line x1="60" y1={dimensionY} x2={scaleX(widthBottom)} y2={dimensionY} stroke="var(--ink-3)" markerStart={`url(#${arrowId})`} markerEnd={`url(#${arrowId})`} /><text x={(60 + scaleX(widthBottom)) / 2} y={dimensionY - 5} textAnchor="middle" className="wallpaper-svg-small">{isDetailed ? t('wallpaperUi.widthNearFloor', { mm: Math.round(widthBottom) }) : t('wallpaperUi.wallWidthDim', { mm: Math.round(width) })}</text>
    <line x1="35" y1={scaleY(0)} x2="35" y2={scaleY(heightLeft)} stroke="var(--ink-3)" markerStart={`url(#${arrowId})`} markerEnd={`url(#${arrowId})`} /><text x="25" y={(scaleY(0) + scaleY(heightLeft)) / 2} textAnchor="middle" transform={`rotate(-90 25 ${(scaleY(0) + scaleY(heightLeft)) / 2})`} className="wallpaper-svg-small">{isDetailed ? t('wallpaperUi.heightAtLeft', { mm: Math.round(heightLeft) }) : t('wallpaperUi.wallHeightDim', { mm: Math.round(height) })}</text>
    <text x="60" y={directionY} className="wallpaper-svg-small">{t('wallpaperFlow.numberingDirection')}</text>
    {hasOpenings && <text x="60" y={directionY + 20} className="wallpaper-svg-small">{t('wallpaperUi.allOpeningsMeasured', { origin: isSloped ? t('wallpaperUi.originLocalLower') : t('wallpaperUi.originBottomLeft') })}</text>}
  </svg></div>
  {interactive && <p className="wallpaper-scroll-hint synthetic">{t('wallpaperFlow.scrollDrawing')}</p>}
  <div className="wallpaper-strip-key-head" aria-hidden="true"><span>{t('wallpaperUi.colStrip')}</span><span>{t('wallpaperUi.colWidth')}</span><span>{t('wallpaperFlow.heightPieces')}</span></div>
  <ol className="wallpaper-strip-key" data-testid="wallpaper-strip-key" aria-label={t('wallpaperUi.stripKey')}>
    {segments.map((segment) => {
      const pieces = (plan?.pieces || []).filter((piece) => piece.strip_number === segment.number && isOnWall(piece, wallIndex));
      const details = <><b>{stripLabel(t, segment.number)}</b><span><span className="sr-only">{t('wallpaperUi.colWidth')}: </span>{Math.round(segment.x_end - segment.x_start)} mm</span>
        <span>{pieces.length === 1 ? <><span className="sr-only">{t('wallpaperFlow.finishedHeight')}: </span>{Math.round(pieces[0].y_end - pieces[0].y_start)} mm</>
          : pieces.length > 1 ? <><span className="sr-only">{t('wallpaperUi.summaryPieces')}: </span>{pieces.map(piece => `${displayLabels.get(piece.id) || piece.id} (${Math.round(piece.y_end - piece.y_start)} mm)`).join(', ')}</> : '—'}</span></>;
      return <li key={`${segment.number}-${segment.x_start}`} className={activeStrip === segment.number ? 'is-highlighted' : ''}>
        {interactive ? <button type="button" className="wallpaper-strip-key-item" aria-pressed={selectedStrip === segment.number} onClick={() => selectFromKey(segment.number)} onMouseEnter={() => setHoveredStrip(segment.number)} onMouseLeave={() => setHoveredStrip(null)} onFocus={() => setHoveredStrip(segment.number)} onBlur={() => setHoveredStrip(null)}>{details}</button> : <div className="wallpaper-strip-key-item">{details}</div>}
      </li>;
    })}
  </ol></div>;
};

export const RollDiagram = ({ roll, rollLength, pieces, wallIndex, labels = new Map() }) => {
  const { t } = useTranslation();
  return <svg viewBox="0 0 720 130" className="wallpaper-roll-diagram" style={{ width: '100%', maxWidth: '720px', margin: '12px 0' }} role="img" aria-label={t('wallpaperUi.rollAria', { number: roll.number })}>
  <rect x="35" y="36" width="650" height="54" fill="var(--ground-2)" stroke="var(--ink)" />
  {roll.cuts.filter((cut) => wallIndex == null || isOnWall(pieces.find((piece) => piece.id === cut.piece_id) || {}, wallIndex)).map((cut) => { const gapStart = 35 + ((cut.start - cut.alignment_gap) / rollLength) * 650; const x = 35 + (cut.start / rollLength) * 650; const width = ((cut.end - cut.start) / rollLength) * 650; return <g key={cut.piece_id}>{cut.alignment_gap > 0 && <rect x={gapStart} y="36" width={(cut.alignment_gap / rollLength) * 650} height="54" fill="var(--accent-bg)" stroke="var(--accent)" strokeDasharray="3 2" />}<rect x={x} y="36" width={width} height="54" fill="var(--card)" stroke="var(--ink)" /><text x={x + width / 2} y="68" textAnchor="middle" className="wallpaper-svg-small">{labels.get(cut.piece_id) || cut.piece_id}</text></g>; })}
  <text x="35" y="116" className="wallpaper-svg-small">{t('wallpaperUi.gapNote')}</text>
</svg>;
};

const sameWidth = (widths) => widths.every((width) => width === widths[0]);

/* How the start was chosen, then the starts that were tried. Plans saved before
   the start style existed have no `start` summary or tags, so every field is optional. */
const StartOptions = ({ plan, onChoose, t, busy, recommendedWidths }) => {
  const start = plan.start;
  const candidates = plan.start_candidates || [];
  if (!start && candidates.length <= 1) return null;
  const minimum = plan.corner_quality?.minimum ?? 100;
  const fullRuns = start?.full_width_runs ?? 0;
  const summary = !start ? null
    : start.asked_for ? t('wallpaperUi.startAsked')
      : start.style === 'even' ? t('wallpaperUi.startEven')
        : start.style === 'full_left' ? t('wallpaperFlow.startLeftHelp')
          : start.style === 'full_right' ? t('wallpaperFlow.startRightHelp')
        : fullRuns === start.runs ? t('wallpaperUi.startAllFull')
          : fullRuns > 0 ? t('wallpaperUi.startPartly', { full: fullRuns, runs: start.runs })
            : t('wallpaperUi.startNone');
  const reasons = start && !start.asked_for && start.style === 'recommended'
    ? (start.fallback || []).map((item) => ({ key: `${item.wall}-${item.reason}`, text: t(item.reason === 'saves_material' ? 'wallpaperUi.startFallbackSaves' : 'wallpaperUi.startFallbackNarrow', { wall: item.wall, min: minimum }) }))
    : [];
  return <div data-testid="start-options" style={{ marginTop: '20px' }}>
    {summary && <p className="synthetic" data-testid="start-summary">{summary}</p>}
    {reasons.map((reason) => <p className="synthetic" key={reason.key}>{reason.text}</p>)}
    {start?.rolls_saved_elsewhere > 0 && <p className="synthetic" data-testid="start-saves-rolls">{t('wallpaperUi.startSavesRolls', { count: start.rolls_saved_elsewhere })}</p>}
    {start?.full_width_extra_rolls > 0 && <p className="synthetic" data-testid="start-extra-rolls">{t('wallpaperUi.startExtraRolls', { count: start.full_width_extra_rolls })}</p>}
    {candidates.length > 1 && <>
      <p className="synthetic">{t('wallpaperUi.startTried', { widths: candidates.length })}</p>
      <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('wallpaperFlow.compareStarts')}><table className="cat-table wallpaper-starts-table">
        <thead><tr><th>{t('wallpaperFlow.start')}</th><th>{t('wallpaperFlow.rollsNeeded')}</th><th>{t('wallpaperFlow.narrowestStrip')}</th><th>{t('wallpaperFlow.lengthwiseCuts')}</th><th><span className="sr-only">{t('common.actions')}</span></th></tr></thead>
        <tbody>{candidates.slice(0, 5).map((candidate, position) => {
        const widths = candidate.first_strip_widths;
        const uniform = sameWidth(widths);
        const allFull = candidate.runs != null && candidate.full_width_runs === candidate.runs;
        const label = allFull ? t('wallpaperUi.startFullWidthLabel')
          : uniform ? t('wallpaperUi.firstStripWidth', { mm: Math.round(widths[0]) })
            : t('wallpaperUi.startMixedLabel', { full: candidate.full_width_runs, runs: candidate.runs });
        const mm = Math.round(candidate.narrowest_strip);
        const detail = candidate.cut_strips == null
          ? t('wallpaperUi.startDetail', { rolls: candidate.rolls_needed, mm })
          : t('wallpaperUi.startDetailCuts', { rolls: candidate.rolls_needed, mm, cuts: candidate.cut_strips === 0 ? t('wallpaperUi.startNoCuts') : t('wallpaperUi.startCuts', { count: candidate.cut_strips }) });
        const tags = (candidate.tags || []).map((tag) => t(`wallpaperUi.tag.${tag}`));
        return <tr key={widths.join('-')}>
          <th scope="row">{label}
            <span className="sr-only">{detail}</span>
            {widths.join('-') === recommendedWidths && <span className="synthetic" style={{ display: 'block' }}>{t('tileResultUi.recommended')}</span>}
            {!candidate.feasible && <span className="text-danger synthetic">{t('wallpaperUi.needsAttention')}</span>}
            {tags.length > 0 && <span className="synthetic" style={{ display: 'block' }}>{tags.join(' · ')}</span>}
          </th>
          <td>{candidate.rolls_needed}</td><td>{mm} mm</td><td>{candidate.cut_strips ?? '—'}</td>
          <td>{position === 0 ? <b>{t('wallpaperUi.chosen')}</b> : uniform && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onChoose(candidate)}>{t('wallpaperUi.use')}</button>}</td>
        </tr>;
      })}</tbody></table></div>
    </>}
  </div>;
};

const text = (value) => (value == null ? '' : String(value));
const restoreWalls = (walls) => walls.map((wall) => ({
  ...wall,
  ...Object.fromEntries(['width_top', 'width_middle', 'width_bottom', 'height_left', 'height_middle', 'height_right', 'lower_left', 'lower_right'].filter((key) => wall[key] != null).map((key) => [key, text(wall[key])])),
  detailedMeasurements: wall.width_top !== wall.width_middle || wall.width_middle !== wall.width_bottom || wall.height_left !== wall.height_middle || wall.height_middle !== wall.height_right,
  confirmed: true,
  cutouts: (wall.cutouts || []).map((cutout) => ({ ...cutout, x: text(cutout.x), y: text(cutout.y), width: text(cutout.width), height: text(cutout.height) })),
}));

const WallpaperOptimizer = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const accountContext = useAccountContext();
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [wallpaper, setWallpaper] = useState({ name: '', manufacturer: '', roll_width: '530', roll_length: '10050', repeat: '0', match: 'straight', price_per_roll: '' });
  const [walls, setWalls] = useState(() => [initialWall(t)]);
  const [corners, setCorners] = useState([]);
  const [closed, setClosed] = useState(false);
  const [patterned, setPatterned] = useState(false);
  const [plan, setPlan] = useState(null);
  const [calculating, setCalculating] = useState(false);
  const inputRevision = useRef(0);
  const calculationRequest = useRef(null);
  const [error, setError] = useState('');
  const [projectName, setProjectName] = useState('');
  const [saved, setSaved] = useState(null);
  const [saving, setSaving] = useState(false);
  const saveRequest = useRef(null);
  const [projectsStatus, setProjectsStatus] = useState('loading');
  const [projectLoadAttempt, setProjectLoadAttempt] = useState(0);
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [libraryWarning, setLibraryWarning] = useState(false);
  const [updateConfirmOpen, setUpdateConfirmOpen] = useState(false);
  const saveHeading = useRef(null), saveErrorHeading = useRef(null), calculationErrorHeading = useRef(null);
  const owner = user?.id ?? user?.email ?? null;
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  useLayoutEffect(() => {
    saveRequest.current = null;
    setSaving(false);
    return () => { saveRequest.current = null; inputRevision.current += 1; };
  }, [owner]);
  useLayoutEffect(() => {
    if (saveError) focusDestination(saveErrorHeading.current);
    else if (saved) focusDestination(saveHeading.current);
  }, [saveError, saved]);
  useEffect(() => { if (error) focusDestination(calculationErrorHeading.current); }, [error]);
  const [projectGroups, setProjectGroups] = useState([]);
  const { groupId: projectGroupId, setGroupId: setProjectGroupId, newName: newProjectName, setNewName: setNewProjectName, resolve: resolveProject } = useProjectChoice({
    groups: projectGroups,
    onCreated: (group) => setProjectGroups((current) => [group, ...current]),
    fallbackName: projectName,
  });
  const [cornerOverlap, setCornerOverlap] = useState('15');
  // One wall card is open at a time; the others show their summary.
  const [openWall, setOpenWall] = useState(0);
  const [openCorners, setOpenCorners] = useState(() => new Set());
  const [detailsTried, setDetailsTried] = useState(false);
  const [roomTried, setRoomTried] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [startsOpen, setStartsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedWall, setSelectedWall] = useState(0);
  const [recommendedWidths, setRecommendedWidths] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(isDesktop);
  // Account defaults (Defaults tab): spare margin, currency and VAT basis.
  const [spareMargin, setSpareMargin] = useState('10');
  const spareMarginRef = useRef(spareMargin);
  spareMarginRef.current = spareMargin;
  const [pricing, setPricing] = useState({ currency: 'SEK', vatRate: 25, pricesIncludeVat: true });
  const [startChoice, setStartChoice] = useState(null);
  const [startStyle, setStartStyle] = useState('recommended');
  const [editingId, setEditingId] = useState(null);
  const loadedFromProject = useRef(false);
  const retirePlan = () => {
    inputRevision.current += 1;
    saveRequest.current = null;
    setSaving(false);
    setPlan(null);
    setSaved(null);
    setSaveError(null);
    setLibraryWarning(false);
    setStartChoice(null);
    setError('');
    setCalculating(false);
    setStep((current) => Math.min(current, 1));
  };
  const setField = (setter) => (value) => { retirePlan(); setter(value); };
  useEffect(() => {
    let current = true;
    if (!user) { setProjectsStatus('ready'); return; }
    setProjectsStatus('loading');
    getProjectGroups().then(groups => {
      if (current) { setProjectGroups(groups); setProjectsStatus('ready'); }
    }).catch(() => { if (current) setProjectsStatus('error'); });
    return () => { current = false; };
  }, [owner, projectLoadAttempt]);
  useEffect(() => {
    if (!user) return;
    getUserSettings().then((settings) => {
      if (loadedFromProject.current) return;
      const margin = text(settings.spare_margin_percent ?? 10);
      if (margin !== spareMarginRef.current) retirePlan();
      setSpareMargin(margin);
      setPricing({ currency: settings.default_currency || 'SEK', vatRate: settings.default_vat_rate ?? 25, pricesIncludeVat: settings.default_prices_include_vat ?? true });
    }).catch(() => {});
  }, [user]);
  // "Modify" on a saved plan opens /wallpaper?edit=<id>.
  useEffect(() => {
    const editId = new URLSearchParams(location.search).get('edit');
    if (!user || !editId) return;
    getWallpaperProjects().then((projects) => {
      const project = projects.find((item) => String(item.id) === editId);
      if (!project) return;
      const { currency, vat_rate: vatRate, prices_include_vat: includesVat, ...spec } = project.wallpaper_data || {};
      const options = project.options_data || {};
      retirePlan();
      loadedFromProject.current = true;
      setWallpaper({ ...spec, roll_width: text(spec.roll_width), roll_length: text(spec.roll_length), repeat: text(spec.repeat ?? 0), match: spec.match || 'straight', price_per_roll: text(spec.price_per_roll) });
      setPatterned(Number(spec.repeat) > 0);
      setWalls(restoreWalls(project.room_data.walls));
      setOpenWall(project.room_data.walls.length === 1 ? 0 : null);
      setCorners((project.room_data.corners || []).map((corner) => ({ ...corner, confirmed_continuation: corner.confirmed_continuation || '' })));
      setClosed(!!project.room_data.closed);
      setCornerOverlap(text(options.corner_overlap ?? 15));
      setSpareMargin(text(options.spare_margin ?? 10));
      setStartChoice(options.start || null);
      // Plans saved before the start style existed were laid out with even pieces.
      setStartStyle(options.start_style || 'even');
      setPricing({ currency: currency || 'SEK', vatRate: vatRate ?? 25, pricesIncludeVat: includesVat ?? true });
      setPlan(project.plan_result);
      setSelectedWall(Math.max(0, project.room_data.walls.findIndex(wall => !wall.skip)));
      setProjectName(project.name);
      setProjectGroupId(project.project_group_id ? String(project.project_group_id) : '');
      setEditingId(project.id);
      setStep(project.plan_result ? 2 : 1);
      navigate(location.pathname, { replace: true });
    }).catch(() => {});
  }, [user, location.pathname, location.search, navigate]);
  const updateWall = (index, field, value) => setField(setWalls)(walls.map((wall, i) => i === index ? withDerivedMiddle({ ...wall, [field]: value }) : wall));
  const updateWallDimension = (index, dimension, value) => setField(setWalls)(walls.map((wall, current) => {
    if (current !== index) return wall;
    const fields = dimension === 'width'
      ? ['width_top', 'width_middle', 'width_bottom']
      : ['height_left', 'height_middle', 'height_right'];
    return { ...wall, ...Object.fromEntries(fields.map((field) => [field, value])) };
  }));
  const toggleOpenWall = (index, open) => setField(setWalls)(walls.map((wall, i) => i !== index ? wall : open ? { ...wall, skip: true, profile: 'rectangle', cutouts: [], height_left: '2400', height_middle: '2400', height_right: '2400' } : { ...wall, skip: false }));
  const updateCutout = (wallIndex, cutoutIndex, field, value) => setField(setWalls)(walls.map((wall, index) => index !== wallIndex ? wall : { ...wall, cutouts: wall.cutouts.map((cutout, current) => {
    if (current !== cutoutIndex) return cutout;
    return field === 'kind' ? changeCutoutKind(cutout, value) : { ...cutout, [field]: value };
  }) }));
  const removeCutout = (wallIndex, cutoutIndex) => setField(setWalls)(walls.map((wall, index) => index !== wallIndex ? wall : { ...wall, cutouts: wall.cutouts.filter((_, current) => current !== cutoutIndex) }));
  const addWall = () => {
    retirePlan();
    setWalls([...walls, { ...initialWall(t), name: wallLetter(walls.length, t) }]);
    setOpenWall(walls.length);
    setCorners(closed ? [...corners.slice(0, -1), initialCorner(), corners[corners.length - 1]] : [...corners, initialCorner()]);
  };
  const loadExample = () => {
    retirePlan();
    const widths = [3000, 2400, 3000, 2400];
    setWalls(widths.map((width, index) => ({
      ...initialWall(t), name: wallLetter(index, t),
      width_top: String(width), width_middle: String(width), width_bottom: String(width),
      height_left: '2400', height_middle: '2400', height_right: '2400', cutouts: [],
    })));
    setCorners(widths.map(initialCorner));
    setClosed(true);
    setOpenWall(0);
    setOpenCorners(new Set());
    setRoomTried(false);
  };
  const changeShape = (index, profile) => setField(setWalls)(walls.map((wall, current) => {
    if (current !== index) return wall;
    return profile === 'rectangle'
      ? { ...wall, profile, height_middle: wall.height_left, height_right: wall.height_left, lower_left: '0', lower_right: '0' }
      : withDerivedMiddle({ ...wall, profile, lower_left: wall.lower_left ?? '0', lower_right: wall.lower_right ?? '0' });
  }));
  const toggleClosed = (value) => {
    retirePlan();
    setClosed(value);
    setCorners(value ? [...corners, initialCorner()] : corners.slice(0, -1));
    setError('');
  };
  const removeWall = (wallIndex) => {
    if (walls.length === 1) return;
    retirePlan();
    setWalls(walls.filter((_, index) => index !== wallIndex));
    setOpenWall(null);
    setOpenCorners(new Set());
    // Removing a wall reopens a closed room, so the user re-confirms the closing corner.
    const openCorners = closed ? corners.slice(0, -1) : corners;
    setClosed(false);
    if (wallIndex === 0) {
      setCorners(openCorners.slice(1));
    } else if (wallIndex === walls.length - 1) {
      setCorners(openCorners.slice(0, -1));
    } else {
      setCorners([
        ...openCorners.slice(0, wallIndex - 1),
        initialCorner(),
        ...openCorners.slice(wallIndex + 1),
      ]);
    }
    setError('');
  };
  const updateCorner = (index, update) => {
    retirePlan();
    setCorners(corners.map((corner, current) => current === index ? { ...corner, ...update } : corner));
    setError('');
  };
  // Corners beside an open wall have no paper to join, so they need no hanging decision.
  const needsDecision = (index) => {
    const corner = corners[index];
    return corner.kind !== 'none' && !corner.confirmed_continuation && !walls[index].skip && !walls[(index + 1) % walls.length].skip;
  };
  const payload = useMemo(() => ({
    wallpaper: { ...wallpaper, roll_width: numeric(wallpaper.roll_width), roll_length: numeric(wallpaper.roll_length), repeat: patterned ? numeric(wallpaper.repeat) : 0, match: patterned ? wallpaper.match : null, price_per_roll: isBlank(wallpaper.price_per_roll) ? null : Number(wallpaper.price_per_roll) },
    room: { walls: walls.map(({ cutouts = [], detailedMeasurements: _detailedMeasurements, lower_left: lowerLeft, lower_right: lowerRight, ...wall }) => ({ ...wall, ...(wall.profile === 'sloped' ? { lower_left: numeric(lowerLeft), lower_right: numeric(lowerRight) } : {}), ...Object.fromEntries(Object.entries(wall).map(([key, value]) => [key, key.startsWith('width_') || key.startsWith('height_') ? numeric(value) : value])), cutouts: cutouts.map((cutout) => ({ ...cutout, x: numeric(cutout.x), y: numeric(cutout.y), width: numeric(cutout.width), height: numeric(cutout.height) })) })), corners: corners.map((corner) => ({ ...corner, confirmed_continuation: corner.confirmed_continuation || null })), closed },
    allowances: { corner: numeric(cornerOverlap) },
    safety_margin_percent: Number(spareMargin),
    start_style: startStyle,
  }), [wallpaper, walls, corners, patterned, closed, cornerOverlap, spareMargin, startStyle]);
  const documentWallpaper = { ...payload.wallpaper, currency: pricing.currency, vat_rate: pricing.vatRate, prices_include_vat: pricing.pricesIncludeVat };
  const requestPlan = async (start = null) => {
    if (calculationRequest.current === inputRevision.current) return;
    const requestRevision = ++inputRevision.current;
    calculationRequest.current = requestRevision;
    setCalculating(true);
    setSaved(null);
    setError('');
    try {
      const result = await createWallpaperPlan(start ? { ...payload, start } : payload);
      if (requestRevision !== inputRevision.current) return;
      setStartChoice(start);
      setPlan(result);
      if (!start) {
        setSelectedWall(Math.max(0, walls.findIndex(wall => !wall.skip)));
        setStartsOpen(false);
        setRecommendedWidths(startStyle === 'recommended' ? result.start_candidates?.[0]?.first_strip_widths.join('-') : null);
      }
      setStep(2);
    } catch (err) {
      if (requestRevision !== inputRevision.current) return;
      setError(translateWallpaperMessage(err.message, t));
    } finally {
      if (requestRevision === inputRevision.current) {
        calculationRequest.current = null;
        setCalculating(false);
      }
    }
  };
  const makePlan = async () => {
    if (calculating) return;
    setRoomTried(true);
    if (detailsMissing.length || Object.values(detailsErrors).some(Boolean)) {
      setStep(0);
      setDetailsTried(true);
      if (detailsErrors['wallpaper-price']) setPricingOpen(true);
      focusSection('wallpaper-input');
      return;
    }
    if (blocker) { goTo(blocker); return; }
    const invalidMeasurements = issues.find((issue) => issue.hasErrors || issue.missing.length || issue.cutoutsMissing?.some((fields) => fields.length));
    if (detailsMeasurementError || invalidMeasurements) {
      setError(detailsMeasurementError || t('measurementUi.range', { min: 0, max: 100000 }));
      return;
    }
    const overlapError = overlapIssue(cornerOverlap, t);
    if (overlapError) {
      setError(overlapError);
      return;
    }
    if (walls.every((wall) => wall.skip)) {
      setError(t('wallpaperUi.errNeedWall'));
      return;
    }
    if (corners.some((corner, index) => needsDecision(index))) {
      setError(t('wallpaperUi.errConfirmCorners'));
      return;
    }
    const invalidWall = walls.filter((wall) => !wall.skip).find((wall) => {
      const width = Math.max(numeric(wall.width_top), numeric(wall.width_middle), numeric(wall.width_bottom));
      const height = Math.max(numeric(wall.height_left), numeric(wall.height_middle), numeric(wall.height_right));
      return (wall.cutouts || []).some((cutout) => numeric(cutout.x) < 0 || numeric(cutout.y) < 0 || numeric(cutout.width) <= 0 || numeric(cutout.height) <= 0 || numeric(cutout.x) + numeric(cutout.width) > width || numeric(cutout.y) + numeric(cutout.height) > height);
    });
    if (invalidWall) {
      setError(t('wallpaperUi.errOpeningsFit', { wall: invalidWall.name }));
      return;
    }
    setPlan(null);
    await requestPlan();
  };
  const chooseStart = async (candidate) => {
    const start = { wall_index: candidate.wall_index, first_strip_width: Math.round(candidate.first_strip_widths[0]) };
    await requestPlan(start);
  };
  const continueToRoom = () => {
    setError('');
    if (detailsMissing.length || Object.values(detailsErrors).some(Boolean)) {
      setDetailsTried(true);
      if (detailsErrors['wallpaper-price']) setPricingOpen(true);
      focusSection('wallpaper-input');
      return;
    }
    setDetailsTried(false);
    setStep(1);
  };
  const save = async () => {
    if (!plan || planBlocked || saveRequest.current || saved || projectsStatus !== 'ready') return;
    if (detailsMissing.length || Object.values(detailsErrors).some(Boolean) || blocker) {
      setStep(1);
      setRoomTried(true);
      if (blocker) goTo(blocker);
      return;
    }
    if (!projectName.trim()) { setSaveAttempted(true); focusSection('wallpaper-save'); return; }
    const request = { revision: inputRevision.current, owner };
    saveRequest.current = request;
    setSaving(true);
    setSaveError(null);
    const isCurrent = () => saveRequest.current === request
      && request.revision === inputRevision.current && request.owner === currentOwner.current;
    let stage = 'project';
    try {
      const projectGroup = await resolveProject({ isCurrent });
      if (!isCurrent()) return;
      stage = 'plan';
      const body = { name: projectName.trim(), project_group_id: projectGroup, wallpaper_data: documentWallpaper, room_data: payload.room, options_data: { corner_overlap: cornerOverlap, spare_margin: spareMargin, start: startChoice, start_style: startStyle }, plan_result: plan, ordered_rolls: plan.rolls_to_buy };
      const existingId = editingId;
      const result = existingId ? await updateWallpaperProject(existingId, body) : await saveWallpaperProject(body);
      if (!isCurrent()) return;
      setSaved(result);
      if (user && !isStaticMode()) {
        try { await saveWallpaper({ name: wallpaper.name, data: payload.wallpaper }); }
        catch { if (isCurrent()) setLibraryWarning(true); }
      }
    } catch (err) {
      if (isCurrent()) setSaveError({ stage, message: translateWallpaperMessage(err.message, t) });
    } finally {
      if (saveRequest.current === request) {
        saveRequest.current = null;
        setSaving(false);
      }
    }
  };
  const planInvalid = !!plan && !!plan.closure && !plan.closure.valid;
  const planBlocked = calculating || planInvalid;
  const nameError = saveAttempted && !projectName.trim() ? t('auditUi.nameRequired') : '';
  const handleSave = async event => {
    event.preventDefault();
    if (saveRequest.current || saved || projectsStatus !== 'ready') return;
    setSaveAttempted(true);
    setSaveError(null);
    if (!projectName.trim()) { focusSection('wallpaper-save'); return; }
    if (editingId) { setUpdateConfirmOpen(true); return; }
    await save();
  };
  const steps = [
    { label: t('common.wallpaperPlanner'), summary: wallpaper.name || t('wallpaperUi.chooseWallpaper'), locked: t('wallpaperUi.chooseWallpaper'), reachable: true },
    { label: t('wallpaperUi.stepRoom'), summary: t('wallpaperFlow.wallsEntered', { count: walls.filter(wall => { const issue = wallIssues(wall, t); return !issue.missing.length && !issue.hasErrors; }).length }), locked: t('wallpaperUi.measureRoom'), reachable: step >= 1 },
    { label: t('wallpaperUi.stepPlan'), summary: plan ? t(walls.some((wall) => wall.profile === 'sloped') ? 'wallpaperUi.rollsDraft' : 'wallpaperUi.rollsToBuy', { rolls: plan.rolls_to_buy }) : t('wallpaperUi.calcMaterial'), locked: t('wallpaperUi.createPlanLocked'), reachable: !!plan },
    { label: t('wallpaperUi.stepReview'), summary: plan ? t('wallpaperUi.piecesSummary', { pieces: plan.pieces.length }) : t('wallpaperUi.prepareCutSheets'), locked: t('wallpaperUi.choosePlanLocked'), reachable: !!plan && !planBlocked },
    { label: t('workflow.save'), summary: saved ? t('wallpaperUi.savedLocally') : t('wallpaperUi.keepProject'), locked: t('wallpaperUi.prepareCutSheets'), reachable: !!plan && !planBlocked },
  ];
  const hasSlopedWall = walls.some((wall) => wall.profile === 'sloped');
  // Walls that overlap or run into an earlier wall are an error on the later one.
  const { crossings, closesAfter } = wallCrossings(walls, corners, closed);
  const issues = walls.map((wall, index) => {
    const base = wallIssues(wall, t);
    const clashes = crossings.filter((crossing) => crossing.wall === index).map((crossing) => [
      t('wallpaperUi.errWallsCross', { wall: wall.name || wallLetter(index, t), other: walls[crossing.other].name || wallLetter(crossing.other, t) }),
      closesAfter != null && closesAfter < index ? t('wallpaperUi.roomClosesAfter', { wall: walls[closesAfter].name || wallLetter(closesAfter, t) }) : '',
    ].filter(Boolean).join(' '));
    return clashes.length ? { ...base, errors: [...base.errors, ...clashes], hasErrors: true } : base;
  });
  const overlapMessage = overlapIssue(cornerOverlap, t);

  // Step 01: required fields, in screen order, with the label used in the status.
  const unitless = (key) => splitUnit(t(key)).text;
  const rollMissing = [
    ['wallpaper-name', wallpaper.name, t('workflow.name')],
    ['wallpaper-manufacturer', wallpaper.manufacturer, t('wallpaperUi.manufacturer')],
    ['wallpaper-roll-width', wallpaper.roll_width, unitless('wallpaperUi.rollWidthMm')],
    ['wallpaper-roll-length', wallpaper.roll_length, unitless('wallpaperUi.rollLengthMm')],
    ['wallpaper-spare-margin', spareMargin, unitless('wallpaperUi.spareMarginPct')],
  ].filter(([, value]) => isBlank(value));
  const patternMissing = patterned && isBlank(wallpaper.repeat) ? [['wallpaper-repeat', '', unitless('wallpaperUi.repeatMm')]] : [];
  const detailsMissing = [...rollMissing, ...patternMissing];
  const detailsErrors = {
    'wallpaper-name': isBlank(wallpaper.name) ? t('wallpaperFlow.wallpaperNameRequired') : '',
    'wallpaper-manufacturer': isBlank(wallpaper.manufacturer) ? t('wallpaperFlow.manufacturerRequired') : '',
    'wallpaper-roll-width': millimetresError(wallpaper.roll_width, 1, 100000, t),
    'wallpaper-roll-length': millimetresError(wallpaper.roll_length, 1, 100000, t),
    'wallpaper-repeat': patterned ? millimetresError(wallpaper.repeat, 1, 100000, t) : '',
    'wallpaper-spare-margin': wallpaperNumberError(spareMargin, 0, 100, t),
    'wallpaper-price': wallpaperNumberError(wallpaper.price_per_roll, 0, 1000000, t, true),
  };
  const detailsMeasurementError = Object.entries(detailsErrors).find(([id, message]) => message && !['wallpaper-name', 'wallpaper-manufacturer'].includes(id))?.[1];
  const detailsValue = id => ({
    'wallpaper-name': wallpaper.name, 'wallpaper-manufacturer': wallpaper.manufacturer,
    'wallpaper-roll-width': wallpaper.roll_width, 'wallpaper-roll-length': wallpaper.roll_length,
    'wallpaper-spare-margin': spareMargin, 'wallpaper-price': wallpaper.price_per_roll, 'wallpaper-repeat': wallpaper.repeat,
  })[id];
  const detailError = id => detailsTried || !isBlank(detailsValue(id)) ? detailsErrors[id] : '';
  const detailsInput = (id, extra = '') => ({ id, className: `form-input ${extra}`.trim() });
  const wallErrors = (wall) => {
    const errors = wallFieldIssues(wall, t);
    return Object.fromEntries(Object.entries(errors).map(([field, error]) => [field, roomTried || !isBlank(wall[field]) ? error : '']));
  };

  // Step 02: what each wall still needs, and the first thing blocking the plan.
  const wallTitle = (index) => walls[index].name || wallLetter(index, t);
  const wallStates = walls.map((wall, index) => ({
    missing: [
      ...(isBlank(wall.name) ? [t('wallpaperUi.wallNameLabel')] : []),
      ...issues[index].missing.map((group) => unitless(group === 'Width' ? 'wallpaperUi.wallWidthMm' : 'wallpaperUi.wallHeightMm')),
      ...(wall.skip ? [] : (issues[index].cutoutsMissing || []).flatMap((fields, cutoutIndex) => fields.map((field) => `${t(KIND_KEYS[wall.cutouts[cutoutIndex].kind])}: ${unitless({ x: 'wallpaperUi.fromLeftEdge', y: wall.profile === 'sloped' ? 'wallpaperUi.fromLowerEdge' : 'wallpaperUi.fromFloor', width: 'wallpaperUi.widthMm', height: 'wallpaperUi.heightMm' }[field])}`))),
    ],
    hasErrors: issues[index].hasErrors,
  }));
  const wallsDone = wallStates.filter((state) => !state.missing.length && !state.hasErrors).length;
  const showRoomSettings = walls.length >= 3 || corners.length > 0;
  const settingsProblem = corners.length > 0 && !!overlapMessage;
  const cornerEnds = (index) => [wallTitle(index), wallTitle((index + 1) % walls.length)];
  const blocker = (() => {
    const missingAt = wallStates.findIndex((state) => state.missing.length);
    if (missingAt >= 0) return { wall: missingAt, name: wallTitle(missingAt), text: t('wallpaperUi.blockedMissing', { wall: wallTitle(missingAt), fields: wallStates[missingAt].missing.join(', ') }) };
    const errorAt = wallStates.findIndex((state) => state.hasErrors);
    if (errorAt >= 0) return { wall: errorAt, name: wallTitle(errorAt), text: t('wallpaperUi.blockedErrors', { wall: wallTitle(errorAt) }) };
    if (walls.every((wall) => wall.skip)) return { wall: 0, name: wallTitle(0), text: t('wallpaperUi.errNeedWall') };
    const cornerAt = corners.findIndex((corner, index) => needsDecision(index));
    if (cornerAt >= 0) {
      const [from, to] = cornerEnds(cornerAt);
      return { corner: cornerAt, name: `${from} → ${to}`, text: t('wallpaperUi.blockedCorner', { from, to }) };
    }
    if (settingsProblem) return { settings: true, name: t('wallpaperUi.roomSettings'), text: t('wallpaperUi.blockedOverlap') };
    return null;
  })();
  const goTo = (target) => {
    if (target.wall != null) setOpenWall(target.wall);
    if (target.corner != null) setOpenCorners((current) => new Set(current).add(target.corner));
    const id = target.wall != null ? `wall-card-${target.wall}` : target.corner != null ? `corner-${target.corner}` : 'room-settings';
    if (target.settings) setSettingsOpen(true);
    focusSection(id);
  };
  const toggleCorner = (index) => setOpenCorners((current) => {
    const next = new Set(current);
    if (next.has(index)) next.delete(index); else next.add(index);
    return next;
  });
  const wallSummary = (wall) => {
    if (isBlank(wall.width_top) || (!wall.skip && (isBlank(wall.height_left) || isBlank(wall.height_right)))) return t('wallpaperFlow.enterMeasurements');
    const width = isBlank(wall.width_top) ? '—' : wall.width_top;
    const size = wall.skip
      ? `${width} mm · ${t('wallpaperUi.noWallpaperShort')}`
      : wall.profile === 'sloped'
        ? `${width} mm · ${t('wallpaperUi.shapeSloped').toLowerCase()}`
        : `${width} × ${isBlank(wall.height_left) ? '—' : wall.height_left} mm`;
    const openings = wall.skip ? 0 : (wall.cutouts || []).length;
    return openings ? `${size} · ${t('wallpaperUi.openingCount', { count: openings })}` : size;
  };
  const cornerSummary = (corner, index) => {
    const name = corner.kind === 'outside' ? t('wallpaperUi.cornerOutside') : t('wallpaperUi.cornerInside');
    if (corner.kind === 'none') return t('wallpaperUi.cornerSeparate');
    if (walls[index].skip || walls[(index + 1) % walls.length].skip) return `${name} · ${t('wallpaperUi.cornerNoPaper')}`;
    if (needsDecision(index)) return `${name} · ${t('wallpaperUi.cornerDecisionNeeded')}`;
    const action = {
      overlap: t('wallpaperUi.cornerOverlapShort', { mm: cornerOverlap || 0 }),
      start_new: t('wallpaperUi.cornerNewStrip'),
      continue: corner.kind === 'outside' ? t('wallpaperUi.cornerWraps') : t('wallpaperUi.cornerContinues'),
    }[corner.confirmed_continuation];
    return `${name} · ${action}`;
  };
  return <CatalogPage>
    <PlanSteps steps={steps} current={step} onSelect={setStep} disabled={saving} compact />
    {calculating && <p role="status" className="synthetic">{t('workflow.solving')}</p>}
    {error && <div className="alert-danger" role="alert"><h2 ref={calculationErrorHeading} tabIndex={-1}>{t('wallpaperFlow.calculationFailed')}</h2><p>{error}</p></div>}
    {step === 0 && <section id="wallpaper-input" className="step-view planner-input wallpaper-input">
      <div className="step-head"><div>
        <h1 className="step-h1">{t('wallpaperUi.detailsTitle')}</h1>
        <p className="step-lede">{t('wallpaperUi.detailsLede')}</p>
        <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('formUi.requiredLegend')}</p>
      </div></div>
      <section className="sec-card" aria-labelledby="wallpaper-roll-title">
        <div className="sec-card-head"><span className="sec-card-text"><h2 id="wallpaper-roll-title" className="sec-card-title">{t('wallpaperUi.sectionRoll')}</h2></span><SectionStatus missing={rollMissing.map(([, , label]) => label)} error={rollMissing.length === 0 && ['wallpaper-roll-width', 'wallpaper-roll-length', 'wallpaper-spare-margin'].some(id => detailsErrors[id]) ? t('wallpaperUi.statusCheck') : null} /></div>
        <div className="sec-card-body">
          <div className="wallpaper-identity-grid">
          <FormField label={t('workflow.name')} required error={detailError('wallpaper-name')}><input {...detailsInput('wallpaper-name')} value={wallpaper.name} onChange={(event) => setField(setWallpaper)({ ...wallpaper, name: event.target.value })} /></FormField>
          <FormField label={t('wallpaperUi.manufacturer')} required error={detailError('wallpaper-manufacturer')}><input {...detailsInput('wallpaper-manufacturer')} value={wallpaper.manufacturer} onChange={(event) => setField(setWallpaper)({ ...wallpaper, manufacturer: event.target.value })} /></FormField>
          </div>
          <div className="wallpaper-measurements">
          <div className="wallpaper-dimension-pair">
          <FormField label={t('wallpaperUi.rollWidthMm')} required error={detailError('wallpaper-roll-width')}><input {...detailsInput('wallpaper-roll-width', 'dimension-input')} inputMode="numeric" value={wallpaper.roll_width} onChange={(event) => setField(setWallpaper)({ ...wallpaper, roll_width: event.target.value })} /></FormField>
          <FormField label={t('wallpaperUi.rollLengthMm')} required error={detailError('wallpaper-roll-length')}><input {...detailsInput('wallpaper-roll-length', 'dimension-input')} inputMode="numeric" value={wallpaper.roll_length} onChange={(event) => setField(setWallpaper)({ ...wallpaper, roll_length: event.target.value })} /></FormField>
          </div>
          <FormField label={t('wallpaperUi.spareMarginPct')} required error={detailError('wallpaper-spare-margin')} tip={t('wallpaperUi.spareMarginHelp')}><input {...detailsInput('wallpaper-spare-margin', 'dimension-input')} inputMode="decimal" value={spareMargin} onChange={(event) => setField(setSpareMargin)(event.target.value)} /></FormField>
          </div>
        </div>
      </section>
      <section className="sec-card" aria-labelledby="wallpaper-pattern-title">
        <div className="sec-card-head"><span className="sec-card-text"><h2 id="wallpaper-pattern-title" className="sec-card-title">{t('wallpaperFlow.patternHanging')}</h2></span><SectionStatus missing={patternMissing.map(([, , label]) => label)} error={patterned && !isBlank(wallpaper.repeat) && detailsErrors['wallpaper-repeat'] ? t('wallpaperUi.statusCheck') : null} /></div>
        <div className="sec-card-body">
          <label className="flex items-center gap-2" style={{ fontSize: '13.5px', fontWeight: 600 }}><input type="checkbox" checked={patterned} onChange={() => setField(setPatterned)(!patterned)} /> {t('wallpaperUi.hasRepeat')}</label>
          {patterned && <div className="wallpaper-measurements">
            <FormField label={t('wallpaperUi.repeatMm')} required error={detailError('wallpaper-repeat')}><input {...detailsInput('wallpaper-repeat', 'dimension-input')} inputMode="numeric" value={wallpaper.repeat} onChange={(event) => setField(setWallpaper)({ ...wallpaper, repeat: event.target.value })} /></FormField>
            <FormField label={t('wallpaperUi.match')} required><select className="form-select" value={wallpaper.match} onChange={(event) => setField(setWallpaper)({ ...wallpaper, match: event.target.value })}><option value="straight">{t('wallpaperUi.matchStraight')}</option><option value="half_drop">{t('wallpaperUi.matchHalfDrop')}</option></select></FormField>
          </div>}
          <div className="wallpaper-start-style">
          <FormField label={t('wallpaperUi.startStyleLabel')} required tip={t('wallpaperUi.startStyleHelp')}>
            <select id="wallpaper-start-style" className="form-select" value={startStyle} onChange={(event) => setField(setStartStyle)(event.target.value)}>
              <option value="recommended">{t('wallpaperUi.startStyleRecommended')}</option>
              <option value="even">{t('wallpaperUi.startStyleEven')}</option>
              <option value="full_left">{t('wallpaperFlow.startLeft')}</option>
              <option value="full_right">{t('wallpaperFlow.startRight')}</option>
            </select>
          </FormField>
          <p className="synthetic">{t(startStyle === 'full_left' ? 'wallpaperFlow.startLeftHelp' : startStyle === 'full_right' ? 'wallpaperFlow.startRightHelp' : startStyle === 'even' ? 'wallpaperFlow.startEvenHelp' : 'wallpaperFlow.startRecommendedHelp')}</p>
          </div>
        </div>
      </section>
      <div id="wallpaper-pricing"><Disclosure title={t('wallpaperFlow.rollPrice')} hint={isBlank(wallpaper.price_per_roll) ? t('wallpaperFlow.noPrice') : t('wallpaperUi.priceHelp', { currency: pricing.currency })} open={pricingOpen} onToggle={() => setPricingOpen(value => !value)}>
        <FormField label={t('wallpaperUi.pricePerRoll')} unit={pricing.currency} optional error={detailError('wallpaper-price')}><input {...detailsInput('wallpaper-price', 'dimension-input')} inputMode="decimal" value={wallpaper.price_per_roll} onChange={(event) => setField(setWallpaper)({ ...wallpaper, price_per_roll: event.target.value })} /></FormField>
        <p className="synthetic">{t(pricing.pricesIncludeVat ? 'ui.includingVat' : 'ui.excludingVat')} ({pricing.vatRate}%)</p>
      </Disclosure></div>
      <PlanningReadiness id="wallpaper-details-ready" ready={!detailsMissing.length && !Object.values(detailsErrors).some(Boolean)} title={t(!detailsMissing.length && !Object.values(detailsErrors).some(Boolean) ? 'wallpaperFlow.readyToMeasure' : 'wallpaperFlow.beforeContinue')} action={<button className="btn-order" onClick={continueToRoom}>{`${t('wallpaperUi.measureRoom')} →`}</button>}>
        <p>{t('wallpaperFlow.detailsReadiness')}</p>
      </PlanningReadiness>
    </section>}
    {step === 1 && <section className="step-view planner-input wallpaper-input">
      <div className="step-head"><div>
        <h1 className="step-h1">{t('wallpaperUi.measureRoom')}</h1>
        <p className="step-lede">{t('wallpaperUi.roomLede')}<InfoTip label={t('wallpaperUi.measureRoom')}>{t('wallpaperUi.roomNote')}</InfoTip></p>
        <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('formUi.requiredLegend')}</p>
      </div></div>
      <div className="wallpaper-room-workspace">
        <div className="wallpaper-wall-list">
          {walls.map((wall, index) => {
            const open = openWall === index;
            const state = wallStates[index];
            const origin = wall.profile === 'sloped' ? t('wallpaperUi.originLocalLower') : t('wallpaperUi.originBottomLeft');
            return <Fragment key={index}>
              <section id={`wall-card-${index}`} className={`sec-card ${open ? 'is-open' : ''}`}>
                <h2 className="m-0"><button type="button" className={`sec-card-head ${open ? '' : 'is-closed'}`} aria-expanded={open} aria-controls={`wall-body-${index}`} onClick={() => setOpenWall(open ? null : index)}>
                  <span className={`sec-card-badge ${wall.skip ? 'is-skip' : ''}`} aria-hidden="true">{letterOf(index)}</span>
                  <span className="sec-card-text"><span className="sec-card-title">{wallTitle(index)}</span><span className="sr-only">, </span><span className="sec-card-summary">{wallSummary(wall)}</span></span>
                  <span className="sr-only">, </span><SectionStatus missing={state.missing} error={state.hasErrors ? t('wallpaperUi.statusCheck') : null} />
                  {open ? <span className="sec-card-chevron" aria-hidden="true" /> : <span className="sec-card-change" aria-hidden="true">{t('formUi.change')}</span>}
                </button></h2>
                {open && <div id={`wall-body-${index}`} className="sec-card-body">
                  <div className="wallpaper-wall-fields">
                    <FormField label={t('wallpaperUi.wallNameLabel')} required error={roomTried && isBlank(wall.name) ? t('auditUi.nameRequired') : ''} className="wallpaper-wall-name"><input className="form-input" value={wall.name} onChange={(event) => updateWall(index, 'name', event.target.value)} /></FormField>
                    <label className="flex items-center gap-2 md:col-span-2" style={{ fontSize: '13.5px', fontWeight: 600 }}><input type="checkbox" checked={!!wall.skip} onChange={(event) => toggleOpenWall(index, event.target.checked)} />{t('wallpaperUi.noWallpaperOnWall')}</label>
                    {wall.profile !== 'sloped' && <div className="wallpaper-dimension-pair">
                    <FormField label={t('wallpaperUi.wallWidthMm')} required error={wallErrors(wall).width_top}><input className="form-input dimension-input" inputMode="numeric" value={wall.width_top} onChange={(event) => updateWallDimension(index, 'width', event.target.value)} /></FormField>
                    {!wall.skip && <FormField label={t('wallpaperUi.wallHeightMm')} required error={wallErrors(wall).height_left}><input className="form-input dimension-input" inputMode="numeric" value={wall.height_left} onChange={(event) => updateWallDimension(index, 'height', event.target.value)} /></FormField>}
                    </div>}
                  </div>
                  {wall.skip ? issues[index].errors.map((message) => <p key={message} role="alert" className="synthetic" style={{ color: 'var(--revision)', marginTop: '12px' }}>{message}</p>) : <>
                    <fieldset style={{ marginTop: '16px' }}><legend className="form-label">{t('wallpaperUi.wallShape')}<span className="req-mark" aria-hidden="true" /></legend><div className="wallpaper-shape-choices">{wallShapes.map(([profile, labelKey]) => <label key={profile} className="choice-tile"><input type="radio" name={`wall-shape-${index}`} checked={(wall.profile || 'rectangle') === profile} onChange={() => changeShape(index, profile)} /><ShapeIcon profile={profile} /><span>{t(labelKey)}</span></label>)}</div></fieldset>
                    {wall.profile === 'sloped' && <div style={{ marginTop: '16px' }}><p className="synthetic">{t('wallpaperUi.slopedHelp')}</p><WallOutlineEditor wall={wall} errors={wallErrors(wall)} onChange={(update) => setField(setWalls)(walls.map((current, currentIndex) => currentIndex === index ? withDerivedMiddle({ ...current, ...update }) : current))} /></div>}
                    <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--rule-hair)' }}>
                      <div className="flex items-center"><h3 className="section-title" style={{ margin: 0 }}>{t('wallpaperUi.openingsTitle')}</h3>{' '}<span className="opt-mark">{t('formUi.optionalMark')}</span><InfoTip label={t('wallpaperUi.openingsTitle')}>{t('wallpaperUi.everyPosition', { origin })}</InfoTip></div>
                      {(wall.cutouts || []).map((cutout, cutoutIndex) => <OpeningEditor key={cutoutIndex} cutout={cutout} fromVertical={wall.profile === 'sloped' ? 'wallpaperUi.fromLowerEdge' : 'wallpaperUi.fromFloor'} onChange={(field, value) => updateCutout(index, cutoutIndex, field, value)} onRemove={() => removeCutout(index, cutoutIndex)} error={issues[index].cutouts[cutoutIndex]} errors={{ ...(issues[index].cutouts[cutoutIndex] ? cutoutFieldIssues(wall, cutout, t) : {}), ...(roomTried ? Object.fromEntries(CUTOUT_FIELDS.filter(field => isBlank(cutout[field])).map(field => [field, t('wallpaperFlow.valueRequired')])) : {}) }} />)}
                      <button type="button" className="btn-text" style={{ marginTop: '10px' }} onClick={() => updateWall(index, 'cutouts', [...(wall.cutouts || []), defaultCutout('window')])}><span aria-hidden="true">+</span>{t('wallpaperUi.addOpening')}</button>
                    </div>
                    {issues[index].errors.map((message) => <p key={message} role="alert" className="synthetic" style={{ color: 'var(--revision)', marginTop: '12px' }}>{message}</p>)}
                    {issues[index].warnings.map((message) => <p key={message} className="synthetic" style={{ marginTop: '12px' }}>{message}</p>)}
                  </>}
                  {walls.length > 1 && <div className="sec-card-foot"><button type="button" className="btn-text is-quiet" onClick={() => removeWall(index)} aria-label={t('wallpaperUi.removeWallAria', { name: wall.name })}>{t('wallpaperUi.removeWall')}</button></div>}
                </div>}
              </section>
              {corners[index] && (() => {
                const corner = corners[index];
                const [from, to] = cornerEnds(index);
                const noPaper = walls[index].skip || walls[(index + 1) % walls.length].skip;
                const pending = needsDecision(index);
                const expanded = pending || openCorners.has(index);
                return <div id={`corner-${index}`} className={`corner-link ${corner.kind === 'none' || noPaper ? 'is-quiet' : ''} ${pending ? 'is-pending' : ''}`} style={{ scrollMarginTop: '110px' }}>
                  <div className="corner-link-row">
                    <span><b>{from} → {to}</b> · {cornerSummary(corner, index)}</span>
                    {!pending && <button type="button" className="btn-text" aria-expanded={expanded} aria-controls={`corner-body-${index}`} aria-label={expanded ? undefined : t('wallpaperUi.changeCornerAria', { from, to })} onClick={() => toggleCorner(index)}>{expanded ? t('formUi.done') : t('formUi.change')}</button>}
                  </div>
                  {expanded && <div id={`corner-body-${index}`} className="corner-link-body" role="group" aria-label={t('wallpaperUi.cornerSettingsAria', { from, to })}>
                    <div className="grid gap-4 md:grid-cols-[1fr_1.5fr]">
                      <FormField label={t('wallpaperUi.cornerType')} required><select className="form-select" value={corner.kind} onChange={(event) => updateCorner(index, { kind: event.target.value, confirmed_continuation: defaultContinuation(event.target.value) })}><option value="inside">{t('wallpaperUi.cornerInside')}</option><option value="outside">{t('wallpaperUi.cornerOutside')}</option>{!closed && <option value="none">{t('wallpaperUi.noCornerOption')}</option>}</select></FormField>
                      {corner.kind !== 'none' && noPaper && <p className="synthetic" style={{ alignSelf: 'center' }}>{t('wallpaperUi.noPaperAtCorner')}</p>}
                      {corner.kind !== 'none' && !noPaper && <FormField label={t('wallpaperUi.hangingDecision')} required><select className="form-select" value={corner.confirmed_continuation} onChange={(event) => updateCorner(index, { confirmed_continuation: event.target.value })}>{!corner.confirmed_continuation && <option value="">{t('wallpaperUi.confirmDecision')}</option>}{corner.kind === 'inside' && <option value="overlap">{t('wallpaperUi.optOverlap', { mm: cornerOverlap || 0 })}</option>}<option value="start_new">{corner.kind === 'inside' ? t('wallpaperUi.optStartNewInside') : t('wallpaperUi.optStartNewOutside')}</option><option value="continue">{corner.kind === 'inside' ? t('wallpaperUi.optContinueInside') : t('wallpaperUi.optWrapOutside')}</option></select></FormField>}
                    </div>
                    <p className="synthetic" style={{ marginTop: '10px' }}>{corner.kind === 'none' ? t('wallpaperUi.explainNone') : corner.kind === 'outside' ? t('wallpaperUi.explainOutside') : corner.confirmed_continuation === 'overlap' ? t('wallpaperUi.explainOverlap', { mm: cornerOverlap || 0 }) : corner.confirmed_continuation === 'continue' ? t('wallpaperUi.explainContinue') : t('wallpaperUi.explainButt')}</p>
                  </div>}
                </div>;
              })()}
            </Fragment>;
          })}
          <div className="wallpaper-room-actions"><button type="button" className="btn btn-primary" onClick={addWall}><span aria-hidden="true">+</span>{t('wallpaperUi.addWall')}</button><button type="button" className="btn-text" onClick={loadExample}>{t('workflow.tryExample')}</button><InfoTip label={t('workflow.tryExample')}>{t('wallpaperFlow.exampleHint')}</InfoTip></div>
          {showRoomSettings && <div id="room-settings"><Disclosure title={t('wallpaperUi.roomSettings')} hint={`${closed ? t('wallpaperUi.closedRoom') : t('wallpaperUi.openRun')} · ${t('wallpaperUi.overlapSummary', { mm: cornerOverlap || 0 })}`} open={settingsOpen} onToggle={() => setSettingsOpen(value => !value)}>
            <div className="sec-card-body grid gap-4">
              {walls.length >= 3 && <label className="flex items-center gap-2" style={{ fontSize: '13.5px', fontWeight: 600 }}><input type="checkbox" checked={closed} disabled={!closed && corners.some((corner) => corner.kind === 'none')} onChange={(event) => toggleClosed(event.target.checked)} />{t('wallpaperUi.closedRoomToggle')}</label>}
              {corners.length > 0 && <div>
                <FormField label={t('wallpaperUi.cornerOverlapMm')} required error={roomTried || !isBlank(cornerOverlap) ? overlapMessage : ''} tip={t('wallpaperUi.cornerOverlapHelp')}><input className="form-input dimension-input" inputMode="numeric" value={cornerOverlap} onChange={(event) => setField(setCornerOverlap)(event.target.value)} /></FormField>
              </div>}
            </div>
          </Disclosure></div>}
        </div>
        <div className="wallpaper-room-context">
          <details className="room-preview-fold" open={previewOpen} onToggle={(event) => setPreviewOpen(event.currentTarget.open)}>
            <summary>{t('wallpaperFlow.roomOverview')}</summary>
            <p className="synthetic">{t('wallpaperFlow.wallsEntered', { count: wallsDone })}</p>
            <aside aria-label={t('wallpaperUi.roomPreview')}>{walls.some(wall => !isBlank(wall.width_top)) ? <RoomOverview walls={walls} corners={corners} closed={closed} activeWallIndex={openWall} clashingWalls={crossings.map((crossing) => crossing.wall)} showStart /> : <p className="synthetic">{t('wallpaperFlow.emptyOverview')}</p>}</aside>
          </details>
          <nav className="room-nav" aria-label={t('wallpaperUi.thisRoom')}>
            <ol>{walls.map((wall, index) => <li key={index}>
              <button type="button" className="room-nav-item" aria-current={openWall === index ? 'true' : undefined} onClick={() => goTo({ wall: index })}>
                <span className="sec-card-badge" aria-hidden="true">{letterOf(index)}</span>{wallTitle(index)}
                <span className={`room-nav-state${wallStates[index].hasErrors ? ' is-error' : ''}`}>{wallStates[index].hasErrors ? t('wallpaperUi.statusCheck') : wallStates[index].missing.length ? t('formUi.toFill', { count: wallStates[index].missing.length }) : wallSummary(wall)}</span>
              </button>
            </li>)}</ol>
          </nav>
        </div>
      </div>
      <PlanningReadiness id="wallpaper-room-ready" ready={!blocker} title={t(blocker ? 'wallpaperFlow.beforePlan' : 'wallpaperFlow.readyToPlan')} action={<button className="btn-order" onClick={makePlan} disabled={calculating}>{`${t('wallpaperUi.createPlan')} →`}</button>}>
        {blocker ? <p>{blocker.text} <button type="button" className="btn-text" onClick={() => goTo(blocker)}>{t('formUi.goTo', { name: blocker.name })}</button></p> : <p>{t('wallpaperFlow.roomReadiness')}</p>}
      </PlanningReadiness>
      <button type="button" className="btn-text wallpaper-input-back" onClick={() => setStep(0)}><ArrowLeft /> {t('wallpaperFlow.backToWallpaper')}</button>
    </section>}
    {step === 2 && plan && <section className="step-view">
      <div className="step-head"><div><h1 className="step-h1">{t('wallpaperUi.planTitle')}</h1>
        <p className="step-lede">{[wallpaper.name, wallpaper.manufacturer, `${wallpaper.roll_width} × ${wallpaper.roll_length} mm`, patterned ? t('purchaseUi.repeat', { value: wallpaper.repeat }) : '', patterned ? t(wallpaper.match === 'half_drop' ? 'wallpaperUi.matchHalfDrop' : 'wallpaperUi.matchStraight') : ''].filter(Boolean).join(' · ')}</p>
        {(planInvalid || hasSlopedWall) && <p className="synthetic">{t(planInvalid ? 'wallpaperUi.ledeInvalid' : 'wallpaperUi.ledeSloped')}</p>}
      </div></div>
      <WallpaperPlanResult plan={plan} walls={walls} corners={plan.corners || payload.room.corners} closed={closed} wallpaper={payload.wallpaper} pricing={pricing} selectedWall={selectedWall} onSelectWall={setSelectedWall}
        onEditPrice={() => { setStep(0); setPricingOpen(true); focusSection('wallpaper-pricing'); }}
        details={plan.material && <>
          <p className="synthetic" data-testid="offcut-reuse">{leftoverSentence(plan.material, t)}</p>
          {rollFitHint(plan.material.fit, numeric(wallpaper.roll_length), patterned ? numeric(wallpaper.repeat) : 0, t) && <p className="synthetic" data-testid="roll-fit-hint">{rollFitHint(plan.material.fit, numeric(wallpaper.roll_length), patterned ? numeric(wallpaper.repeat) : 0, t)}</p>}
          {plan.waste?.trim > 0 && <p className="synthetic" data-testid="opening-trim">{t('wallpaperUi.openingTrim', { mm: Math.round(plan.waste.trim) })}</p>}
        </>}>
        <Disclosure title={t('wallpaperFlow.compareStarts')} hint={t('wallpaperFlow.beforeSpare')} open={startsOpen} onToggle={() => setStartsOpen(value => !value)}><StartOptions plan={plan} onChoose={chooseStart} t={t} busy={calculating} recommendedWidths={recommendedWidths} /></Disclosure>
      </WallpaperPlanResult>
      <div className="step-foot"><button className="btn-text" onClick={() => setStep(1)}><ArrowLeft /> {t('wallpaperUi.backToMeasurements')}</button><button className="btn-order step-foot-act" onClick={() => setStep(3)} disabled={planBlocked}>{`${t('wallpaperUi.prepareCutSheets')} →`}</button></div>
      {planInvalid && <p className="synthetic">{t('wallpaperUi.correctRoomMeasurements')}</p>}
    </section>}
    {step === 3 && plan && <section className="step-view">
      <div className="step-head"><div><h1 className="step-h1">{t('wallpaperUi.reviewTitle')}</h1><p className="step-lede">{t('wallpaperUi.reviewLede')}</p></div><button className="btn btn-primary" onClick={() => printWallpaperPlan({ name: projectName || wallpaper.name, plan, walls, corners, closed, wallpaper: documentWallpaper }, t)}>{t('projectUi.printOne')}</button></div>
      <WallpaperPlanDocument plan={plan} walls={walls} corners={corners} closed={closed} wallpaper={documentWallpaper} savedAt={null} live selectedWall={selectedWall} onSelectWall={setSelectedWall} />
      <div className="step-foot"><button className="btn-text" onClick={() => setStep(2)}><ArrowLeft /> {t('workflow.backToPlan')}</button><button className="btn-order step-foot-act" onClick={() => setStep(4)}>{`${t('ui.nameAndSave')} →`}</button></div>
    </section>}
    {step === 4 && plan && <form className="step-view is-form board-save" onSubmit={modalTrigger(handleSave)} noValidate>
      <div className="step-head"><div><h1 className="step-h1" ref={saveHeading} tabIndex={-1}>{t(saved ? 'boardSaveUi.savedTitle' : 'workflow.saveThisPlan')}</h1><p className="step-lede">{t(saved ? 'boardSaveUi.savedIntro' : 'boardSaveUi.intro')}</p></div></div>
      {saved ? <div className="saved-mark"><Tick size={16} /><div><h2>{saved.name}</h2><p>{t('boardSaveUi.inProject', { group: projectGroups.find(group => String(group.id) === String(saved.project_group_id))?.name || t('wallpaperUi.selectedProject') })}</p></div></div> : <>
        <p className="form-legend"><span className="req-mark" aria-hidden="true" />{t('boardUi.requiredFields')}</p>
        <SavePlanCard id="wallpaper-save" nameId="wallpaper-plan-name" nameLabel={t('workflow.planName')} nameTip={false}
          projectName={projectName} onProjectName={setProjectName} nameError={nameError} disabled={saving}
          projectLoading={projectsStatus === 'loading'} projectError={projectsStatus === 'error'} onProjectRetry={() => setProjectLoadAttempt(value => value + 1)}
          projectHint={t('boardSaveUi.projectHint')} createOnSaveHint={t('boardSaveUi.createOnSave')}
          status={<SectionStatus error={nameError ? t('boardSaveUi.enterName') : null} todo={projectsStatus !== 'ready' ? t('boardSaveUi.waitingForProjects') : saving ? t('common.saving') : !projectName.trim() ? t('boardSaveUi.enterName') : null} done={t('boardSaveUi.ready')} />}
          projectGroups={projectGroups} groupId={projectGroupId} onGroupId={setProjectGroupId} newName={newProjectName} onNewName={setNewProjectName} />
      </>}
      {saveError && !saved && <div className="board-save-error alert-danger" role="alert"><h2 ref={saveErrorHeading} tabIndex={-1}>{t(saveError.stage === 'project' ? 'boardSaveUi.projectFailed' : 'boardSaveUi.saveFailed')}</h2><p>{saveError.message}</p><p>{t('boardSaveUi.retryHint')}</p></div>}
      {saved && libraryWarning && <p className="alert-note" role="status">{t('wallpaperUi.savedWallpaperFailed')}</p>}
      <div className="step-foot"><button type="button" className="btn-text" disabled={saving} onClick={() => setStep(3)}><ArrowLeft /> {t('wallpaperUi.backToCutSheets')}</button>
        <div className="step-foot-act">{saved ? <Link to={`/wallpaper/plan/${encodeURIComponent(saved.id)}`} className="btn-order">{t('projectUi.openPlan')} <ArrowRight size={15} /></Link>
          : <button type="submit" className="btn-order" disabled={saving || projectsStatus !== 'ready'}>{t(saving ? 'common.saving' : editingId ? 'workflow.updatePlan' : 'workflow.savePlan')} <ArrowRight size={15} /></button>}</div>
      </div>
      <p className={saving ? 'board-save-pending' : 'sr-only'} role="status">{saving ? t('boardSaveUi.pending') : saved ? t('workflow.planSaved') : ''}</p>
      {saved && <div className="board-save-links"><Link to="/dashboard" className="btn-text">{t('projects.myProjects')}</Link><Link to="/" className="btn-text">{t('ui.startAnotherPlan')}</Link></div>}
    </form>}
    <ConfirmDialog open={updateConfirmOpen} title={t('ui.updatePlanTitle')} message={t('ui.updatePlanConfirm', { name: projectName })} confirmLabel={t('ui.updateExistingPlan')} danger={false} onConfirm={() => { setUpdateConfirmOpen(false); save(); }} onCancel={() => setUpdateConfirmOpen(false)} />
  </CatalogPage>;
};

export default WallpaperOptimizer;
