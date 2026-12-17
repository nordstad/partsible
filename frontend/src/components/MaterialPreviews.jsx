import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMillimetres as mm } from '../utils/measurements';
import BondSwatch from './BondSwatch';

const length = value => value > 0 && Number.isFinite(+value) ? `${mm(+value)} mm` : '—';

// The same growth rings on the end of the board and in the preparation view.
const EndGrain = () => (
  <svg width="100" height="100" fill="none" stroke="#88522a" strokeOpacity=".44">
    {[22, 29, 39, 43, 52, 60, 68, 73, 82, 93, 98, 106, 118, 125, 136, 142, 152].map(r =>
      <path key={r} transform={`translate(14 116) scale(${r / 100})`}
        d="M-100 0C-103-64-60-99-9-100S98-63 100 0" vectorEffect="non-scaling-stroke" strokeWidth=".8" />
    )}
  </svg>
);

// Project the three faces separately so the grain follows the changing profile.
export const TimberPreview = ({ width, thickness, kerf }) => {
  const { t } = useTranslation();
  const ratio = width > 0 && thickness > 0 ? thickness / width : .36;
  const w = Math.max(48, 108 / Math.hypot(1, ratio));
  const h = Math.max(8, Math.min(76, w * ratio));
  const cut = Math.min(8, Math.max(1.8, w * kerf / (Number(width) || 95)));
  return <svg className="material-art timber-view" viewBox="0 0 350 226" aria-hidden="true">
    <g style={{ transform: `translate(${116-w/2}px, ${123-h/2}px)` }} stroke="#705234" strokeWidth=".9">
      <g transform="matrix(1 .34 1.43 -.56 0 0)">
        <g style={{ transform: `scaleX(${w/100})` }}>
          <rect width="100" height="100" fill="var(--wood, #eed0a2)" />
          <g fill="none" strokeOpacity=".38" strokeWidth=".7">
            {[5, 14, 20, 33, 39, 56, 68, 77, 84, 95].map((x, i) => (
              <path key={x} d={`M${x} 0q${i%3-4} 27 0 54T${x} 100`} />
            ))}
            <path d="M44 0C53 17 34 36 45 68Q50 84 47 100M50 0C59 15 43 32 48 52S57 77 51 100M23 0Q35 65 26 100" />
          </g>
          <path d="M0 1H100V100" stroke="#fff4d8" fill="none" />
          {kerf > 0 && <path className="saw-cut" d="M0 70H100" stroke="#a43a12" strokeWidth={cut} />}
        </g>
      </g>
      <g style={{ transform: `translate(${w}px, ${w*.34}px)` }}>
        <g transform="matrix(1.43 -.56 0 1 0 0)">
          <g style={{ transform: `scaleY(${h/100})` }}>
            <rect width="100" height="100" fill="var(--wood, #eed0a2)" />
            <rect width="100" height="100" fill="#672e00" fillOpacity=".29" vectorEffect="non-scaling-stroke" />
            <path d="M0 9Q50 18 100 8M0 27Q60 34 100 24M0 35Q40 44 100 32M0 57Q45 50 100 55M0 70Q70 62 100 76M0 88Q46 79 100 90" fill="none" strokeOpacity=".45" />
            {kerf > 0 && <path className="saw-cut" d="M70 0V100" stroke="#a43a12" strokeWidth={cut} />}
          </g>
        </g>
      </g>
      <g transform="skewY(18.78)">
        <g style={{ transform: `scale(${w/100}, ${h/100})` }}>
          <rect width="100" height="100" fill="var(--wood, #eed0a2)" />
          <rect width="100" height="100" fill="#733000" fillOpacity=".17" vectorEffect="non-scaling-stroke" />
          <EndGrain />
        </g>
      </g>
      <g className="measure-thickness" stroke="currentColor">
        <path d={`M-8 0h-12m6 0v${h}m-6 0h12`} fill="none" />
        <text transform={`translate(-23 ${h/2}) rotate(-90)`} stroke="none">{length(thickness)}</text>
      </g>
      <g className="measure-width" stroke="currentColor" style={{ transform: `translateY(${h+13}px)` }}>
        <path d={`M0 0l${w} ${w*.34}M0 -6v12M${w} ${w*.34-6}v12`} fill="none" />
        <text transform={`translate(${w/2-3} ${w*.17+18}) rotate(18.78)`} stroke="none">{length(width)}</text>
      </g>
    </g>
    {kerf != null && <g className="measure-kerf">
      <path d={`M216 ${84-h/2+w*.17}L249 30h32`} fill="none" stroke="currentColor" />
      <text x="340" y="21">{t('workflow.sawBlade')} · {length(kerf)}</text>
    </g>}
  </svg>;
};

