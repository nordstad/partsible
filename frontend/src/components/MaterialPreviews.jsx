import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMillimetres as mm } from '../utils/measurements';
import BondSwatch from './BondSwatch';

const length = value => value > 0 && Number.isFinite(+value) ? `${mm(+value)} mm` : '—';

// Keep the end grain and saw cut legible even for very thin stock.
export const TimberPreview = ({ width, thickness, kerf }) => {
  const { t } = useTranslation();
  const depth = width > 0 && thickness > 0 ? Math.max(7, Math.min(64, 86 * thickness / width)) : 32;
  return <svg className="material-art" viewBox="0 0 350 190" aria-hidden="true">
    <g transform={`translate(68 ${110 - depth / 2})`} stroke="#705234" strokeWidth=".9">
      <path d={`M0 0l100 34v${depth}L0 ${depth}Z`} fill="#d4ab78" />
      <path d={`M100 34l143 -56v${depth}l-143 56Z`} fill="#c6935a" />
      <path d="M0 0l143 -56 100 34 -143 56Z" fill="#eed0a2" />
      <g fill="none" strokeOpacity=".44" strokeWidth=".65">
        {Array.from({ length: 10 }, (_, i) => <path key={i} transform={`translate(${5+i*10} ${1.7+i*3.4})`} d="M0 0Q35 -17 74 -29T143 -56" />)}
        {Array.from({ length: 6 }, (_, i) => <path key={i} transform={`translate(0 ${depth*(i+1)/7})`} d="M0 0 Q38 7 70 23L100 34L243 -22" />)}
      </g>
      {kerf > 0 && <path d={`M101 -40l100 34v${depth}`} stroke="#a43a12" strokeWidth={Math.min(8, Math.max(1.8, 86 * kerf / (Number(width) || 95)))} fill="none" />}
      <path d={`M-8 0h-12m6 0v${depth}m-6 0h12M0 -16l100 34m-100 -40v12m100 16v18`} fill="none" stroke="currentColor" />
      {kerf != null && <path d="M152 -23l45 -51h31" fill="none" stroke="currentColor" />}
      <g fill="currentColor" stroke="none">
        <text transform={`translate(-23 ${depth/2}) rotate(-90)`}>{length(thickness)}</text>
        <text transform="translate(52 -7) rotate(19)">{length(width)}</text>
        {kerf != null && <text x="238" y="-80">{t('workflow.sawBlade')} · {length(kerf)}</text>}
      </g>
    </g>
  </svg>;
};

export const BoardSectionPreview = ({ stock, finished }) => {
  const { t } = useTranslation();
  const id = useId();
  const scale = Math.min(256 / stock.width, 166 / stock.thickness);
  const w = stock.width * scale, h = stock.thickness * scale;
  const fw = finished.width * scale, fh = finished.thickness * scale;
  const thickness = stock.thickness - finished.thickness, width = stock.width - finished.width;
  return <figure className="board-section-preview">
    <svg className="material-art" viewBox="0 0 350 236" aria-hidden="true">
      <defs>
        <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <rect width="6" height="6" fill="#f3dfbe" />
          <path d="M0 0V6" stroke="#88562e" strokeWidth="2.4" />
        </pattern>
      </defs>
      <g transform="translate(185 132)">
        <rect x={-w/2} y={-h/2} width={w} height={h} fill={`url(#${id})`} stroke="#705234" />
        <rect x={-fw/2} y={-fh/2} width={fw} height={fh} fill="#eac18a" stroke="#633f23" strokeWidth="1.5" />
        <svg x={-fw/2} y={-fh/2} width={fw} height={fh} fill="none" stroke="#976437" strokeOpacity=".44">
          {Array.from({ length: 20 }, (_, i) => <ellipse key={i} cx="14%" cy="124%"
            rx={fw * (.12 + i * .084)} ry={fh * (.16 + i * .068)} />)}
        </svg>
        <path d={`M${-w/2} ${-h/2-9}h${w}m0 -5v10m${-w} -10v10M${-w/2-9} ${-h/2}v${h}m-5 0h10m-10 ${-h}h10`}
          fill="none" stroke="currentColor" />
        <text y={-h/2-18}>{length(stock.width)}</text>
        <text transform={`translate(${-w/2-18} 0) rotate(-90)`}>{length(stock.thickness)}</text>
        {fw > 115 && fh > 30 && <text className="finished-size" y="5">{mm(finished.thickness)} × {mm(finished.width)} mm</text>}
      </g>
    </svg>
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
