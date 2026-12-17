import { describe, expect, it } from 'vitest';
import { buildBoardPlanHtml } from './boardPlanPrint';
import i18n from '../i18n';

const t = (key, values) => values?.number ? `${key} ${values.number}` : key;
const project = { material_type: 'Pine', board_thickness: 45, board_width: 95, parts_data: [{ name: 'Short rail', length: 600, quantity: 1 }], updated_at: '2026-11-13T00:00:00Z', optimization_result: { visualization: 'diagram', cut_list: [[600]], board_lengths_used: [2400] } };

describe('buildBoardPlanHtml', () => {
  it('prints the preparation targets once per plan, with distinct hatch patterns for project printing', () => {
    const print = id => buildBoardPlanHtml({
      ...project, id, board_width: 45,
      optimization_result: {
        ...project.optimization_result, cut_list: [[600], [600], [600], [600]],
        finished_profile: { thickness: 34, width: 24 },
      },
    }, i18n.getFixedT('en-GB'), 'en-GB');
    const doc = new DOMParser().parseFromString(print('first') + print('second'), 'text/html');
    const sections = doc.querySelectorAll('.board-prep-plan');
    expect(sections).toHaveLength(2);
    expect(sections[0].textContent).toContain('Prepare 4 boards');
    expect(sections[0].textContent).toContain('Plane to 34 mm thick');
    expect(sections[0].textContent).toContain('11 mm total across both faces');
    expect(sections[0].textContent).toContain('Rip or mill to 24 mm wide');
    expect(sections[0].textContent).toContain('21 mm total across both edges');
    expect(sections[0].querySelector('pattern').id).not.toEqual(sections[1].querySelector('pattern').id);
  });

  it('distinguishes purchased and finished profiles on the printed cutlist', () => {
    const html = buildBoardPlanHtml({
      ...project, optimization_result: { ...project.optimization_result, finished_profile: { thickness: 41, width: 38 } },
    }, t, 'en-GB');
    expect(html).toContain('boardPrep.stock</dt><dd>45 × 95 mm');
    expect(html).toContain('boardPrep.finished</dt><dd>41 × 38 mm');
  });

  it.each(['named rows', 'legacy map'])('preserves fractional profile, stock, and cuts from %s in Print', (format) => {
    const fractionalProject = {
      ...project, board_thickness: 44.8, board_width: 95.2,
      parts_data: format === 'legacy map' ? { '800.5': 1, '400.25': 1 } : [
        { name: 'Long rail', length: 800.5, quantity: 1 },
        { name: 'Short rail', length: 400.25, quantity: 1 },
      ],
      optimization_result: {
        ...project.optimization_result, cut_list: [[800.5], [400.25]],
        board_lengths_used: [2400.5, 1800.25],
      },
    };
    const doc = new DOMParser().parseFromString(buildBoardPlanHtml(fractionalProject, t, 'en-GB'), 'text/html');
    expect(doc.body.textContent).toContain('44,8 mm × 95,2 mm');
    expect(doc.body.textContent).toMatch(/1 × 2\s?400,5 mm, 1 × 1\s?800,25 mm/);
    const tables = doc.querySelectorAll('table');
    expect(tables).toHaveLength(3);
    expect(tables[1].previousElementSibling.textContent).toBe('workflow.boardNumber 1 · 2\u00a0400,5 mm');
    expect(tables[2].previousElementSibling.textContent).toBe('workflow.boardNumber 2 · 1\u00a0800,25 mm');
    expect(tables[0].textContent).toContain('800,5 mm');
    expect(tables[0].textContent).toContain('400,25 mm');
    expect(tables[1].textContent).toContain('800,5 mm');
    expect(tables[2].textContent).toContain('400,25 mm');
    expect(doc.body.textContent).not.toContain('801 mm');
  });

  it('prints the summary, diagram, and every board', () => {
    const html = buildBoardPlanHtml(project, t, 'en-GB');
    expect(html).not.toContain('board-prep-plan');
    expect(html).toContain('diagram');
    expect(html).toContain('workflow.boardNumber 1');
    expect(html).toContain('Short rail');
    expect(html).toContain('600 mm');
  });

  it('uses the single stock length of a legacy result and omits unavailable lengths', () => {
    const heading = result => {
      const html = buildBoardPlanHtml({ ...project, optimization_result: { cut_list: [[600]], ...result } }, t, 'en-GB');
      return new DOMParser().parseFromString(html, 'text/html').querySelector('section:last-child h2').textContent;
    };
    expect(heading({ optimal_board_length: 2400.5 })).toBe('workflow.boardNumber 1 · 2\u00a0400,5 mm');
    expect(heading({})).toBe('workflow.boardNumber 1');
  });
});
