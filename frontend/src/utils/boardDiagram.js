import { diagramFontStyles } from './diagramFonts';

// Only fresh live results are localized. Stored images remain immutable snapshots.
export const localizeBoardDiagram = (url, t) => {
  if (!url?.startsWith('data:image/svg+xml;base64,')) return url;
  const source = new TextDecoder().decode(Uint8Array.from(atob(url.split(',')[1]), char => char.charCodeAt(0)));
  const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
  if (svg.documentElement.localName !== 'svg') return url;
  const style = svg.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = diagramFontStyles;
  svg.documentElement.prepend(style);
  svg.querySelectorAll('.offcut-label').forEach(label => {
    label.textContent = `${t('ui.offcut')} ${label.getAttribute('data-length')} mm`;
  });
  svg.querySelectorAll('.cut-schedule-title').forEach(label => {
    label.textContent = t('workflow.cutOrder');
  });
  const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(svg));
  return `data:image/svg+xml;base64,${btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))}`;
};
