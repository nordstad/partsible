import { diagramFontStyles } from './diagramFonts';
import { formatMillimetres as mm } from './measurements';
import { partDiagramName, withModelSourceKey } from './partSource';

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
})[char]);
const colours = ['#c7d9c0', '#bcd9d3', '#c0d3e0', '#c7c9e0', '#d6c7dd', '#ddc7d0', '#d9d3b8', '#b8d0c9'];
export const sheetPartColour = index => colours[index % colours.length];
export const partType = part => part.part_id.replace(/_\d+$/, '');
export const sheetColours = (sheets, parts) => {
  const types = new Set([...parts.map(part => part.id).filter(Boolean), ...sheets.flatMap(sheet => sheet.parts.map(partType))]);
  const palette = new Map([...types].map((type, index) => [type, sheetPartColour(index)]));
  return part => palette.get(partType(part));
};
const textWidth = (text, size) => [...text].reduce((sum, char) =>
  sum + size * (/[MWmw]/.test(char) || char.codePointAt(0) > 0x2ff ? 1 : .58), 0);
const wrap = (text, width, size = 12) => {
  const lines = [];
  let line = '';
  for (const char of text) {
    if (line && textWidth(line + char, size) > width) { lines.push(line.trimEnd()); line = ''; }
    line += char;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
};
const image = (width, height, content) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><pattern id="unused" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#ecebe4"/><path d="M-1 1L1-1M0 7L7 0M6 8L8 6" stroke="#a39f91" stroke-width=".65"/></pattern><style>${diagramFontStyles}text{font-family:Archivo,sans-serif;fill:#16150f}</style></defs><rect width="100%" height="100%" fill="#ecebe4"/>${content}</svg>`;
  const bytes = new TextEncoder().encode(svg);
  return `data:image/svg+xml;base64,${btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))}`;
};

export const sheetPartName = (part, parts) => {
  const source = parts.find(row => row.id === partType(part));
  return source ? partDiagramName(source) : part.part_id.replaceAll('_', ' ');
};

