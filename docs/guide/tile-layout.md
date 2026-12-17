# Tile layout

For laying rectangular tiles, planks or panels on a wall, floor, ceiling, or
other rectangular surface. Route: `/tile-layout`.

Tile layout starts with a repeating laying pattern and chooses a good grid
offset, rather than nesting unrelated rectangles. It returns several ranked
candidates so you can choose between edge cuts, symmetry, and fewer distinct
cuts.

## Inputs

### Surface

First choose what you are covering: **Wall**, **Floor** or **Ceiling**. The
calculation is the same for all three. The choice adapts the page to the job:

- **Wall:** ceramic, porcelain, natural stone and glass tiles; openings such as
  doors, windows, sockets, radiators and pipes. Starts with a 3 mm joint and
  no perimeter gap.
- **Floor:** ceramic, porcelain, natural stone, wood/parquet, laminate and
  vinyl; openings such as floor drains, columns, fixed cabinets, hearths and
  pipes. Starts with a 0 mm joint and a 10 mm expansion gap.
- **Ceiling:** ceiling panels, wood panels and plasterboard; openings such as
  light fittings, vents, hatches, columns and pipes. Starts with a 0 mm joint
  and no perimeter gap.

Every kind also offers a custom material. Switching kind changes only the
values you have not edited. The saved plan remembers the kind.

Enter the surface length and width in millimetres, as seen in the drawing:
length runs left to right and width top to bottom. Add openings for anything
that must remain uncovered. Each opening has an x/y position, width, height,
and optional label.

### Tile

Enter the tile's width and height. Enable **Allow the whole layout to run
turned 90°** when the tile has no directional grain or face and either
orientation is acceptable.

### Joint and bond

Choose the bond pattern from the picture gallery. Each swatch is drawn from the
tile width, tile height and joint you have entered, so you see your own tile in
each pattern (a 300 × 600 mm plank until you enter one). Use the magnifier on a
card for a large preview with a short description, and the arrows there to
browse every pattern. A pattern that does not suit your tile, such as
herringbone on a square tile, stays visible with a short note.

- **Joint** is the gap between tiles, in millimetres: grout for tiles, 0 for
  click planks, or the gap or grid between ceiling panels.
- **Perimeter gap** is expansion room at the surface edge, not grout. On a
  floor it is called the expansion gap. Once it is above 0 mm, tick the sides
  it applies to (top and bottom as drawn); untick a side where the tiles run
  tight to the edge, such as a countertop or a door threshold. **Different
  width per side** sets a separate width for each side instead. The diagram
  shows the gap as a hatched band on those sides with its width, and the header
  line repeats it beside the joint.
- **Stack** places tiles in a straight grid.
- **Running** offsets each row, like brickwork. Rows run along the tile's long
  side, so planks entered lengthwise in either direction stagger their end
  joints. The row offset is a percentage of that long side.
- **Diagonal** rotates the straight grid 45 degrees.
- **Herringbone** alternates tile direction by 90 degrees.
- **Diagonal herringbone** rotates the herringbone weave 45 degrees.
- **Double herringbone** uses paired planks in each arm of the weave.
- **Diagonal double herringbone** rotates the paired-plank weave 45 degrees.
- **Basketweave** lays square blocks of two or three tiles side by side,
  alternating horizontal and vertical blocks like a checkerboard. It needs a
  plank whose long side is about two or three times its short side: the block is
  square when the long side equals the tiles plus their joints. Tile sizes are
  usually nominal and ignore the joint (a 300 x 600 mm plank is 2:1), so any
  size within the joints of that fit is accepted, and the block is sized to the
  larger. Other shapes are rejected with an explanation.
- **Chevron** mitres the plank ends so neighbouring planks meet in a continuous
  V (herringbone keeps square ends). Each tile is a parallelogram with its long
  edges at 45 degrees and its ends cut vertical, so the end joints line up in
  columns. The joint is the gap measured square to the joint line. Chevron
  tiles come as left and right hand, so the layout warns you to buy both in
  equal numbers. Reuse of offcuts is not modelled for chevron, so the tile
  count is on the cautious side, and the whole-layout rotation option does not
  apply.

