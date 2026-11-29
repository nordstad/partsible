import { buildSnapshot, DETAIL_FIELDS, detailLabel, labelIn, selectionLead } from './catalogue';
import { formatMillimetres as mm } from './measurements';
import { cleanMaterial } from './materialLabel';

export const sheetSelectionDescription = (selection, thickness, language, catalogue, unspecified) => {
  const name = selectionLead(selection, language) || unspecified;
  const details = [...DETAIL_FIELDS, 'text'].map(field => {
    const value = selection.details?.[field];
    if (!value) return '';
    if (field === 'text' || field === 'grade') return value;
    if (catalogue) return detailLabel(catalogue, field, value, language);
    return selection.savedDetails?.[field] === value ? selection.detailLabels?.[field] || value : value;
  }).filter(Boolean);
  return { name, identity: `${name} · ${mm(thickness)} mm`, details: details.join(' · ') };
};

export const sheetSnapshot = (selection, thickness, language, catalogue) => {
  const snapshot = buildSnapshot(selection, language, { thickness });
  if (!snapshot) return null;
  return {
    ...snapshot,
    name: selectionLead(selection, language),
    thickness,
    detail_labels: Object.fromEntries(DETAIL_FIELDS.map(field => [
      field, catalogue
        ? detailLabel(catalogue, field, selection.details?.[field] || '', language)
        : selection.savedDetails?.[field] === selection.details?.[field]
          ? selection.detailLabels?.[field] || selection.details?.[field] || ''
          : selection.details?.[field] || '',
    ])),
  };
};

export const sheetProjectDescription = (project, unspecified, language = 'en') => {
  const snapshot = project.product;
  const name = snapshot
    ? labelIn(snapshot.labels, language) || snapshot.name
    : cleanMaterial(project.material_type) || unspecified;
  const details = [...DETAIL_FIELDS, 'text'].map(field => snapshot?.detail_labels?.[field] || snapshot?.details?.[field]).filter(Boolean).join(' · ');
  return {
    name, identity: `${name} · ${mm(project.sheet_thickness)} mm`, details,
    description: [name, details].filter(Boolean).join(' · '),
  };
};
