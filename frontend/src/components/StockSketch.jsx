// Small, unlabelled end views. The adjacent text carries the precise dimensions.
const StockSketch = ({ kind, thickness, width, height }) => {
  if (kind === 'wallpaper') return <svg className="stock-sketch" aria-hidden="true" viewBox="0 0 96 64">
    <g transform="rotate(-17 48 32)" stroke="#605b42" fill="#e1dfbe">
      <path d="M17 21h59v35H17z" />
      <path d="M17 10h59v26H17a13 13 0 0 1 0-26Z" />
      <path d="M18 10q15 13 0 26t0 20M36 10q15 13 0 26t0 20M54 10q15 13 0 26t0 20" fill="none" stroke="#718863" strokeWidth="4" />
      <ellipse cx="76" cy="23" rx="10" ry="13" fill="#f3ebd7" />
      <ellipse cx="76" cy="23" rx="5" ry="7" fill="#9f8565" />
    </g>
  </svg>;
  const tile = kind === 'tile';
  const board = kind === 'board';
  const depth = board ? Math.max(4, Math.min(24, 28 * (thickness / width || .45))) : 5;
  const end = board ? 31 : Math.max(23, Math.min(59, 82 * (width / (width + height) || .45)));
  const rise = end * .43;
  return <svg className="stock-sketch" aria-hidden="true" viewBox="0 0 96 64">
    <g transform={`translate(7 ${39 - rise - depth / 2 + 11})`} stroke={tile ? '#496461' : '#785330'} strokeLinejoin="round">
      <path d={`M0 0l${end} ${rise}v${depth}L0 ${depth}Z`} fill={tile ? '#94b0ac' : '#d7a773'} />
      <path d={`M${end} ${rise}L82 ${2 * rise - 35.26}v${depth}L${end} ${rise + depth}Z`} fill={tile ? '#779b97' : '#bb844c'} />
      <g transform={`matrix(${end} ${rise} ${82-end} ${(end-82)*.43} 0 0)`}>
        <rect width="1" height="1" fill={tile ? '#c1d9d4' : '#f1d2a3'} vectorEffect="non-scaling-stroke" />
        {!tile && [1,2,3,4,5,6].map(n => <path key={n} transform={`translate(${n/7} 0)`}
          d="M0 0Q-.05 .24 0 .5T0 1" strokeOpacity=".45" strokeWidth=".65" fill="none" vectorEffect="non-scaling-stroke" />)}
      </g>
    </g>
  </svg>;
};

export default StockSketch;
