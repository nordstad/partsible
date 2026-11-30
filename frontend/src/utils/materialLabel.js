const MATERIAL_KEYS = {
  pine: 'ui.materialPine',
  spruce: 'ui.materialSpruce',
  oak: 'ui.materialOak',
  beech: 'ui.materialBeech',
  birch: 'ui.materialBirch',
  'pressure-treated': 'ui.materialPressureTreated',
  ceramic: 'ui.materialCeramic',
  porcelain: 'ui.materialPorcelain',
  stone: 'ui.materialStone',
  glass: 'ui.materialGlass',
  wood: 'tileSurface.materialWood',
  laminate: 'tileSurface.materialLaminate',
  vinyl: 'tileSurface.materialVinyl',
  ceiling_panel: 'tileSurface.materialCeilingPanel',
  wood_panel: 'tileSurface.materialWoodPanel',
  plasterboard: 'tileSurface.materialPlasterboard',
};

export const materialLabel = (material, t) => {
  if (material === 'board') return t('ui.board');
  if (material === 'tile') return t('workflow.tile');
  if (material === 'wallpaper') return t('common.wallpaperPlanner');
  return MATERIAL_KEYS[material] ? t(MATERIAL_KEYS[material]) : material;
};

/* Older model imports saved the placeholder word 'unknown' as the material.
   It means "not specified", so callers fall back to their neutral label. */
export const cleanMaterial = (material) => (material && material !== 'unknown' ? material : '');