export const BoardSectionDrawing = ({ stock, finished }) => {
  const id = useId();
  const scale = Math.min(256 / stock.width, 166 / stock.thickness);
  const w = stock.width * scale, h = stock.thickness * scale;
  const fw = finished.width * scale, fh = finished.thickness * scale;
  return (
    <svg className="material-art" viewBox="0 0 350 236" aria-hidden="true">
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform={`scale(${100/w} ${100/h}) rotate(40)`}>
          <rect width="6" height="6" fill="#f3dfbe" />
          <path d="M0 0V6" stroke="#88562e" strokeWidth="2.4" />
        </pattern>
      </defs>
      <g transform="translate(185 132)">
        <g style={{ transform: `scale(${w/100}, ${h/100})` }}>
          <rect x="-50" y="-50" width="100" height="100" fill={`url(#${id})`} stroke="#705234" vectorEffect="non-scaling-stroke" />
        </g>
        <g style={{ transform: `scale(${fw/100}, ${fh/100})` }}>
          <g transform="translate(-50 -50)">
            <rect width="100" height="100" fill="var(--wood, #eac18a)" stroke="#633f23" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <EndGrain />
            <path className="finished-width" d="M0 0H100M0 100H100" stroke="none" vectorEffect="non-scaling-stroke" />
            <path className="finished-thickness" d="M0 0V100M100 0V100" stroke="none" vectorEffect="non-scaling-stroke" />
          </g>
        </g>
        <g className="stock-width">
          <path d={`M${-w/2} ${-h/2-9}h${w}m0 -5v10m${-w} -10v10`} fill="none" stroke="currentColor" />
          <text y={-h/2-18}>{length(stock.width)}</text>
        </g>
        <g className="stock-thickness">
          <path d={`M${-w/2-9} ${-h/2}v${h}m-5 0h10m-10 ${-h}h10`} fill="none" stroke="currentColor" />
          <text transform={`translate(${-w/2-18} 0) rotate(-90)`}>{length(stock.thickness)}</text>
        </g>
        {Math.max(fw, fh) > 115 && Math.min(fw, fh) > 30 && (
          <text className="finished-size" y="5" transform={fw > 115 ? undefined : 'rotate(-90)'}>
            {mm(finished.thickness)} × {mm(finished.width)} mm
          </text>
        )}
      </g>
    </svg>
  );
};

export const BoardSectionPreview = ({ stock, finished }) => {
  const { t } = useTranslation();
  const thickness = stock.thickness - finished.thickness, width = stock.width - finished.width;
  return <figure className="board-section-preview">
    <BoardSectionDrawing stock={stock} finished={finished} />
    <figcaption className="synthetic" role="status">
      {thickness > 0 && t('boardPrep.removeThickness', { thickness: mm(thickness) })}{' '}
      {width > 0 && t('boardPrep.removeWidth', { width: mm(width) })}
    </figcaption>
  </figure>;
};

