import { serializeBoardPartLabels } from './api';

it('labels unambiguous named lengths but does not invent a shared source identity', () => {
  expect(serializeBoardPartLabels([
    { length: '1200', quantity: '2', name: 'Long rails' },
    { length: '1200', quantity: '1', name: 'Long rails' },
    { length: '800', quantity: '1', name: 'Front' },
    { length: '800', quantity: '1', name: 'Back' },
    { length: '450', quantity: '1', name: 'Short rail' },
    { length: '450', quantity: '1', name: '' },
  ])).toEqual({ 1200: 'Long rails' });
});
