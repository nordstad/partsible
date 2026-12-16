import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '../i18n';
import RoomOverview from './RoomOverview';
import { WallElevation } from './WallpaperOptimizer';

const wall = (name, width) => ({ name, width_top: width, width_middle: width, width_bottom: width });
const corners = (count, kind = 'inside') => Array.from({ length: count }, () => ({ kind }));

describe('RoomOverview', () => {
  it.each([[4000, 4000], [6000, 4000], [12000, 1000]])('fits the canvas to a %s × %s room without shrinking its labels into a thumbnail', (width, height) => {
    const walls = [wall('North', width), wall('East', height), wall('South', width), wall('West', height)];
    render(<RoomOverview walls={walls} corners={corners(3)} />);
    const [, , viewWidth, viewHeight] = screen.getByRole('img').getAttribute('viewBox').split(' ').map(Number);
    expect(Math.max(viewWidth, viewHeight)).toBe(340);
    expect((viewWidth - 80) / (viewHeight - 80)).toBeCloseTo(width / height);
    if (width / height > 3) expect(screen.getByLabelText('Wall numbers')).toHaveTextContent(`${width} mm`);
    else expect(screen.getAllByTestId('wall-length')).toHaveLength(4);
  });
  it('labels an open run and shows wall names directly', () => {
    render(<RoomOverview walls={[wall('North', 2400), wall('East', 1000), wall('South', 2400)]} corners={corners(2)} plan={{ strips: [] }} />);

    expect(screen.getByText(/Open wall run/)).toBeInTheDocument();
    expect(screen.getByText('North')).toBeInTheDocument();
    expect(screen.queryByLabelText('Wall numbers')).not.toBeInTheDocument();
  });

  it('marks the closure gap of a closed room that does not close', () => {
    const walls = [wall('A', 2400), wall('B', 1000), wall('C', 2400), wall('D', 900)];
    render(<RoomOverview walls={walls} corners={corners(4)} closed plan={{ strips: [], closure: { valid: false, gap: 100 } }} />);

    expect(screen.getByTestId('closure-gap')).toBeInTheDocument();
    expect(screen.getByText(/Closed room/)).toBeInTheDocument();
  });

  it('does not mark a gap for a closed room that closes', () => {
    const walls = [wall('A', 2400), wall('B', 1000), wall('C', 2400), wall('D', 1000)];
    render(<RoomOverview walls={walls} corners={corners(4)} closed plan={{ strips: [], closure: { valid: true, gap: 0 } }} />);

    expect(screen.queryByTestId('closure-gap')).not.toBeInTheDocument();
  });

  it('uses numbered markers and a legend for many walls', () => {
    const walls = Array.from({ length: 15 }, (_, index) => wall(`Wall ${index + 1}`, 2000));
    render(<RoomOverview walls={walls} corners={corners(14)} plan={{ strips: [] }} />);

    expect(screen.getByLabelText('Wall numbers').querySelectorAll('li')).toHaveLength(15);
    expect(screen.getByText('15', { selector: 'text' })).toBeInTheDocument();
  });

  it('describes separate wall runs', () => {
    const walls = [wall('A', 2000), wall('B', 2000), wall('C', 2000)];
    render(<RoomOverview walls={walls} corners={[{ kind: 'inside' }, { kind: 'none' }]} plan={{ strips: [] }} />);

    expect(screen.getByText(/2 separate wall runs/)).toBeInTheDocument();
  });

  it('shows each wall length in mm and says when a wall has no wallpaper', () => {
    const walls = [wall('A', 2400), { ...wall('B', 1000), skip: true }, wall('C', 2400)];
    render(<RoomOverview walls={walls} corners={corners(2)} plan={{ strips: [] }} />);

    expect(screen.getAllByTestId('wall-length').map((node) => node.textContent)).toEqual(['2400 mm', '1000 mm · no wallpaper', '2400 mm']);
  });

  it('lists wall lengths in the legend for many walls', () => {
    const walls = Array.from({ length: 7 }, (_, index) => wall(`Wall ${index + 1}`, 2000));
    render(<RoomOverview walls={walls} corners={corners(6)} plan={{ strips: [] }} />);

    expect(screen.getByLabelText('Wall numbers')).toHaveTextContent('Wall 1 · 2000 mm');
  });

  it('selects a wall by click and keyboard', () => {
    const onSelectWall = vi.fn();
    render(<RoomOverview walls={[wall('North', 2400), wall('East', 1000)]} corners={corners(1)} plan={{ strips: [] }} activeWallIndex={0} onSelectWall={onSelectWall} />);

    const eastControls = screen.getAllByRole('button', { name: 'Show East' });
    fireEvent.click(eastControls[0]);
    fireEvent.keyDown(eastControls[1], { key: 'Enter' });

    expect(onSelectWall).toHaveBeenNthCalledWith(1, 1);
    expect(onSelectWall).toHaveBeenNthCalledWith(2, 1);
  });

  it('moves labels into a key on a 12 m wall with narrow strips', () => {
    const longWall = { ...wall('Wall A', 12000), height_left: 2400, height_middle: 2400, height_right: 2400 };
    const strips = Array.from({ length: 23 }, (_, index) => ({
      number: index + 1,
      wall_index: 0,
      x_start: index * 521.75,
      x_end: Math.min(12000, (index + 1) * 521.75),
    }));
    const pieces = strips.map((strip, index) => ({ id: `piece-${strip.number}`, strip_number: strip.number, wall_index: 0, y_start: 0, y_end: index === 0 ? 1200 : 2400 }));

    render(<WallElevation wall={longWall} wallIndex={0} plan={{ strips, pieces }} wallNames={['Wall A']} />);

    expect(screen.getByTestId('wallpaper-strip-key')).toHaveTextContent('S1Finished width: 521,75 mmFinished height: 1200 mm');
    expect(screen.getByTestId('wallpaper-strip-key')).not.toHaveTextContent('piece-1');
    expect(screen.getAllByTestId('strip-id')).toHaveLength(23);
    expect(screen.queryByTestId('piece-id')).not.toBeInTheDocument();
    expect(screen.getByTestId('partial-piece')).not.toHaveTextContent('1200 mm piece');
  });

  it('keeps every strip identified when just the final strip needs a leader', () => {
    const measured = { ...wall('Wall A', 5000), height_left: 2200, height_middle: 2200, height_right: 2200 };
    const strips = Array.from({ length: 10 }, (_, index) => ({
      number: index + 1, wall_index: 0, x_start: index * 530, x_end: Math.min(5000, (index + 1) * 530), top_height: 2200,
    }));
    render(<WallElevation wall={measured} wallIndex={0} plan={{ strips, pieces: [] }} wallNames={['Wall A']} />);
    expect(screen.getAllByTestId('strip-id').map(node => node.textContent)).toEqual(strips.map(strip => `S${strip.number}`));
    expect(screen.getAllByTestId('strip-label-leader')).toHaveLength(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('distinguishes a trimmed strip, a corner allowance and a continuous strip', () => {
    const measured = { ...wall('Wall A', 1300), height_left: 2400, height_middle: 2400, height_right: 2400 };
    const segment = (x_start, x_end, wall_index = 0) => ({ wall_index, x_start, x_end, top_height: 2400 });
    const strips = [
      { number: 1, segments: [segment(0, 170, 1), segment(0, 360)] },
      { number: 2, segments: [segment(360, 890)] },
      { number: 3, segments: [segment(890, 1300)], return_overlap: 15, return_wall_index: 1 },
    ];
    const props = { wall: measured, wallIndex: 0, rollWidth: 530, wallNames: ['Wall A', 'Wall B'] };
    const { rerender } = render(<WallElevation {...props} plan={{ strips, pieces: [] }} />);
    expect(screen.getByText(/Matching colours at a corner/)).toBeInTheDocument();
    expect(screen.getByText('S3: keep 425 mm — 410 mm on this wall plus 15 mm around the corner.')).toBeInTheDocument();
    expect(screen.queryByText(/trim the coloured strip/)).not.toBeInTheDocument();
    rerender(<WallElevation {...props} plan={{ strips: [{ number: 3, segments: [segment(890, 1300)] }], pieces: [] }} />);
    expect(screen.getByText('S3: trim the coloured strip to 410 mm wide.')).toBeInTheDocument();
  });

  it('links diagram and key selection by keyboard and pointer', () => {
    const measured = { ...wall('Wall A', 1000), height_left: 2400, height_middle: 2400, height_right: 2400 };
    const plan = { strips: [{ number: 7, wall_index: 0, x_start: 0, x_end: 530, top_height: 2400 }], pieces: [] };
    render(<WallElevation wall={measured} wallIndex={0} plan={plan} wallNames={['Wall A']} interactive />);
    const diagram = screen.getByRole('button', { name: 'Highlight S7' });
    const key = screen.getByRole('button', { name: /S7.*Finished width/ });
    fireEvent.keyDown(diagram, { key: 'Enter' });
    expect(key).toHaveAttribute('aria-pressed', 'true');
    expect(diagram).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(key);
    expect(diagram).toHaveAttribute('aria-pressed', 'false');
    fireEvent.mouseEnter(key);
    expect(diagram).toHaveClass('is-highlighted');
    fireEvent.mouseLeave(key);
    expect(diagram).not.toHaveClass('is-highlighted');
  });

  it('retains split-piece identities even when another strip is narrow', () => {
    const measured = { ...wall('Wall A', 1000), height_left: 2400, height_middle: 2400, height_right: 2400 };
    const plan = {
      strips: [
        { number: 1, wall_index: 0, x_start: 0, x_end: 980, top_height: 2400 },
        { number: 2, wall_index: 0, x_start: 980, x_end: 1000, top_height: 2400 },
      ],
      pieces: [
        { id: 'upper', strip_number: 1, wall_index: 0, y_start: 1800, y_end: 2400 },
        { id: 'lower', strip_number: 1, wall_index: 0, y_start: 0, y_end: 900 },
      ],
    };
    render(<WallElevation wall={measured} wallIndex={0} plan={plan} wallNames={['Wall A']} />);
    expect(screen.getAllByTestId('strip-id').map(node => node.textContent)).toEqual(['S1', 'S2']);
    expect(screen.getAllByTestId('piece-id').map(node => node.textContent)).toEqual(['S1a', 'S1b']);
  });
});
