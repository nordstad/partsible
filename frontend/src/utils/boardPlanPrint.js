import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { boardCutHeading, boardSummaryRows } from '../components/BoardPlanDocument';
import BoardPreparation from '../components/BoardPreparation';
import { restoreBoardParts } from './boardParts';
import { printProjectPlans } from './printProject';
import { formatMillimetres } from './measurements';
import { sourceReference } from './partSource';

const h = createElement;
const mm = (value) => `${formatMillimetres(value)} mm`;

const BoardPlanPrint = ({ project, t, language }) => {
  const result = project.optimization_result;
  const parts = restoreBoardParts(project.parts_data);
  return h('div', { className: 'board-plan-print' }, [
    h('style', { key: 'style' }, `.board-plan-print section { margin: 0 0 9mm; } .board-plan-print h2 { margin: 0 0 4mm; font-size: 14pt; } .board-plan-print .plan-summary { display:grid; grid-template-columns:repeat(3,1fr); gap:3mm 6mm; margin:0; } .board-plan-print dt { color:#6b6a60; font-size:8pt; } .board-plan-print dd { margin:1mm 0 0; font-size:10pt; font-weight:700; } .board-plan-print img { display:block; max-width:100%; max-height:180mm; margin:0 auto; } .board-plan-print table { width:100%; border-collapse:collapse; margin-top:4mm; } .board-plan-print th,.board-plan-print td { padding:2mm; border-bottom:.2mm solid #e3e1d6; text-align:left; }`),
    h('section', { key: 'summary' }, [h('h2', { key: 'title' }, t('wallpaperUi.summaryTitle')), h('dl', { key: 'rows', className: 'plan-summary' }, boardSummaryRows(project, t, language).map(([term, value]) => h('div', { key: term }, [h('dt', { key: 'term' }, term), h('dd', { key: 'value' }, value)])))]),
    result.finished_profile && h('style', { key: 'prep-style' }, `
      .board-prep-plan { display:flex; align-items:center; justify-content:space-between; break-inside:avoid; }
      .board-prep-plan dt { color:inherit; font-size:11pt; font-weight:bold; margin-top:3mm; }
      .board-prep-plan dd { font-weight:normal; }
      .board-prep-plan .material-art { width:68mm; text-anchor:middle; font-size:14px; }
      .board-prep-plan .finished-size { paint-order:stroke; stroke:#eac18a; stroke-width:4px; }
    `),
    h(BoardPreparation, { key: 'prep', stock: { thickness: project.board_thickness, width: project.board_width }, result, t }),
    parts.length > 0 && h('section', { key: 'parts' }, [
      h('h2', { key: 'title' }, t('workflow.partsToCut')),
      h('table', { key: 'table', className: 'board-plan-parts' }, [
        h('thead', { key: 'head' }, h('tr', null, [
          h('th', { key: 'name' }, t('workflow.name')),
          h('th', { key: 'length' }, t('workflow.lengthMm')),
          h('th', { key: 'quantity' }, t('workflow.qty')),
        ])),
        h('tbody', { key: 'body' }, parts.map((part, index) => h('tr', { key: `${part.name}-${part.length}-${index}` }, [
          h('td', { key: 'name' }, [part.name || '—', part.source && h('p', { key: 'source' }, sourceReference(part))]),
          h('td', { key: 'length' }, mm(Number(part.length))),
          h('td', { key: 'quantity' }, part.quantity),
        ]))),
      ]),
    ]),
    result.visualization && h('section', { key: 'diagram' }, [h('h2', { key: 'title' }, t('ui.cuttingPlan')), h('img', { key: 'image', src: result.visualization, alt: '' })]),
    ...(result.cut_list || []).map((board, index) => h('section', { key: index }, [
      h('h2', { key: 'title' }, boardCutHeading(result, index, t)),
      h('table', { key: 'table' }, [
        h('thead', { key: 'head' }, h('tr', null, [
          h('th', { key: 'order' }, t('workflow.cutOrder')),
          h('th', { key: 'length' }, t('ui.lengthMm')),
        ])),
        h('tbody', { key: 'body' }, board.map((length, cutIndex) => h('tr', { key: cutIndex }, [
          h('th', { key: 'order' }, cutIndex + 1),
          h('td', { key: 'length' }, mm(Number(length))),
        ]))),
      ]),
    ])),
  ]);
};

export const buildBoardPlanHtml = (project, t, language) => renderToStaticMarkup(
  h(BoardPlanPrint, { project, t, language }),
  { identifierPrefix: project.id ? `board-${project.id}-` : '' },
);
export const printBoardPlan = (project, t, language) => printProjectPlans({ title: project.name, meta: '', paper: 'a4', plans: [{ name: project.name, facts: [], bodyHtml: buildBoardPlanHtml(project, t, language) }] });
