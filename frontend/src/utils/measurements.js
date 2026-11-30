const measurement = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 20 });
const annotation = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 20, useGrouping: false });

export const formatMillimetres = (value) => Number.isFinite(value) ? measurement.format(value) : '—';
export const formatDrawingMillimetres = (value) => Number.isFinite(value) ? annotation.format(value) : '—';
