import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal, { modalTrigger } from './Modal';
import { WallElevation } from './WallpaperOptimizer';
import { Download } from './icons';
import { svgBlobToPngBlob } from '../utils/svgToPng';
import { diagramFontStyles } from '../utils/diagramFonts';

// Snapshot only the live drawing. Stored diagrams and physical geometry are untouched.
export const wallpaperSvgBlob = (source) => {
  const copy = source.cloneNode(true);
  const originals = [source, ...source.querySelectorAll('*')];
  const copies = [copy, ...copy.querySelectorAll('*')];
  originals.forEach((node, index) => {
    const style = getComputedStyle(node);
    ['fill', 'stroke', 'stroke-width', 'font-family', 'font-size', 'font-weight'].forEach(property => {
      copies[index].style.setProperty(property, style.getPropertyValue(property));
    });
  });
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', source.viewBox.baseVal.width);
  copy.setAttribute('height', source.viewBox.baseVal.height);
  const namespace = 'http://www.w3.org/2000/svg';
  const style = document.createElementNS(namespace, 'style');
  style.textContent = diagramFontStyles;
  const background = document.createElementNS(namespace, 'rect');
  background.setAttribute('width', '100%');
  background.setAttribute('height', '100%');
  background.setAttribute('fill', getComputedStyle(source).getPropertyValue('--card').trim());
  copy.prepend(style, background);
  return new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' });
};

const WallpaperWallDrawing = ({ wall, wallIndex, plan, rollWidth, wallNames, labels }) => {
  const { t } = useTranslation();
  const id = useId().replaceAll(':', '');
  const drawing = useRef(null);
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);
  const download = async () => {
    if (downloading) return;
    setDownloading(true);
    setFailed(false);
    try {
      await document.fonts?.ready;
      const png = await svgBlobToPngBlob(wallpaperSvgBlob(drawing.current.querySelector('svg')));
      const url = URL.createObjectURL(png);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${wall.name.replace(/[^\p{L}\p{N}_-]/gu, '_')}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };
  const props = { wall, wallIndex, plan, rollWidth, wallNames, labels, interactive: true };
  return <section className="wallpaper-live-drawing">
    <div className="board-result-section-head">
      <h2 className="section-title">{wall.name}</h2>
      <div className="board-diagram-actions">
        <button type="button" className="btn btn-primary" onClick={modalTrigger(() => setOpen(true))}>{t('boardResultUi.enlarge')}</button>
        <button type="button" className="btn btn-primary" disabled={downloading} onClick={download}><Download /> {t('projectUi.downloadPng')}</button>
      </div>
    </div>
    <div className="wallpaper-live-elevation" ref={drawing}><WallElevation {...props} idPrefix={`${id}-`} /></div>
    <p className="wallpaper-drawing-caption">{t('wallpaperFlow.drawingCaption')}</p>
    {failed && <p role="alert" className="text-danger">{t('wallpaperFlow.pngFailed')}</p>}
    {open && <Modal title={wall.name} aria-label={t('wallpaperUi.elevationAria', { name: wall.name })} sheetStyle={{ maxWidth: '95vw' }} onClose={() => setOpen(false)}>
      <div className="diagram-inspection-scroll wallpaper-inspection" tabIndex={0} role="region" aria-label={t('wallpaperUi.elevationAria', { name: wall.name })}>
        <WallElevation {...props} idPrefix={`${id}-inspection-`} />
      </div>
    </Modal>}
  </section>;
};

export default WallpaperWallDrawing;
