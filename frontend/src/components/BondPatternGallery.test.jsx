import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { LanguageProvider } from '../contexts/LanguageContext';
import BondPatternGallery from './BondPatternGallery';

const Harness = ({ initial = 'running', tileWidth = '300', tileHeight = '600', onPick }) => {
  const [value, setValue] = useState(initial);
  const [offset, setOffset] = useState(50);
  return (
    <LanguageProvider>
      <span id="tile-bond-label">Bond pattern</span>
      <BondPatternGallery
        value={value}
        onChange={(pattern) => { setValue(pattern); onPick?.(pattern); }}
        tileWidth={tileWidth} tileHeight={tileHeight} joint="3"
        offsetPercent={offset} onOffsetPercentChange={(next) => setOffset(next)}
      />
    </LanguageProvider>
  );
};

const IDS = {
  Stack: 'stack', Running: 'running', Diagonal: 'diagonal', Herringbone: 'herringbone',
  'Double herringbone': 'double_herringbone', 'Diagonal herringbone': 'diagonal_herringbone',
  'Diagonal double herringbone': 'diagonal_double_herringbone', Basketweave: 'basketweave', Chevron: 'chevron',
};
const radio = (name) => document.getElementById(`tile-bond-${IDS[name]}`);

describe('BondPatternGallery', () => {
  it('shows every pattern as a radio inside one labelled group', () => {
    render(<Harness />);
    const group = screen.getByRole('radiogroup', { name: 'Bond pattern' });
    expect(within(group).getAllByRole('radio')).toHaveLength(9);
    expect(radio('Running')).toBeChecked();
    expect(radio('Stack')).not.toBeChecked();
    expect(radio('Diagonal')).toHaveAccessibleName('Diagonal, Tiles rotated 45°');
  });

  it('chooses a pattern with a click', () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    fireEvent.click(radio('Herringbone'));
    expect(onPick).toHaveBeenCalledWith('herringbone');
    expect(radio('Herringbone')).toBeChecked();
  });

  it('moves the choice with the arrow keys and wraps around', () => {
    render(<Harness initial="stack" />);
    fireEvent.keyDown(radio('Stack'), { key: 'ArrowLeft' });
    expect(radio('Chevron')).toBeChecked();
    fireEvent.keyDown(radio('Chevron'), { key: 'ArrowRight' });
    expect(radio('Stack')).toBeChecked();
  });

  it('keeps only the chosen pattern in the tab order', () => {
    render(<Harness initial="diagonal" />);
    const tabbable = screen.getAllByRole('radio').filter((item) => item.tabIndex === 0);
    expect(tabbable).toEqual([radio('Diagonal')]);
  });

  it('notes which patterns do not suit a square tile, and keeps them visible', () => {
    render(<Harness tileWidth="300" tileHeight="300" />);
    expect(within(radio('Herringbone')).getByText('Needs rectangular tiles')).toBeInTheDocument();
    expect(within(radio('Chevron')).getByText('Needs rectangular tiles')).toBeInTheDocument();
    expect(radio('Herringbone')).toHaveAccessibleDescription('Needs rectangular tiles');
    expect(within(radio('Stack')).queryByText('Needs rectangular tiles')).not.toBeInTheDocument();
  });

  it('notes basketweave only for tiles that cannot make a square block', () => {
    const { unmount } = render(<Harness tileWidth="300" tileHeight="600" />);
    expect(within(radio('Basketweave')).queryByText(/Needs tiles about/)).not.toBeInTheDocument();
    unmount();
    render(<Harness tileWidth="300" tileHeight="450" />);
    expect(within(radio('Basketweave')).getByText('Needs tiles about 2:1 or 3:1')).toBeInTheDocument();
    expect(within(radio('Stack')).queryByText(/Needs/)).not.toBeInTheDocument();
  });

  it('shows no note before a tile is entered', () => {
    render(<Harness tileWidth="" tileHeight="" />);
    expect(screen.queryByText('Needs rectangular tiles')).not.toBeInTheDocument();
  });

  describe('large preview', () => {
    const open = (name) => fireEvent.click(screen.getByRole('button', { name: `Enlarge ${name}` }));

    it('opens from the magnifier and describes the pattern', () => {
      render(<Harness />);
      open('Diagonal');
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Diagonal' })).toBeInTheDocument();
      expect(within(dialog).getByText('Pattern 3 of 9')).toBeInTheDocument();
      expect(within(dialog).getByText('Diamonds')).toBeInTheDocument();
    });

    it('does not change the choice just by looking', () => {
      render(<Harness />);
      open('Diagonal');
      fireEvent.click(screen.getByRole('button', { name: 'Close' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(radio('Running')).toBeChecked();
    });

    it('browses all patterns with the arrows and wraps', () => {
      render(<Harness />);
      open('Stack');
      fireEvent.click(screen.getByRole('button', { name: 'Previous pattern' }));
      expect(screen.getByRole('heading', { name: 'Chevron' })).toBeInTheDocument();
      fireEvent.keyDown(screen.getByRole('button', { name: 'Next pattern' }), { key: 'ArrowRight' });
      expect(screen.getByRole('heading', { name: 'Stack' })).toBeInTheDocument();
    });

    it('uses the pattern being viewed', () => {
      const onPick = vi.fn();
      render(<Harness onPick={onPick} />);
      open('Double herringbone');
      fireEvent.click(screen.getByRole('button', { name: 'Use this pattern' }));
      expect(onPick).toHaveBeenCalledWith('double_herringbone');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(radio('Double herringbone')).toBeChecked();
    });

    it('cannot re-select the pattern already in use', () => {
      render(<Harness />);
      open('Running');
      expect(screen.getByRole('button', { name: 'Selected' })).toBeDisabled();
    });

    it('edits the row offset for Running only', () => {
      render(<Harness />);
      open('Running');
      const field = screen.getByRole('spinbutton', { name: /Row offset/ });
      fireEvent.change(field, { target: { value: '33' } });
      expect(field).toHaveValue(33);
      fireEvent.click(screen.getByRole('button', { name: 'Next pattern' }));
      expect(screen.queryByRole('spinbutton', { name: /Row offset/ })).not.toBeInTheDocument();
    });

    it('explains a mismatch with the entered tile', () => {
      render(<Harness tileWidth="300" tileHeight="310" />);
      open('Herringbone');
      expect(within(screen.getByRole('dialog')).getByText(/nearly square/)).toBeInTheDocument();
    });
  });
});
