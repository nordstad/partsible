import { KIND_KEYS as WALL_OPENING_KEYS } from '../components/WallpaperPieceDiagram';

/*
  What the tile page is covering. The solver is the same for every surface;
  the kind only changes the wording, the material and opening choices, and the
  defaults a new plan starts from. Saved plans without a kind are walls.
*/

export const SURFACE_KINDS = ['wall', 'floor', 'ceiling'];
export const DEFAULT_SURFACE_KIND = 'wall';

const KINDS = {
  wall: {
    materials: ['ceramic', 'porcelain', 'stone', 'glass'],
    defaults: { materialType: 'ceramic', jointWidth: '3', perimeterGap: '0' },
    example: { surfaceWidth: '2400', surfaceHeight: '1200', tileWidth: '300', tileHeight: '600' },
    openings: WALL_OPENING_KEYS,
    defaultOpening: 'window',
    keys: {
      measure: 'tileUi.measureSurface',
      openingsHint: 'workflow.openingsHint',
      fromTop: 'tileUi.openingFromTop',
      joint: 'tileUi.joint',
      perimeterGap: 'tileUi.perimeterGap',
      gapsHint: 'tileForm.gapsHint',
      exampleHint: 'tileForm.exampleHint',
    },
  },
  floor: {
    materials: ['ceramic', 'porcelain', 'stone', 'wood', 'laminate', 'vinyl'],
    defaults: { materialType: 'laminate', jointWidth: '0', perimeterGap: '10' },
    example: { surfaceWidth: '4200', surfaceHeight: '3100', tileWidth: '1200', tileHeight: '190' },
    openings: {
      floor_drain: 'tileSurface.kindFloorDrain', column: 'tileSurface.kindColumn',
      fixed_cabinet: 'tileSurface.kindFixedCabinet', hearth: 'tileSurface.kindHearth',
      pipe: 'wallpaperUi.kindPipe', custom: 'wallpaperUi.kindCustom',
    },
    defaultOpening: 'floor_drain',
    keys: {
      measure: 'tileSurface.measureFloor',
      openingsHint: 'tileSurface.openingsHintFloor',
      fromTop: 'tileSurface.fromTopAsDrawn',
      joint: 'tileUi.joint',
      perimeterGap: 'tileSurface.expansionGap',
      gapsHint: 'tileSurface.gapsHintFloor',
      exampleHint: 'tileSurface.exampleHintFloor',
    },
  },
  ceiling: {
    materials: ['ceiling_panel', 'wood_panel', 'plasterboard'],
    defaults: { materialType: 'ceiling_panel', jointWidth: '0', perimeterGap: '0' },
    example: { surfaceWidth: '3600', surfaceHeight: '2400', tileWidth: '1200', tileHeight: '600' },
    openings: {
      light_fitting: 'tileSurface.kindLightFitting', vent: 'tileSurface.kindVent',
      hatch: 'tileSurface.kindHatch', column: 'tileSurface.kindColumn',
      pipe: 'wallpaperUi.kindPipe', custom: 'wallpaperUi.kindCustom',
    },
    defaultOpening: 'light_fitting',
    keys: {
      measure: 'tileSurface.measureCeiling',
      openingsHint: 'tileSurface.openingsHintCeiling',
      fromTop: 'tileSurface.fromTopAsDrawn',
      joint: 'tileSurface.jointGrid',
      perimeterGap: 'tileUi.perimeterGap',
      gapsHint: 'tileSurface.gapsHintCeiling',
      exampleHint: 'tileSurface.exampleHintCeiling',
    },
  },
};

export const KIND_LABEL_KEYS = { wall: 'tileSurface.wall', floor: 'tileSurface.floor', ceiling: 'tileSurface.ceiling' };

export const normalizeSurfaceKind = (kind) => (SURFACE_KINDS.includes(kind) ? kind : DEFAULT_SURFACE_KIND);

export const surfaceKind = (kind) => KINDS[normalizeSurfaceKind(kind)];

/* Switching kind moves fields still at the old kind's default to the new
   kind's default; anything the user typed stays. A material the new kind does
   not offer also moves, since the list could not show it. */
export const switchedDefaults = (from, to, values) => {
  const before = surfaceKind(from).defaults;
  const after = surfaceKind(to);
  const next = {};
  for (const field of ['jointWidth', 'perimeterGap']) {
    if (String(values[field]).trim() === before[field]) next[field] = after.defaults[field];
  }
  if (values.materialType !== 'custom'
    && (values.materialType === before.materialType || !after.materials.includes(values.materialType))) {
    next.materialType = after.defaults.materialType;
  }
  return next;
};