The offset percentage applies to running bond. Herringbone-family patterns,
basketweave and chevron do not use it.

### Sliver guard and breakage

- **Minimum edge piece width** flags cut pieces narrower than the supplied
  width. Leave it empty to disable the guard.
- **Breakage allowance** adds a percentage to the number of tiles to purchase.
- **Candidates to show** controls how many ranked layout options are returned.
- **Reuse offcuts** allows suitable leftover pieces to fill later cut positions.

## Running the plan

Click **Calculate layout** to generate candidates. The result first shows tiles
to buy, full pieces, cut pieces (including notched pieces), reused offcuts and
surface coverage. **Surface covered** measures coverage of the net surface,
not utilization of the purchased tiles.

The recommended candidate is only a starting point. Use the layout selector or
arrows to change it, or open **Compare layouts** for ranked alternatives and their
edge widths, purchase counts, coverage, cut sizes, slivers and symmetry. The
recommendation stays marked even when you choose another candidate.

Sliver warnings stay visible for the selected layout. **Edges & layout details**
shows the narrowest edge pieces and opposite-edge differences; lower differences
mean more balanced edges. Diagonal layouts show a narrowest cut span instead:
opposite-edge symmetry is not evaluated for them.

**Calculation details** retains the counts before allowance, cut/notch breakdown,
grid offsets, rotation and reuse/guard settings. **What to buy** includes breakage
allowance, rounded up. Optional prices add one total with currency and VAT basis.
Add/change prices returns to the existing price field without recalculating.

### Cut list and cut templates

Below the diagram, the cut list groups every cut piece by size, with a colour
and letter that match the diagram. Each cut piece has a **View cut** button
that opens a cut template:

- Keep the coloured part. Grey hatching marks waste and orange lines mark
  the cuts. The thin dimension lines show lengths in millimetres.
- Openings in rectangular pieces are hatched too. Use the measurements below
  and to the right of the tile to mark the opening's size and position.
- Diagonal layouts, including diagonal herringbone, show the cut polygon with
  the length of every edge instead.

Two pieces share a letter only when they are the same physical cut: the same
size, from the same tile orientation, with openings in the same places.
Mirror-image notches therefore get separate letters and templates.
Notched pieces show their letters on retained material outside the opening when
there is room. Their hatch is decorative: hover and click still target the piece.

Templates are drawn the way the layout is, from the piece's top-left corner,
and all lengths are whole millimetres that add up to the tile's size.
On small screens, **View the full diagram** opens the template at its original
size so you can read closely spaced measurements.

Diagram and cut-list highlights work in both directions. **Show in cut list**
returns from a template to its matching row. The complete diagram fits the screen,
including on phones; use **Enlarge** for intrinsic-size inspection and
**Download PNG** to export the selected diagram.

## Saving a plan

Name and save a selected layout to keep its inputs, chosen candidate, and
diagram on your instance. The tile layout page requires a signed-in local account
(the simple install has no sign-in); the `POST /api/tile-layout` endpoint can
be called without one.

## API

Use `POST /api/tile-layout`. The main request fields are:

```json
{
  "surface_width": 2400,
  "surface_height": 1200,
  "cutouts": [{"x": 1000, "y": 400, "width": 300, "height": 300, "label": "window"}],
  "tile": {"width": 300, "height": 600, "allow_rotation": false},
  "joint": {"joint_width": 3, "perimeter_gap": 0},
  "bond": {"pattern": "running", "offset_fraction": 0.5},
  "min_edge_cut": 100,
  "reuse_offcuts": true,
  "waste_percent": 10,
  "candidate_count": 5,
  "project_name": "Kitchen splashback"
}
```

Surface dimensions must be between 100 and 20,000 mm. Up to 20 cutouts are
accepted, and `candidate_count` may be between 1 and 20.
