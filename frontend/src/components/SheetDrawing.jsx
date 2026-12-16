import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMillimetres as mm } from '../utils/measurements';
import { partType, sheetPartName } from '../utils/sheetPlanDiagram';

// Rotate the view, not the solver coordinates used for cutting and export.
const SheetDrawing = ({ sheet, parts, colourOf, alt, kerf }) => {
  const { t } = useTranslation();
  const id = useId();
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const active = hovered ?? selected;
  const landscape = sheet.sheet_height > sheet.sheet_width;
  const width = Math.max(sheet.sheet_width, sheet.sheet_height);
  const height = Math.min(sheet.sheet_width, sheet.sheet_height);
  const font = width / 56;
  const groups = new Map();
  for (const part of sheet.parts) {
    const type = partType(part);
    if (!groups.has(type)) groups.set(type, { part, count: 0 });
    groups.get(type).count++;
  }
  const toggle = type => setSelected(value => value === type ? null : type);
  return <div className="sheet-layout">
    <svg role="img" aria-label={alt} viewBox={`0 0 ${width} ${height}`}>
      <defs><pattern id={id} patternUnits="userSpaceOnUse" width={font / 2} height={font / 2}>
        <path d={`M0 ${font / 2}L${font / 2} 0`} stroke="currentColor" opacity=".25" strokeWidth={font / 28} />
      </pattern></defs>
      <rect width={width} height={height} fill={`url(#${id})`} stroke="currentColor" strokeWidth={font / 8} />
      <g transform={landscape ? `translate(${width} 0) rotate(90)` : undefined}>
        {sheet.parts.map(part => {
          const type = partType(part);
          const { x, y, width: w, height: h } = part;
          const size = `${mm(w)} × ${mm(h)}`;
          const fits = (landscape ? h : w) > font * (size.length * .63 + (part.rotated ? 2 : 1)) && (landscape ? w : h) > font * 1.6;
          const gap = Number(kerf) / 2;
          return <g key={part.part_id} transform={`translate(${x} ${y})`}
            opacity={active && type !== active ? .26 : 1}
            onMouseEnter={() => setHovered(type)} onMouseLeave={() => setHovered(null)} onClick={() => toggle(type)}>
            <title>{sheetPartName(part, parts)} · {size} mm</title>
            <rect width={w} height={h} fill={colourOf(part)} stroke="#48483c" strokeWidth={font / 18} />
            {gap > 0 && <g stroke="#b84221" strokeWidth={font / 20}>
              {x + w + gap * 2 <= sheet.sheet_width && <path d={`M${w + gap} 0v${h}`} />}
              {y + h + gap * 2 <= sheet.sheet_height && <path d={`M0 ${h + gap}h${w}`} />}
            </g>}
            {fits && <text transform={`translate(${w / 2} ${h / 2}) rotate(${landscape ? -90 : 0})`}
              fontSize={font} fontWeight="600" textAnchor="middle" dominantBaseline="central" fill="#22231e">{size}{part.rotated && ' ↻'}</text>}
          </g>;
        })}
      </g>
    </svg>
    <div className="sheet-key">
      {landscape && <p className="synthetic">{t('workbench.sheetOrientation')}</p>}
      {[...groups].map(([type, { part, count }]) => <button type="button" key={type}
        aria-pressed={selected === type} onClick={() => toggle(type)}
        onMouseEnter={() => setHovered(type)} onMouseLeave={() => setHovered(null)}>
        <span className="part-colour" style={{ '--part-colour': colourOf(part) }} />
        <span>{sheetPartName(part, parts) || type}<small>{mm(part.rotated ? part.height : part.width)} × {mm(part.rotated ? part.width : part.height)} mm</small></span>
        <b>× {count}</b>
      </button>)}
    </div>
  </div>;
};

export default SheetDrawing;
