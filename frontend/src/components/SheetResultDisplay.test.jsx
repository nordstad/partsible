import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider } from '../contexts/LanguageContext';
import SheetResultDisplay from './SheetResultDisplay';
import { svgBlobToPngBlob } from '../utils/svgToPng';

vi.mock('../utils/svgToPng', () => ({ svgBlobToPngBlob: vi.fn() }));

const result = {
  visualization: 'data:image/svg+xml;base64,PHN2Zy8+',
  sheet_visualizations: [
    'data:image/svg+xml;base64,PHN2Zy8xPg==',
    'data:image/svg+xml;base64,PHN2Zy8yPg==',
  ],
  sheets: [{
    sheet_width: 1200,
    sheet_height: 2500,
    efficiency: 51.9,
    parts_count: 1,
    parts: [{ part_id: 'shelf', width: 400, height: 200, x: 0, y: 0, rotated: false }],
  }, {
    sheet_width: 1200,
    sheet_height: 2500,
    efficiency: 42.5,
    parts_count: 1,
    parts: [{ part_id: 'side', width: 300, height: 200, x: 0, y: 0, rotated: false }],
  }],
};

describe('SheetResultDisplay', () => {
  it('preserves fractional dimensions and coordinates in exact placements and diagram descriptions', () => {
    const fractionalResult = {
      ...result,
      sheets: [{
        ...result.sheets[0],
        sheet_width: 1200.5,
        sheet_height: 2500.25,
        parts: [{ part_id: 'shelf', width: 800.5, height: 400.25, x: 3.125, y: 0.0625, rotated: false }],
      }],
    };
    render(
      <LanguageProvider>
        <SheetResultDisplay result={fractionalResult} />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Exact placements/i }));
    expect(screen.getByText('800,5 × 400,25')).toBeInTheDocument();
    expect(screen.getByText('3,125; 0,0625')).toBeInTheDocument();
    expect(screen.getByText(/320\s?400 mm²/)).toBeInTheDocument();
    expect(screen.queryByText('801 × 400')).not.toBeInTheDocument();
    expect(screen.getByAltText(/1\s?200,5 by 2\s?500,25 millimetres/i)).toBeInTheDocument();
  });

  it('keeps integer dimensions and zero coordinates readable', () => {
    render(
      <LanguageProvider>
        <SheetResultDisplay result={result} />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Exact placements/i }));
    expect(screen.getByText('400 × 200')).toBeInTheDocument();
    expect(screen.getAllByText('0; 0')).toHaveLength(2);
  });

  it('renders the sheet diagram inline with board-style actions', () => {
    render(
      <LanguageProvider>
        <SheetResultDisplay result={result} projectName="Test plan" />
      </LanguageProvider>,
    );

    expect(screen.getByAltText(/Sheet 1: 1\s?200 by 2\s?500 millimetres/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download all sheets/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View the full diagram/i })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Sheet by sheet/i })).toHaveValue('0');
  });

  it('opens the inline diagram when clicked', () => {
    render(
      <LanguageProvider>
        <SheetResultDisplay result={result} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Sheet 1: 1\s?200 by 2\s?500 millimetres/i }));

    expect(screen.getByRole('dialog', { name: /Sheet layout diagram/i })).toBeInTheDocument();
  });

  it('shows one selected sheet diagram at a time', () => {
    render(
      <LanguageProvider>
        <SheetResultDisplay result={result} />
      </LanguageProvider>,
    );

    fireEvent.change(screen.getByRole('combobox', { name: /Sheet by sheet/i }), { target: { value: '1' } });

    expect(screen.getByRole('combobox', { name: /Sheet by sheet/i })).toHaveValue('1');
    expect(screen.getByAltText(/Sheet 2: 1\s?200 by 2\s?500 millimetres/i)).toHaveAttribute('src', result.sheet_visualizations[1]);
  });

  it('downloads the all-sheet asset even when viewing the second sheet', () => {
    render(<LanguageProvider><SheetResultDisplay result={result} projectName="Workshop" /></LanguageProvider>);
    fireEvent.change(screen.getByRole('combobox', { name: /Sheet by sheet/i }), { target: { value: '1' } });
    let download;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      download = { href: this.href, name: this.download };
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download all sheets' }));
    expect(download).toEqual({ href: result.visualization, name: 'Workshop.svg' });
    click.mockRestore();
  });

  it('uses the approved live hierarchy, truthful sizes and selected-sheet enlargement', () => {
    const mixed = { ...result, sheets: [result.sheets[0], { ...result.sheets[1], sheet_width: 1000, sheet_height: 1200 }] };
    render(<LanguageProvider><SheetResultDisplay result={mixed} refined parts={[]} kerf={3} material="Birch · 18 mm" /></LanguageProvider>);
    expect(screen.getByRole('heading', { name: 'Cutting layout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All sheets · PNG' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    expect(screen.getByRole('img', { name: /Sheet 2: 1\s?000 by 1\s?200/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge' }));
    expect(screen.getByRole('dialog', { name: /Sheet 2.*1\s?000 × 1\s?200/ })).toBeInTheDocument();
    expect(screen.getByText('Show placements as text')).toBeInTheDocument();
  });

  it('exports the combined live artwork as PNG regardless of sheet selection', async () => {
    render(<LanguageProvider><SheetResultDisplay result={result} projectName="Workshop" refined /></LanguageProvider>);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } });
    const blob = new Blob(['png'], { type: 'image/png' });
    svgBlobToPngBlob.mockResolvedValue(blob);
    const source = new Blob(['svg'], { type: 'image/svg+xml' });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ blob: async () => source });
    const objectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:png-export');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let download;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { download = { href: this.href, name: this.download }; });
    fireEvent.click(screen.getByRole('button', { name: 'All sheets · PNG' }));
    await waitFor(() => expect(download).toEqual({ href: 'blob:png-export', name: 'Workshop.png' }));
    const svg = new TextDecoder().decode(Uint8Array.from(atob(fetchMock.mock.calls[0][0].split(',')[1]), char => char.charCodeAt(0)));
    expect(svg).toContain('S1 ·');
    expect(svg).toContain('S2 ·');
    expect(svgBlobToPngBlob).toHaveBeenCalledWith(source);
    expect(revoke).toHaveBeenCalledWith('blob:png-export');
    fetchMock.mockRestore(); objectUrl.mockRestore(); revoke.mockRestore(); click.mockRestore();
  });

  it('keeps the live PNG action retryable after a conversion failure', async () => {
    render(<LanguageProvider><SheetResultDisplay result={result} refined /></LanguageProvider>);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Synthetic export failure'));
    fireEvent.click(screen.getByRole('button', { name: 'All sheets · PNG' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Synthetic export failure');
    expect(screen.getByRole('button', { name: 'All sheets · PNG' })).toBeEnabled();
    fetchMock.mockRestore();
  });
});
