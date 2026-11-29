import { fireEvent, render, screen } from '@testing-library/react';
import { LanguageProvider } from '../contexts/LanguageContext';
import SheetPurchaseTable from './SheetPurchaseTable';

const project = {
  sheet_thickness: 18, material_type: 'Birch plywood',
  stock_options: {
    available_sheet_formats: [
      { id: 'large', width: 1200, height: 2500, price_per_sheet: 500 },
      { id: 'small', width: 1000, height: 1200 },
      { id: 'unused', width: 800, height: 800, price_per_sheet: 100 },
    ],
    pricing: { currency: 'SEK', vat_rate: 25, prices_include_vat: true },
  },
  optimization_result: { sheets: [
    { sheet_width: 1200, sheet_height: 2500 }, { sheet_width: 1000, sheet_height: 1200 },
  ] },
};

it('shows only purchased formats and correct known prices, never a partial total', () => {
  const onPrices = vi.fn();
  const { container } = render(<LanguageProvider><SheetPurchaseTable project={project} refined onAddStockPrices={onPrices} /></LanguageProvider>);
  expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(container.querySelectorAll('tbody tr')[0]).toHaveTextContent('500.00');
  expect(container.querySelectorAll('tbody tr')[1]).toHaveTextContent('—');
  expect(container.querySelector('.sheet-purchase-total')).toBeNull();
  expect(screen.getByText(/Some purchased sizes have no price/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Change prices' }));
  expect(onPrices).toHaveBeenCalledOnce();
  expect(container.querySelector('caption')).toHaveTextContent('Birch plywood · 18 mm');
  expect(container.querySelector('.sheet-purchase-material')).toBeNull();
});

it('shows a complete currency-qualified total from each actual format price', () => {
  const complete = structuredClone(project);
  complete.stock_options.available_sheet_formats[1].price_per_sheet = 350;
  const { container } = render(<LanguageProvider><SheetPurchaseTable project={complete} refined /></LanguageProvider>);
  expect(container.querySelector('.sheet-purchase-total')).toHaveTextContent('850.00 SEK');
  expect(screen.getByText(/including VAT/i)).toBeInTheDocument();
});
