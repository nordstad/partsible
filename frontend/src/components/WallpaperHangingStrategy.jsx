import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Disclosure from './Disclosure';

const sameWidth = widths => widths.every(width => width === widths[0]);

const WallpaperHangingStrategy = ({ plan, style, onStyle, onChoose, busy, recommendedWidths, open, onToggle }) => {
  const { t } = useTranslation();
  const choices = useRef(null);
  const requested = useRef(false);
  useEffect(() => {
    if (!busy && requested.current) {
      requested.current = false;
      if (document.activeElement === document.body || choices.current?.contains(document.activeElement)) {
        choices.current?.querySelector('input:checked')?.focus();
      }
    }
  }, [busy, style]);
  const start = plan.start;
  const candidates = plan.start_candidates || [];
  const selected = candidates[0];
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
    ? (start.fallback || []).map(item => ({ key: `${item.wall}-${item.reason}`, text: t(item.reason === 'saves_material' ? 'wallpaperUi.startFallbackSaves' : 'wallpaperUi.startFallbackNarrow', { wall: item.wall, min: minimum }) }))
    : [];
  const narrowest = selected?.narrowest_strip ?? start?.narrowest_strip;
  const cuts = selected?.cut_strips ?? start?.cut_strips;
  const options = [
    ['recommended', 'recommended', 'recommendedHint'],
    ['even', 'balanced', 'balancedHint'],
    ['full_left', 'left', 'leftHint'],
    ['full_right', 'right', 'rightHint'],
  ];
  const comparison = candidate => {
    const rollDifference = candidate.rolls_needed - selected.rolls_needed;
    const cutDifference = candidate.cut_strips != null && selected.cut_strips != null ? candidate.cut_strips - selected.cut_strips : null;
    return [
      t(rollDifference === 0 ? 'wallpaperStrategy.sameRolls' : rollDifference > 0 ? 'wallpaperStrategy.extraRolls' : 'wallpaperStrategy.fewerRolls', { count: Math.abs(rollDifference) }),
      ...(cutDifference == null ? [] : [t(cutDifference === 0 ? 'wallpaperStrategy.sameCuts' : cutDifference > 0 ? 'wallpaperStrategy.extraCuts' : 'wallpaperStrategy.fewerCuts', { count: Math.abs(cutDifference) })]),
    ].join(' · ');
  };

  return <section className="wallpaper-strategy" aria-labelledby="wallpaper-strategy-title" aria-busy={busy} data-testid="start-options">
    <h2 id="wallpaper-strategy-title" className="section-title">{t('wallpaperStrategy.title')}</h2>
    <p className="wallpaper-strategy-intro">{t('wallpaperStrategy.intro')}</p>
    <fieldset ref={choices} className="wallpaper-strategy-choices" disabled={busy}>
      <legend className="sr-only">{t('wallpaperStrategy.title')}</legend>
      {options.map(([value, title, hint]) => <label className="choice-tile wallpaper-strategy-choice" key={value}>
        <input type="radio" name="wallpaper-result-strategy" value={value} checked={!start?.asked_for && style === value} onChange={() => { requested.current = true; onStyle(value); }} />
        <span><b>{t(`wallpaperStrategy.${title}`)}</b><span>{t(`wallpaperStrategy.${hint}`)}</span></span>
      </label>)}
    </fieldset>
    <p className="synthetic">{busy ? t('workflow.solving') : t('wallpaperStrategy.runHint')}</p>
    <div className="wallpaper-strategy-selected">
      <h3>{t(start?.asked_for ? 'wallpaperStrategy.customLayout' : 'wallpaperStrategy.selectedLayout')}</h3>
      <dl className="wallpaper-strategy-facts">
        <div><dt>{t('wallpaperFlow.rollsNeeded')}</dt><dd>{plan.rolls_needed}</dd></div>
        <div><dt>{t('wallpaperFlow.narrowestStrip')}</dt><dd>{narrowest == null ? '—' : `${Math.round(narrowest)} mm`}</dd></div>
        <div><dt>{t('wallpaperFlow.lengthwiseCuts')}</dt><dd>{cuts ?? '—'}</dd></div>
      </dl>
      <p className="synthetic">{t('wallpaperFlow.beforeSpare')}</p>
      {summary && <p data-testid="start-summary">{summary}</p>}
      {reasons.map(reason => <p key={reason.key}>{reason.text}</p>)}
      {start?.rolls_saved_elsewhere > 0 && <p data-testid="start-saves-rolls">{t('wallpaperUi.startSavesRolls', { count: start.rolls_saved_elsewhere })}</p>}
      {start?.full_width_extra_rolls > 0 && <p data-testid="start-extra-rolls">{t('wallpaperUi.startExtraRolls', { count: start.full_width_extra_rolls })}</p>}
    </div>
    {candidates.length > 1 && <Disclosure title={t('wallpaperFlow.compareStarts')} hint={t('wallpaperStrategy.compareHint')} open={open} onToggle={onToggle}>
      <p className="synthetic">{t('wallpaperStrategy.comparisonIntro', { count: candidates.length })}</p>
      <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('wallpaperFlow.compareStarts')}>
        <table className="cat-table wallpaper-starts-table">
          <thead><tr><th>{t('wallpaperFlow.start')}</th><th>{t('wallpaperFlow.rollsNeeded')}</th><th>{t('wallpaperFlow.narrowestStrip')}</th><th>{t('wallpaperFlow.lengthwiseCuts')}</th><th aria-label={t('common.actions')} /></tr></thead>
          <tbody>{candidates.map((candidate, position) => {
            const widths = candidate.first_strip_widths;
            const uniform = sameWidth(widths);
            const allFull = candidate.runs != null && candidate.full_width_runs === candidate.runs;
            const namedSelection = position === 0 && !start?.asked_for && !uniform ? options.find(option => option[0] === style) : null;
            const label = namedSelection ? t(`wallpaperStrategy.${namedSelection[1]}`)
              : allFull ? t('wallpaperUi.startFullWidthLabel')
              : uniform ? t('wallpaperUi.firstStripWidth', { mm: Math.round(widths[0]) })
                : t('wallpaperUi.startMixedLabel', { full: candidate.full_width_runs, runs: candidate.runs });
            const narrow = candidate.narrowest_strip < minimum;
            const warning = narrow || candidate.feasible === false || !!candidate.seam_notes?.length;
            return <tr key={widths.join('-')} className={position === 0 ? 'is-selected' : undefined}>
              <th scope="row"><b>{label}</b>
                {widths.join('-') === recommendedWidths && <span className="wallpaper-start-note">{t('tileResultUi.recommended')}</span>}
                {position > 0 && <span className="wallpaper-start-note">{comparison(candidate)}</span>}
                {narrow && <span className="wallpaper-start-warning">{t('wallpaperStrategy.narrowWarning', { width: Math.round(candidate.narrowest_strip), minimum })}</span>}
                {(candidate.feasible === false || !!candidate.seam_notes?.length) && <span className="wallpaper-start-warning">{t('wallpaperUi.needsAttention')}</span>}
              </th>
              <td>{candidate.rolls_needed}</td><td>{Math.round(candidate.narrowest_strip)} mm</td><td>{candidate.cut_strips ?? '—'}</td>
              <td>{position === 0 ? <b>{t('wallpaperUi.chosen')}</b> : uniform
                ? <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onChoose(candidate)}>{t(warning ? 'wallpaperStrategy.useWarning' : 'wallpaperUi.use')}</button>
                : <span className="synthetic">{t('wallpaperStrategy.perRun')}</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </Disclosure>}
  </section>;
};

export default WallpaperHangingStrategy;
