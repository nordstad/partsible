// Optional provenance travels with new model parts; legacy rows remain unchanged.
export const sourceFields = (part) => {
  const source = part.source;
  return source && typeof source === 'object' ? { source: { ...source } } : {};
};

export const sourceReference = (part) => (
  [part.source?.row_id, part.source?.cad_id, part.source?.assembly_path].filter(Boolean).join(' · ')
);

export const partDiagramName = (part) => (
  [part.name?.trim(), part.source?.row_id].filter(Boolean).join(' · ')
);

// Only fresh model artwork gets a source key. Physical geometry and existing
// saved-image bytes are never changed; an ambiguous cut remains length-only.
export const withModelSourceKey = (url, parts, kind, t) => {
  if (!parts.some(part => part.source) || !url?.startsWith('data:image/svg+xml;base64,')) return url;
  const svg = new DOMParser().parseFromString(new TextDecoder().decode(Uint8Array.from(atob(url.split(',')[1]), char => char.charCodeAt(0))), 'image/svg+xml');
  const root = svg.documentElement;
  if (root.localName !== 'svg' || root.querySelector('[data-model-source-key]')) return url;
  const viewBox = root.getAttribute('viewBox')?.split(/[\s,]+/).map(Number);
  const [x, y, width, height] = viewBox?.length === 4 ? viewBox : [0, 0, parseFloat(root.getAttribute('width')), parseFloat(root.getAttribute('height'))];
  if (!(width > 0 && height > 0)) return url;
  const lines = [t('modelFlow.sourceParts')];
  const columns = Math.max(1, Math.floor((width - 48) / 14));
  parts.forEach(part => {
    const dimensions = kind === 'board' ? `${part.length} mm` : `${part.width} × ${part.height} mm`;
    const text = [sourceReference(part), dimensions, `× ${part.quantity}`, part.name].filter(Boolean).join(' · ');
    let line = '';
    text.split(/\s+/).forEach(word => {
      if (line && Array.from(`${line} ${word}`).length > columns) { lines.push(line); line = ''; }
      const characters = Array.from(word);
      while (characters.length > columns) lines.push(characters.splice(0, columns).join(''));
      line = [line, characters.join('')].filter(Boolean).join(' ');
    });
    if (line) lines.push(line);
  });
  const extra = 48 + lines.length * 22;
  const namespace = 'http://www.w3.org/2000/svg';
  const key = svg.createElementNS(namespace, 'g');
  key.setAttribute('data-model-source-key', '');
  const background = svg.createElementNS(namespace, 'rect');
  for (const [name, value] of Object.entries({ x, y: y + height, width, height: extra, fill: '#ecebe4' })) background.setAttribute(name, value);
  key.appendChild(background);
  lines.forEach((line, index) => {
    const text = svg.createElementNS(namespace, 'text');
    for (const [name, value] of Object.entries({ x: x + 24, y: y + height + 30 + index * 22, 'font-family': 'Archivo, sans-serif', 'font-size': '14', 'font-weight': index === 0 ? '700' : '400', fill: '#16150f' })) text.setAttribute(name, value);
    text.textContent = line;
    key.appendChild(text);
  });
  root.appendChild(key);
  root.setAttribute('viewBox', `${x} ${y} ${width} ${height + extra}`);
  root.setAttribute('height', height + extra);
  const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(svg));
  return `data:image/svg+xml;base64,${btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))}`;
};
