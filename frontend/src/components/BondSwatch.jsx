import { useMemo } from 'react';
import { bondSwatch } from '../utils/bondSwatch';

const THUMB = { width: 180, height: 120, long: 34 };
const LARGE = { width: 440, height: 440, long: 96 };

// A picture of a bond pattern, drawn from the user's own tile. Decorative:
// the pattern's name and description carry the meaning for assistive tech.
const BondSwatch = ({ pattern, tileWidth, tileHeight, joint, offsetPercent, size = 'thumb' }) => {
  const { width, height, long } = size === 'large' ? LARGE : THUMB;
  const { rotate, shapes } = useMemo(
    () => bondSwatch(pattern, { width, height, long, tileWidth, tileHeight, joint, offsetPercent }),
    [pattern, width, height, long, tileWidth, tileHeight, joint, offsetPercent],
  );

  return (
    <svg className="bond-swatch-svg" viewBox={`${-width / 2} ${-height / 2} ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect className="bond-grout" x={-width / 2} y={-height / 2} width={width} height={height} />
      <g className="bond-tile" transform={rotate ? 'rotate(45)' : undefined}>
        {shapes.map((shape, index) => (shape.points
          ? <polygon key={index} points={shape.points.map((point) => point.join(',')).join(' ')} />
          : <rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} />))}
      </g>
    </svg>
  );
};

export default BondSwatch;
