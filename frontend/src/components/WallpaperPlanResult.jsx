import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import WallpaperWallDrawing from './WallpaperWallDrawing';
import WallPicker from './WallPicker';
import RoomOverview from './RoomOverview';
import Disclosure from './Disclosure';
import { pieceLabels } from '../utils/wallpaperPlan';
import { translateWallpaperMessage } from '../utils/wallpaperMessages';
import { formatMillimetres } from '../utils/measurements';

const WallpaperPlanResult = ({ plan, walls, corners, closed, wallpaper, pricing, onEditPrice, children, details, selectedWall, onSelectWall }) => {
  const { t, i18n } = useTranslation();
  const [roomOpen, setRoomOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const wall = walls[selectedWall] && !walls[selectedWall].skip ? walls[selectedWall] : walls.find(item => !item.skip);
  const wallIndex = walls.indexOf(wall);
  const labels = pieceLabels(plan, t);
  const mm = value => `${formatMillimetres(value)} mm`;
  const price = wallpaper.price_per_roll;
  const priced = price != null && Number.isFinite(price);
  const currency = pricing.currency;
  const money = value => value.toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const spare = plan.rolls_to_buy - plan.rolls_needed;
  const facts = [
    [t('wallpaperFlow.rollsToBuy'), plan.rolls_to_buy],
    [t('wallpaperFlow.rollsNeeded'), plan.rolls_needed],
    [t('wallpaperFlow.spareRolls'), spare],
    [t('wallpaperUi.summaryStrips'), plan.strips.length],
    [t(priced ? 'wallpaperUi.summaryCost' : 'wallpaperUi.summaryPieces'), priced ? `${money(plan.rolls_to_buy * price)} ${currency}` : plan.pieces.length],
  ];
  return <div className="wallpaper-result">
    <div className="board-plan-answer"><dl className="plan-facts">{facts.map(([label, value]) => <div className="plan-fact" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
    {plan.closure && !plan.closure.valid && <div className="alert-danger" role="alert">{translateWallpaperMessage(plan.closure.message, t)}</div>}
    {!plan.start?.asked_for && ['full_left', 'full_right'].includes(plan.start?.style) && <p className="wallpaper-result-note">{t(plan.start.style === 'full_left' ? 'wallpaperFlow.startLeftHelp' : 'wallpaperFlow.startRightHelp')}</p>}
    {!plan.start?.asked_for && ['full_left', 'full_right'].includes(plan.start?.style) && plan.start.narrowest_strip < (plan.corner_quality?.minimum ?? 100) && <p className="alert-note" role="status">{t('wallpaperFlow.narrowEdge', { width: formatMillimetres(plan.start.narrowest_strip), minimum: plan.corner_quality?.minimum ?? 100 })}</p>}
    {plan.corner_quality?.smallest != null && <section data-testid="corner-quality" aria-label={t('wallpaperUi.cornerPiecesAria')}>
      <p className="synthetic">{t('wallpaperUi.smallestCorner')} <b>{mm(plan.corner_quality.smallest)}</b> {t('wallpaperUi.smallestCornerMin', { min: plan.corner_quality.minimum })}</p>
      {!!plan.corner_quality.short_corners?.length && <ul className="text-danger" role="alert">{plan.corner_quality.short_corners.map(corner => <li key={`${corner.strip}-${corner.from_wall}-${corner.to_wall}`}>{t('wallpaperUi.shortCorner', { strip: corner.strip, mm: formatMillimetres(corner.width), from: corner.from_wall, to: corner.to_wall, action: translateWallpaperMessage(corner.action, t) })}</li>)}</ul>}
    </section>}
    {(plan.warnings || []).map((message, index) => <p className="wallpaper-result-note" key={index}>{translateWallpaperMessage(message, t)}</p>)}
    <WallPicker walls={walls} value={wallIndex} onChange={onSelectWall} />
    <WallpaperWallDrawing key={wallIndex} wall={wall} wallIndex={wallIndex} plan={plan} wallNames={walls.map(item => item.name)} labels={labels} />
    {walls.length > 1 && <Disclosure title={t('wallpaperFlow.roomOverview')} hint={closed ? t('wallpaperUi.closedRoom') : t('wallpaperUi.openRun')} open={roomOpen} onToggle={() => setRoomOpen(value => !value)}>
      <RoomOverview walls={walls} corners={corners} closed={closed} plan={plan} activeWallIndex={wallIndex} onSelectWall={onSelectWall} />
    </Disclosure>}
    {children}
    <Disclosure title={t('wallpaperFlow.calculationDetails')} open={detailsOpen} onToggle={() => setDetailsOpen(value => !value)}>
      <dl className="wallpaper-calculation-facts">
        {[
          ...(plan.waste?.pattern != null ? [[t('wallpaperUi.wastePattern'), mm(plan.waste.pattern)]] : []),
          ...(plan.waste?.offcut != null ? [[t('wallpaperUi.wasteEnds'), mm(plan.waste.offcut)]] : []),
          ...(plan.waste?.allowance != null ? [[t('wallpaperUi.wasteAllowance'), mm(plan.waste.allowance)]] : []),
          ...(plan.material ? [
            [t('wallpaperFlow.shortPieces'), plan.material.short_pieces_count],
            [t('wallpaperFlow.reusedOffcuts'), plan.material.offcuts_reused_count],
            ...(plan.material.largest_leftover != null ? [[t('wallpaperFlow.largestLeftover'), mm(plan.material.largest_leftover)]] : []),
          ] : []),
        ].filter(([, value]) => value != null).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {details}
    </Disclosure>
    <section className="wallpaper-purchase">
      <div className="board-result-section-head"><h2 className="section-title">{t('workflow.whatToBuy')}</h2><button type="button" className="btn-text" onClick={onEditPrice}>{t(priced ? 'boardResultUi.changePrices' : 'wallpaperFlow.addPrice')}</button></div>
      <p className="synthetic" data-testid="spare-rolls">{t('wallpaperFlow.purchaseAllowance', { needed: plan.rolls_needed, spare })}</p>
      <div className="document-table-scroll" role="region" tabIndex={0} aria-label={t('workflow.whatToBuy')}>
        <table className="cat-table wallpaper-purchase-table"><thead><tr><th>{t('wallpaperUi.summaryRoll')}</th><th>{t('wallpaperFlow.rollsToBuy')}</th>{priced && <><th>{t('wallpaperFlow.unitPrice', { currency })}</th><th>{t('wallpaperFlow.cost', { currency })}</th></>}</tr></thead>
          <tbody><tr><th scope="row">{mm(wallpaper.roll_width)} × {mm(wallpaper.roll_length)}</th><td>{plan.rolls_to_buy}</td>{priced && <><td>{money(price)}</td><td>{money(plan.rolls_to_buy * price)}</td></>}</tr>
            {priced && <tr className="is-sum"><th colSpan={2}>{t('wallpaperFlow.total')}</th><td colSpan={2} data-testid="estimated-cost">{money(plan.rolls_to_buy * price)} {currency}</td></tr>}
          </tbody>
        </table>
      </div>
      {priced && <p className="synthetic">{t(pricing.pricesIncludeVat ? 'ui.includingVat' : 'ui.excludingVat')} ({pricing.vatRate}%)</p>}
    </section>
  </div>;
};

export default WallpaperPlanResult;