// Live result artwork only. Draw returned coordinates, never pack/round geometry
// or replace saved image bytes. Combined export uses one scale and colour mapping.
export const buildSheetPlanDiagrams = (result, { parts = [], material = '', details = '', projectName = '', kerf = 0, t, language }) => {
  if (!result?.sheets?.length) return null;
  const sheets = result.sheets;
  const scale = Math.min(620 / Math.max(...sheets.map(sheet => sheet.sheet_height)), 900 / Math.max(...sheets.map(sheet => sheet.sheet_width)));
  const colourOf = sheetColours(sheets, parts);
  const area = value => (value / 1000000).toLocaleString(language, { maximumFractionDigits: 3 });
  const drawings = sheets.map((sheet, sheetIndex) => {
    const width = sheet.sheet_width * scale, height = sheet.sheet_height * scale;
    const schedule = [];
    const cells = sheet.parts.map((part, index) => {
      const x = 3 + part.x * scale, y = 3 + part.y * scale;
      const w = part.width * scale, h = part.height * scale;
      const size = `${mm(part.width)} × ${mm(part.height)}`;
      const name = sheetPartName(part, parts);
      const needed = textWidth(size, 14) + 12;
      const rotatedLabel = w < needed && h >= needed && w >= 44;
      const fits = (w >= needed && h >= 44) || rotatedLabel;
      const cx = x + w / 2, cy = y + h / 2;
      const hasName = name && textWidth(name, 12) + 12 <= (rotatedLabel ? h : w);
      if (!fits) schedule.push(`${index + 1}. ${size} mm${name ? ` — ${name}` : ''}${part.rotated ? ' · 90°' : ''}`);
      const label = fits
        ? `<g transform="translate(${cx} ${cy})${rotatedLabel ? ' rotate(-90)' : ''}"><text text-anchor="middle" y="${hasName ? -4 : 5}" font-size="14" font-weight="700">${escape(size)}</text>${hasName ? `<text text-anchor="middle" y="15" font-size="12">${escape(name)}</text>` : ''}</g>`
        : w >= 18 && h >= 20 ? `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="12" font-weight="700">${index + 1}</text>` : '';
      const gap = Number(kerf) * scale / 2;
      const right = Number(kerf) > 0 && part.x + part.width + Number(kerf) <= sheet.sheet_width;
      const bottom = Number(kerf) > 0 && part.y + part.height + Number(kerf) <= sheet.sheet_height;
      return `<g><title>${escape(`${size} mm${name ? ` — ${name}` : ''}${part.rotated ? ' · 90°' : ''}`)}</title><rect class="sheet-part" data-part-id="${escape(part.part_id)}" x="${x}" y="${y}" width="${w}" height="${h}" fill="${colourOf(part)}" stroke="#16150f" stroke-width=".8"/>${right ? `<path d="M${x + w + gap} ${y}v${h}" stroke="#cc2200" stroke-width="1.1"/>` : ''}${bottom ? `<path d="M${x} ${y + h + gap}h${w}" stroke="#cc2200" stroke-width="1.1"/>` : ''}${label}${part.rotated && w >= 44 && h >= 44 ? `<text x="${x + w - 7}" y="${y + 16}" text-anchor="end" font-size="13">↻</text>` : ''}</g>`;
    }).join('');
    const drawingWidth = Math.max(width + 6, schedule.length ? 320 : 0);
    const lines = schedule.flatMap(line => wrap(line, drawingWidth - 6));
    const content = `<rect x="3" y="3" width="${width}" height="${height}" fill="url(#unused)" stroke="#16150f" stroke-width="1.4"/>${cells}${lines.map((line, index) => `<text x="3" y="${height + 26 + index * 19}" font-size="12">${escape(line)}</text>`).join('')}`;
    return { width: drawingWidth, height: height + 6 + lines.length * 19 + (lines.length ? 8 : 0), content, title: `${t('sheetResultUi.sheetCode', { number: sheetIndex + 1 })} · ${mm(sheet.sheet_width)} × ${mm(sheet.sheet_height)} mm`, unused: `${t('sheetStock.unused')} ${area(sheet.waste_area ?? sheet.sheet_width * sheet.sheet_height * (1 - sheet.efficiency / 100))} m²` };
  });
  const heading = (drawing, x, y) => `<text x="${x}" y="${y}" font-size="16" font-weight="700">${escape(drawing.title)}</text><text x="${x}" y="${y + 23}" font-size="13">${escape(drawing.unused)}</text>`;
  const columns = Math.min(sheets.length, 3), margin = 24, gap = 32;
  const cellWidth = Math.max(420, ...drawings.map(drawing => drawing.width));
  const cellHeight = Math.max(...drawings.map(drawing => drawing.height)) + 82;
  const header = [projectName, material, details].filter(Boolean);
  const headerLines = header.flatMap(line => wrap(line, columns * (cellWidth + gap) - gap, 16));
  const headerHeight = headerLines.length * 22 + 20;
  const combined = headerLines.map((line, index) => `<text x="${margin}" y="${margin + 15 + index * 22}" font-size="${index ? 13 : 16}" font-weight="${index ? 400 : 700}">${escape(line)}</text>`).join('') + drawings.map((drawing, index) => {
    const x = margin + (index % columns) * (cellWidth + gap), y = margin + headerHeight + Math.floor(index / columns) * cellHeight;
    return `${heading(drawing, x, y + 16)}<g transform="translate(${x} ${y + 52})">${drawing.content}</g>`;
  }).join('');
  const foot = `<text x="${margin}" y="${margin + headerHeight + Math.ceil(sheets.length / columns) * cellHeight + 10}" font-size="12">${escape(t('sheetResultUi.exportCaption'))}</text>`;
  return {
    colourOf,
    sheets: drawings.map(drawing => {
      const lines = [material, details].filter(Boolean).flatMap(line => wrap(line, Math.max(420, drawing.width) - 48));
      const top = 90 + lines.length * 19;
      return withModelSourceKey(image(Math.max(420, drawing.width + 48), drawing.height + top + 24, `${heading(drawing, 24, 30)}${lines.map((line, index) => `<text x="24" y="${76 + index * 19}" font-size="12">${escape(line)}</text>`).join('')}<g transform="translate(24 ${top})">${drawing.content}</g>`), parts, 'sheet', t);
    }),
    visualization: withModelSourceKey(image(margin * 2 + columns * cellWidth + (columns - 1) * gap, margin * 2 + headerHeight + Math.ceil(sheets.length / columns) * cellHeight + 30, combined + foot), parts, 'sheet', t),
  };
};
