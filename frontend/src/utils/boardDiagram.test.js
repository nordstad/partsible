import { localizeBoardDiagram } from './boardDiagram';

const encode = text => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
const decode = url => new DOMParser().parseFromString(decodeURIComponent(escape(atob(url.split(',')[1]))), 'image/svg+xml');
const t = key => ({ 'ui.offcut': 'Restbit', 'workflow.cutOrder': 'Kapprekkefølge' })[key];

it('localizes semantic labels only and retains names and geometry', () => {
  const input = encode('<svg xmlns="http://www.w3.org/2000/svg"><rect x="24" width="160"/><text class="offcut-label" data-length="144">Offcut 144 mm</text><text class="part-name">Offcut café &amp; rail</text><text class="cut-schedule-title">Cut order</text></svg>');
  const svg = decode(localizeBoardDiagram(input, t));
  expect(svg.querySelector('.offcut-label').textContent).toBe('Restbit 144 mm');
  expect(svg.querySelector('.part-name').textContent).toBe('Offcut café & rail');
  expect(svg.querySelector('.cut-schedule-title').textContent).toBe('Kapprekkefølge');
  expect(svg.querySelector('rect').getAttribute('width')).toBe('160');
  expect(svg.querySelector('style').textContent.match(/@font-face/g)).toHaveLength(6);
  expect(decode(input).querySelector('.offcut-label').textContent).toBe('Offcut 144 mm');
});

it('leaves non-SVG and malformed images untouched', () => {
  expect(localizeBoardDiagram('data:image/png;base64,AA', t)).toBe('data:image/png;base64,AA');
  const invalid = encode('<not-an-svg/>');
  expect(localizeBoardDiagram(invalid, t)).toBe(invalid);
});
