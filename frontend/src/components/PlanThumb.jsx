/*
  A saved plan's own cutting diagram, at thumbnail size — what makes a project
  look like a container with real things in it rather than a list of names.

  At index size draw the saved cuts without the export's labels and margins.
  Full inspections and plans without usable geometry fetch their own SVG.
*/

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadProjectImage } from '../utils/api';
import DiagramInspection from './DiagramInspection';
import { sheetPartColour } from '../utils/sheetPlanDiagram';

const boardSketch = (result, kerf) => {
  const rows = result?.cut_list?.slice(0, 4);
  if (!rows?.length || !rows.every(Array.isArray)) return null;
  const lengths = rows.map((_, i) => result.board_lengths_used?.[i] || result.optimal_board_length);
  if (!lengths.every(length => length > 0)) return null;
  const scale = 196 / Math.max(...lengths);
  const colours = new Map([...new Set(rows.flat())].map((length, i) => [length, sheetPartColour(i)]));
  return <svg viewBox={`0 0 198 ${rows.length * 21}`} aria-hidden="true">
    {rows.map((cuts, index) => {
      let x = 0;
      return <g key={index} transform={`translate(1 ${index * 21 + 2})`}>
        <rect width={lengths[index] * scale} height="17" fill="var(--ground-3)" />
        {cuts.map((length, i) => {
          const start = x;
          x += (Number(length) + kerf) * scale;
          return <rect key={i} x={start} width={length * scale} height="17" fill={colours.get(length)} />;
        })}
      </g>;
    })}
  </svg>;
};

const sheetSketch = sheet => {
  if (!sheet?.parts?.length || !sheet.sheet_width || !sheet.sheet_height) return null;
  const { sheet_width: width, sheet_height: height, parts } = sheet;
  const rotate = width < height;
  return <svg viewBox={`0 0 ${Math.max(width,height)} ${Math.min(width,height)}`} aria-hidden="true">
    <g transform={rotate ? `translate(${height} 0) rotate(90)` : undefined}>
      <rect width={width} height={height} fill="var(--ground-3)" />
      {parts.map((part, i) => <rect key={i} x={part.x} y={part.y} width={part.width} height={part.height}
        fill={sheetPartColour(i)} />)}
    </g>
  </svg>;
};

const PlanThumb = ({ project, inspect = false, alt = '' }) => {
  if (!inspect) {
    const result = project.optimization_result;
    const drawing = project.projectType === 'board' ? boardSketch(result, Number(project.saw_blade_width) || 0)
      : project.projectType === 'sheet' && sheetSketch(result?.sheets?.[0]);
    if (drawing) return <span className="thumb">{drawing}</span>;
  }
  return <SavedImage project={project} inspect={inspect} alt={alt} />;
};

const SavedImage = ({ project, alt, inspect }) => {
  const { t } = useTranslation();
  const [url, setUrl] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setUrl(null);
    setMissing(false);

    if (!(project.has_svg_image || project.cutlist_image)) {
      setMissing(true);
      return undefined;
    }

    let objectUrl;
    let live = true;

    downloadProjectImage(project.id, project.projectType)
      .then((blob) => {
        if (!live) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (live) setMissing(true);
      });

    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [project.id, project.projectType, project.has_svg_image, project.cutlist_image]);

  if (inspect && url) return <DiagramInspection src={url} alt={alt} dialogLabel={project.name}
    label={`${t('boardResultUi.enlarge')}: ${project.name}`} className="project-drawing" />;

  // No branch for "loading": the empty frame is the plate-paper fill behind
  // every state, so an arriving diagram fades onto it instead of replacing a
  // spinner that was never part of the plan.
  return (
    <span className="thumb">
      {url && <img className="thumb-img" src={url} alt={alt} />}
       {missing && <span className="thumb-none">{t('ui.noDiagramSaved')}</span>}
    </span>
  );
};

export default PlanThumb;