export const SheetPreview = ({ format, rotation }) => {
  const { width, height } = format;
  const ratio = width > 0 && height > 0 ? Math.min(3, Math.max(.3, width / height)) : .5;
  const w = Math.min(180, 218 * ratio), h = Math.min(218, 180 / ratio);
  return <svg className="material-art" viewBox="0 0 360 200" aria-hidden="true">
    <g transform={`translate(176 ${88 - (w+h)*.19})`}>
      <g transform="matrix(.86 .38 -.86 .38 0 0)" stroke="#785430">
        {[14, 11, 8, 5, 2, 0].map(y => <rect key={y} x={y} y={y} width={w} height={h} fill={y ? '#cea16d' : '#f0d09a'} />)}
        {Array.from({ length: 24 }, (_, i) => <path key={i} transform={`translate(${w*(i+.5)/24} 0)`} d={`M0 0q-2 ${h*.25} 0 ${h*.5}T0 ${h}`} fill="none" strokeOpacity=".35" strokeWidth=".6" />)}
      </g>
      <g transform={`translate(${.43*(w-h)} ${.19*(w+h)}) rotate(-24)`}>
        <rect x="-32" y="-17" width="64" height="34" fill="#fff3d4" stroke="#755330" strokeDasharray="3 3" />
        <g className="sheet-grain" style={{ transform: `rotate(${rotation ? 90 : 0}deg)` }}>
          <path d="M-14 0h28m-5 -4 5 4 -5 4m-18 -8 -5 4 5 4" stroke="#47351f" fill="none" strokeWidth="1.7" />
        </g>
      </g>
      <text transform={`translate(${-h*.86+w*.43-5} ${(h+w/2)*.38+31}) rotate(24)`}>{length(width)}</text>
      <text transform={`translate(${w*.86-h*.43+11} ${(w+h/2)*.38+31}) rotate(-24)`}>{length(height)}</text>
    </g>
  </svg>;
};

export const SurfacePreview = ({ width, height, kind, ...tile }) => {
  const { t, i18n } = useTranslation();
  const measured = width > 0 && height > 0;
  const ratio = measured ? Math.min(8, Math.max(.125, width / height)) : 1.8;
  return <figure className={`surface-preview ${kind}`}>
    <div style={{ width: Math.min(312, 156 * ratio), aspectRatio: ratio }}>
      <BondSwatch {...tile} size="surface" surfaceRatio={ratio} surfaceWidth={width} />
    </div>
    <figcaption className="synthetic">{measured && `${(width * height / 1e6).toLocaleString(i18n.language, { maximumFractionDigits: 3 })} m² · `}{t('workbench.patternPreview')}</figcaption>
  </figure>;
};

export const PaperPreview = ({ paper, seams = false, patterned }) => {
  const id = useId();
  const half = paper.match === 'half_drop';
  return <svg className="material-art" viewBox="0 0 360 214" aria-hidden="true">
    <defs>
      <pattern id={id} width="46" height="68" patternUnits="userSpaceOnUse">
        <rect width="46" height="68" fill="#ede7d0" />
        {[0, 1].map(i => <g key={i} transform={`translate(${23*i} 0)`}>
          <path d="M10 68Q22 48 12 32T10 0" fill="none" stroke="#577966" />
          <path d="M14 58Q0 53 3 39Q14 44 14 58M16 49Q28 46 23 32Q16 35 16 49" fill="#507661" />
          <path d="M12 32Q0 29 1 16Q12 21 12 32M10 23Q23 19 21 6Q10 10 10 23" fill="#859f7d" />
          <circle cx="19" cy="58" r="3" fill="#bf6439" />
        </g>)}
      </pattern>
      <linearGradient id={`${id}-curl`} x2="0" y2="1">
        <stop stopColor="#80582f" stopOpacity=".22" /><stop offset=".34" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#603914" stopOpacity=".4" />
      </linearGradient>
    </defs>
    {seams ? [0, 1, 2].map(i => <svg key={i} x={30+100*i} y="14" width="98" height="178">
      <rect transform={patterned && half && i === 1 ? 'translate(0 -34)' : undefined}
        width="98" height="212" fill={patterned ? `url(#${id})` : '#dedac4'} />
    </svg>) : <>
      <g transform="matrix(1 -.22 .42 .87 20 57)" stroke="#86714d">
        <path d="M32 73H208v105H32Z" fill={`url(#${id})`} />
        <rect x="-3" y="18" width="246" height="70" rx="35" fill={`url(#${id})`} />
        <rect x="-3" y="18" width="246" height="70" rx="35" fill={`url(#${id}-curl)`} />
        {[35,30,26,21,17].map(r => <circle key={r} cx="208" cy="53" r={r} fill={r === 17 ? '#a68862' : '#f2e7ce'} />)}
        <path d="M32 183v12m0 -6h176m0 -6v12" stroke="currentColor" />
      </g>
      <text transform="translate(219 208) rotate(-12)">{length(paper.roll_width)}</text>
      <text x="299" y="22">{length(paper.roll_length)}</text>
    </>}
  </svg>;
};
