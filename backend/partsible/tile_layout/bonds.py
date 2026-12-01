"""
Bond (laying pattern) generators.

A BondGenerator turns a chosen start offset into a raw, pre-clip lattice of
tile positions covering (at least) the whole surface. Clipping against the
surface boundary and cutouts happens afterwards in geometry.place_and_clip —
a bond generator only needs to know about the tile pitch and its own
row/column shift rule.

Adding a new bond (herringbone, diagonal — see .plans/tile-layout.md phase 4)
means adding a new class here. geometry.py, scoring.py and offcuts.py do not
need to change: that is the whole point of this seam. Herringbone (below)
holds to this — it is built entirely from axis-aligned rectangles, so
place_and_clip's existing rectangle-clip logic applies unchanged. Diagonal
(also below) needed real additions to geometry.py (polygon clipping),
scoring.py (a caliper-width metric), and offcuts.py (triangle-pair
matching) — see .plans/tile-layout.md Phase 4b for that design — but this
module itself still holds to the seam: every bond emits RawPlacement values,
while the solver owns the normalization into geometry clipping calls.
"""

import math
from collections.abc import Iterator
from dataclasses import dataclass
from enum import Enum
from typing import Protocol

from .geometry import JointSpec, Surface, Tile

_C45 = math.sqrt(2) / 2  # cos(45deg) == sin(45deg)


def _index_range(offset: float, pitch: float, extent: float, span: float) -> range:
    """The range of integer lattice indices i such that a tile of size
    `extent` placed at `offset + i * pitch` could intersect [0, span]."""
    i_min = math.floor((0 - extent - offset) / pitch) - 1
    i_max = math.ceil((span - offset) / pitch) + 1
    return range(int(i_min), int(i_max) + 1)


class PlacementAnchor(str, Enum):
    """Which point in a raw placement the coordinates identify."""

    TOP_LEFT = "top_left"
    CENTER = "center"
    POLYGON = "polygon"


@dataclass(frozen=True)
class RawPlacement:
    """A bond's placement before clipping.

    Axis-aligned placements use a top-left anchor and ``rotated`` to describe
    the tile's 90-degree orientation. Angled placements use a center anchor,
    explicit dimensions, and an angle. Keeping those meanings in named fields
    prevents the solver from interpreting a tuple position differently for
    each bond implementation.
    """

    x: float
    y: float
    anchor: PlacementAnchor
    rotated: bool = False
    width: float | None = None
    height: float | None = None
    angle_degrees: float | None = None
    points: tuple[tuple[float, float], ...] | None = None

    @classmethod
    def polygon(
        cls,
        points: tuple[tuple[float, float], ...],
        width: float,
        height: float,
        angle_degrees: float,
    ) -> "RawPlacement":
        """A convex piece given by its corners (counter-clockwise), for tiles
        that are not rectangles. ``width`` x ``height`` are the tile's nominal
        long x short side, ``angle_degrees`` the direction of its long axis;
        the centre is the corners' average."""
        return cls(
            x=sum(p[0] for p in points) / len(points),
            y=sum(p[1] for p in points) / len(points),
            anchor=PlacementAnchor.POLYGON,
            width=width,
            height=height,
            angle_degrees=angle_degrees,
            points=tuple(points),
        )

    @classmethod
    def top_left(cls, x: float, y: float, rotated: bool = False) -> "RawPlacement":
        return cls(x=x, y=y, anchor=PlacementAnchor.TOP_LEFT, rotated=rotated)

    @classmethod
    def center(
        cls, x: float, y: float, width: float, height: float, angle_degrees: float
    ) -> "RawPlacement":
        return cls(
            x=x,
            y=y,
            anchor=PlacementAnchor.CENTER,
            width=width,
            height=height,
            angle_degrees=angle_degrees,
        )


class BondGenerator(Protocol):
    """Generates raw (pre-clip) tile positions for one candidate offset."""

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        """Yield typed placements whose raw footprint could overlap the surface."""
        ...


@dataclass(frozen=True)
class StackBond:
    """Grid bond: every row and column aligned, 0% offset between rows."""

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        pitch_x = tile.width + joint.joint_width
        pitch_y = tile.height + joint.joint_width

        for j in _index_range(offset_y, pitch_y, tile.height, surface.height):
            y = offset_y + j * pitch_y
            for i in _index_range(offset_x, pitch_x, tile.width, surface.width):
                x = offset_x + i * pitch_x
                yield RawPlacement.top_left(x, y)


@dataclass(frozen=True)
class RunningBond:
    """Running/brick bond: rows run along the tile's long side, and each row
    j is shifted along that side by (j * offset_fraction * long side) mod
    pitch relative to row 0. For a landscape or square tile the rows are
    horizontal; for a portrait tile (a plank laid along y) they are vertical
    columns, so end joints stagger instead of lining up across the surface.

    offset_fraction=0.5 is a standard brick bond (alternates 0%/50% every
    other row); offset_fraction=1/3 is a third bond (cycles through three
    row positions); any fraction in (0, 1) is accepted.
    """

    offset_fraction: float = 0.5

    def __post_init__(self):
        if not (0.0 < self.offset_fraction < 1.0):
            raise ValueError("offset_fraction must be between 0 and 1 (exclusive)")

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        pitch_x = tile.width + joint.joint_width
        pitch_y = tile.height + joint.joint_width

        if tile.height > tile.width:
            for i in _index_range(offset_x, pitch_x, tile.width, surface.width):
                x = offset_x + i * pitch_x
                column_shift = (i * self.offset_fraction * tile.height) % pitch_y
                column_offset_y = offset_y + column_shift
                for j in _index_range(
                    column_offset_y, pitch_y, tile.height, surface.height
                ):
                    y = column_offset_y + j * pitch_y
                    yield RawPlacement.top_left(x, y)
            return

        for j in _index_range(offset_y, pitch_y, tile.height, surface.height):
            y = offset_y + j * pitch_y
            row_shift = (j * self.offset_fraction * tile.width) % pitch_x
            row_offset_x = offset_x + row_shift
            for i in _index_range(row_offset_x, pitch_x, tile.width, surface.width):
                x = row_offset_x + i * pitch_x
                yield RawPlacement.top_left(x, y)


@dataclass(frozen=True)
class HerringboneBond:
    """90-degree herringbone weave: every tile alternates 90 degrees from its
    neighbors, still axis-aligned (no 45-degree cuts) — the common "straight
    herringbone" plank-tile pattern, as opposed to mitred "chevron".

    Built from a 2-tile motif (one tile in each orientation) repeated on a
    2D lattice. Unlike stack/running bond, this works for *any* tile aspect
    ratio, not just the classic 2:1 plank — verified constructively (see
    .plans/tile-layout.md): with short side s = min(width, height), long
    side l = max(width, height), and joint width g, the motif

        H tile: (l wide, s tall) at the motif origin
        V tile: (s wide, l tall) at (l + g, 0)

    repeats via translation vectors
        T1 = (l + s + 2g, l - s - g)   — advances along one diagonal run
        T2 = (-(s + g), s + g)         — steps to the next parallel run

    and tiles the plane with a uniform gap g between every adjacent tile,
    no overlaps and no gaps, for any s, l > 0 and g >= 0. This was verified
    numerically (zero pairwise overlaps, max residual gap ~ g/2, the
    expected distance to the nearest edge at the center of a grout line)
    before being written here, not just asserted.
    """

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        g = joint.joint_width
        wide = tile.width >= tile.height
        s, l = (tile.height, tile.width) if wide else (tile.width, tile.height)

        # place_and_clip computes a placed tile's (w, h) as
        # (tile.height, tile.width) if rotated else (tile.width, tile.height).
        # Map "H" (l wide, s tall) and "V" (s wide, l tall) to whichever of
        # rotated True/False actually produces that shape for this tile.
        h_rotated = not wide
        v_rotated = wide

        t1x, t1y = l + s + 2 * g, l - s - g
        t2x, t2y = -(s + g), s + g

        # T1 and T2 advance by very different magnitudes (T1 ~ l, T2 ~ s),
        # so a single shared margin sized for the smaller one (T2) wastes a
        # lot of iterations in the T1 direction — margins are computed per
        # axis instead, each just large enough that stepping by that
        # vector's own magnitude comfortably covers the surface's diagonal.
        diagonal = surface.width + surface.height
        margin_i = math.ceil(diagonal / max(abs(t1x), abs(t1y), 1e-6)) + 3
        margin_j = math.ceil(diagonal / max(abs(t2x), abs(t2y), 1e-6)) + 3

        for i in range(-margin_i, margin_i):
            for j in range(-margin_j, margin_j):
                ox = offset_x + i * t1x + j * t2x
                oy = offset_y + i * t1y + j * t2y
                yield RawPlacement.top_left(ox, oy, h_rotated)
                yield RawPlacement.top_left(ox + l + g, oy, v_rotated)


@dataclass(frozen=True)
class DiagonalBond:
    """45-degree "set on point" bond: every tile is a w x h rectangle
    rotated 45 degrees about its own center (see
    geometry.place_and_clip_diagonal), all in the same fixed orientation —
    unlike herringbone, this bond does not mix two 90-degree orientations
    within one lattice. A non-square tile's other diagonal orientation is
    reached the normal way: the pattern-level rotation search in
    solver._orientations swaps tile.width/height for a second full search
    pass, exactly like stack/running bond — this class doesn't need to
    know about that.

    Built the easy way: generate a plain rectangular lattice in a
    coordinate frame rotated -45 degrees relative to the surface ("local"
    space, where the tiles are just axis-aligned w x h rectangles on a
    regular grid, exactly like StackBond), then rotate each lattice
    point's center back into surface space by +45 degrees before handing
    it to place_and_clip_diagonal. Rotation is an isometry, so a joint gap
    of g between adjacent tiles in local space is still exactly g in
    surface space once rotated — no herringbone-style from-scratch
    translation-vector derivation is needed here, and no restriction on
    tile aspect ratio either.

    offset_x/offset_y are consumed as the *local*-frame offset, over the
    same pitch_x = tile.width + joint_width, pitch_y = tile.height +
    joint_width every bond is already sampled over in solver.py — so the
    solver's existing generic offset-sampling grid works unchanged for
    this bond too. There is, however, no meaningful "full tile flush with
    a straight corner" canonical candidate for a 45-degree tile against a
    90-degree corner (geometrically impossible, not just unconsidered), so
    solver.py skips canonical-candidate injection for this bond and relies
    on the sampled grid alone — see solve_tile_layout.
    """

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        pitch_lx = tile.width + joint.joint_width
        pitch_ly = tile.height + joint.joint_width

        # A local-space step's *world-space* magnitude equals its local
        # pitch exactly (rotation preserves distance), so each axis gets
        # its own margin sized off its own pitch. Unlike herringbone's
        # generic width+height bound, this lattice's two directions are
        # each exactly 45 degrees off-axis, so the exact (not merely safe)
        # required span is the surface rectangle's projection onto either
        # direction: (width + height) / sqrt(2) -- tighter by a factor of
        # sqrt(2) than the Manhattan bound, which matters here since every
        # raw position costs a polygon clip, not a cheap rectangle clip.
        diagonal = (surface.width + surface.height) * _C45
        margin_i = math.ceil(diagonal / pitch_lx) + 3
        margin_j = math.ceil(diagonal / pitch_ly) + 3

        for j in range(-margin_j, margin_j):
            ly = offset_y + j * pitch_ly
            for i in range(-margin_i, margin_i):
                lx = offset_x + i * pitch_lx
                cx = _C45 * (lx - ly)
                cy = _C45 * (lx + ly)
                yield RawPlacement.center(cx, cy, tile.width, tile.height, 45.0)


@dataclass(frozen=True)
class DiagonalHerringboneBond:
    """The classic 90-degree herringbone weave (see HerringboneBond), but
    with the *entire* weave rotated 45 degrees relative to the surface —
    "diagonal herringbone" or "herringbone on the bias," a distinct real
    pattern from both plain HerringboneBond (weave aligned to the wall)
    and DiagonalBond (a plain grid, one tile per position, no weave at
    all — the "set on point"/diamond layout).

    Built the same way DiagonalBond is: generate the *exact same* H/V
    motif and translation vectors HerringboneBond already derives and
    verifies (unchanged local-space math — this class does not
    re-derive anything), then rotate each placed piece's center (and its
    own local 0/90-degree orientation) by one *global* 45 degrees before
    handing it to place_and_clip_at_angle. Rotation is an isometry, so
    the interlocking H/V relationship HerringboneBond already proved
    gap-free and overlap-free survives the extra rotation unchanged —
    the same reasoning DiagonalBond's own docstring relies on for a
    plain grid, just applied to a more complex motif here.

    emits a centered RawPlacement with explicit dimensions for each motif
    piece. The H piece is l x s and the V piece is s x l; both carry the same
    45-degree angle, so no solver branch needs to infer the shape from a
    boolean field.
    """

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        g = joint.joint_width
        l, s = max(tile.width, tile.height), min(tile.width, tile.height)

        t1x, t1y = l + s + 2 * g, l - s - g
        t2x, t2y = -(s + g), s + g

        # Local space and world space are related by a pure rotation (no
        # scaling), so the same conservative Manhattan bound
        # HerringboneBond itself uses remains a safe bound here too — a
        # rotation can't make a point that was reachable become
        # unreachable, or vice versa.
        diagonal = surface.width + surface.height
        margin_i = math.ceil(diagonal / max(abs(t1x), abs(t1y), 1e-6)) + 3
        margin_j = math.ceil(diagonal / max(abs(t2x), abs(t2y), 1e-6)) + 3

        for i in range(-margin_i, margin_i):
            for j in range(-margin_j, margin_j):
                ox = offset_x + i * t1x + j * t2x
                oy = offset_y + i * t1y + j * t2y

                # H piece: local top-left (ox, oy), local shape l x s.
                h_cx, h_cy = ox + l / 2, oy + s / 2
                yield RawPlacement.center(
                    _C45 * (h_cx - h_cy), _C45 * (h_cx + h_cy), l, s, 45.0
                )

                # V piece: local top-left (ox + l + g, oy), local shape s x l.
                v_ox = ox + l + g
                v_cx, v_cy = v_ox + s / 2, oy + l / 2
                yield RawPlacement.center(
                    _C45 * (v_cx - v_cy), _C45 * (v_cx + v_cy), s, l, 45.0
                )


@dataclass(frozen=True)
class DoubleHerringboneBond:
    """The classic herringbone weave (see HerringboneBond), but with each
    arm made of *two* planks side by side instead of one — "double
    herringbone," a distinct real pattern (not a variation this module
    invented; see .plans/tile-layout.md for the reference this was built
    against).

    Built by running HerringboneBond's own translation-vector derivation
    against the *pair's* combined footprint — l x (2s + g), not l x s —
    which tiles gap-free for exactly the same reason a single plank does:
    the derivation places no restriction on the aspect ratio of the two
    dimensions it's given, whichever is numerically bigger. Each composite
    arm is then subdivided back into its two individual s x l (or l x s)
    planks, separated by one joint gap — a subdivision that can't
    introduce an overlap or gap of its own, since it only splits a single
    already-non-overlapping composite footprint into two side-by-side
    halves.
    """

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        g = joint.joint_width
        wide = tile.width >= tile.height
        s, l = (tile.height, tile.width) if wide else (tile.width, tile.height)
        h_rotated = not wide
        v_rotated = wide

        s_pair = 2 * s + g  # the side-by-side pair's combined width

        t1x, t1y = l + s_pair + 2 * g, l - s_pair - g
        t2x, t2y = -(s_pair + g), s_pair + g

        diagonal = surface.width + surface.height
        margin_i = math.ceil(diagonal / max(abs(t1x), abs(t1y), 1e-6)) + 3
        margin_j = math.ceil(diagonal / max(abs(t2x), abs(t2y), 1e-6)) + 3

        for i in range(-margin_i, margin_i):
            for j in range(-margin_j, margin_j):
                ox = offset_x + i * t1x + j * t2x
                oy = offset_y + i * t1y + j * t2y

                # H arm: composite top-left (ox, oy), footprint l wide x
                # s_pair tall -- two l x s planks stacked along local y.
                yield RawPlacement.top_left(ox, oy, h_rotated)
                yield RawPlacement.top_left(ox, oy + s + g, h_rotated)

                # V arm: composite top-left (ox + l + g, oy), footprint
                # s_pair wide x l tall -- two s x l planks side by side
                # along local x.
                v_ox = ox + l + g
                yield RawPlacement.top_left(v_ox, oy, v_rotated)
                yield RawPlacement.top_left(v_ox + s + g, oy, v_rotated)


@dataclass(frozen=True)
class DiagonalDoubleHerringboneBond:
    """DoubleHerringboneBond's pairs-of-planks weave, rotated 45 degrees
    as a whole — the diagonal counterpart, exactly as DiagonalHerringboneBond
    is to HerringboneBond. Same combined-footprint technique as
    DoubleHerringboneBond, with each sub-plank's center individually
    rotated into world space (see DiagonalHerringboneBond's docstring for
    why that's the correct way to compose a local weave with a global
    rotation)."""

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        g = joint.joint_width
        l, s = max(tile.width, tile.height), min(tile.width, tile.height)
        s_pair = 2 * s + g

        t1x, t1y = l + s_pair + 2 * g, l - s_pair - g
        t2x, t2y = -(s_pair + g), s_pair + g

        diagonal = surface.width + surface.height
        margin_i = math.ceil(diagonal / max(abs(t1x), abs(t1y), 1e-6)) + 3
        margin_j = math.ceil(diagonal / max(abs(t2x), abs(t2y), 1e-6)) + 3

        for i in range(-margin_i, margin_i):
            for j in range(-margin_j, margin_j):
                ox = offset_x + i * t1x + j * t2x
                oy = offset_y + i * t1y + j * t2y

                # H arm: composite local top-left (ox, oy), footprint
                # l x s_pair -- two l x s planks stacked along local y,
                # each independently rotated 45 degrees about its own center.
                for k in (0, 1):
                    h_cx, h_cy = ox + l / 2, oy + k * (s + g) + s / 2
                    yield RawPlacement.center(
                        _C45 * (h_cx - h_cy), _C45 * (h_cx + h_cy), l, s, 45.0
                    )

                # V arm: composite local top-left (ox + l + g, oy),
                # footprint s_pair x l -- two s x l planks side by side
                # along local x.
                v_ox = ox + l + g
                for k in (0, 1):
                    v_cx, v_cy = v_ox + k * (s + g) + s / 2, oy + l / 2
                    yield RawPlacement.center(
                        _C45 * (v_cx - v_cy), _C45 * (v_cx + v_cy), s, l, 45.0
                    )


def basketweave_block(tile: Tile, joint: JointSpec) -> tuple[int, float]:
    """How many tiles make up one basketweave block, and the block's side.

    A block is a square of ``n`` tiles laid side by side, each ``short`` wide
    and ``long`` long, so the square only closes when
    ``long = n * short + (n - 1) * joint``. Tiles are sold by nominal size,
    which ignores the joint (a 300 x 600 plank is "2 : 1"), so any ``long``
    within (n - 1) joints of that exact fit is accepted, with a 1 mm floor
    for a zero joint. The block is then sized to the larger of the two, and
    the tiles sit at its start, so a nominal tile leaves at most (n - 1)
    joints of slack at one end of the block.
    """
    short, long = min(tile.width, tile.height), max(tile.width, tile.height)
    gap = joint.joint_width
    for n in (2, 3):
        exact = n * short + (n - 1) * gap
        if abs(long - exact) <= max(1.0, (n - 1) * gap):
            return n, max(long, exact)
    raise ValueError(
        f"Basketweave needs a plank tile whose long side is about 2 or 3 times "
        f"its short side; {tile.width:g} x {tile.height:g} mm cannot make a "
        f"square block"
    )


@dataclass(frozen=True)
class BasketweaveBond:
    """Basketweave: square blocks of two or three tiles laid side by side,
    alternating horizontal and vertical blocks like a checkerboard.

    Every piece is an axis-aligned rectangle, so place_and_clip's rectangle
    clipping applies unchanged. The weave repeats every two blocks in each
    direction, so a shift of one block pitch swaps horizontal for vertical
    blocks; solver.py samples offsets over that full period.
    """

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        n, block = basketweave_block(tile, joint)
        g = joint.joint_width
        wide = tile.width >= tile.height
        short = min(tile.width, tile.height)
        pitch = block + g

        # place_and_clip reads `rotated` as "swap width and height"; pick the
        # flag that gives a long-side-horizontal tile (H) or vertical (V).
        h_rotated = not wide
        v_rotated = wide

        for bj in _index_range(offset_y, pitch, block, surface.height):
            by = offset_y + bj * pitch
            for bi in _index_range(offset_x, pitch, block, surface.width):
                bx = offset_x + bi * pitch
                horizontal = (bi + bj) % 2 == 0
                for k in range(n):
                    step = k * (short + g)
                    if horizontal:
                        yield RawPlacement.top_left(bx, by + step, h_rotated)
                    else:
                        yield RawPlacement.top_left(bx + step, by, v_rotated)


@dataclass(frozen=True)
class ChevronBond:
    """Chevron: planks mitred at both ends so neighbouring arms meet in a
    continuous V (as opposed to herringbone, whose ends stay square).

    Each tile is a parallelogram: its long edges (length ``long``) run along
    the arm at ``angle_degrees`` to the horizontal, and its ends are cut
    vertical, parallel to the wall, so the end joints of one band line up in a
    column. Arms alternate rising and falling along a band, and every band is
    the same zigzag shifted down, so the long joints stay parallel.

    With the arm's horizontal run ``a = long * cos`` and its vertical
    thickness ``t = short / cos``, the joint widths work out as:

    * end joint between neighbouring arms: ``a`` + ``joint`` apart, so the
      vertical gap is exactly ``joint``;
    * long joint between bands: they are ``t + joint / cos`` apart vertically,
      which is ``joint`` measured square to the arm.

    The weave repeats every two arms across and every band down, so solver.py
    samples offsets over that period. Left- and right-hand tiles are mirror
    images, so half the tiles bought are each hand (see the solver warning).
    """

    angle_degrees: float = 45.0

    def __post_init__(self):
        if not (0.0 < self.angle_degrees < 90.0):
            raise ValueError("angle_degrees must be between 0 and 90 (exclusive)")

    def geometry(
        self, tile: Tile, joint: JointSpec
    ) -> tuple[float, float, float, float]:
        """Arm run, vertical thickness, arm rise, and band pitch."""
        long, short = max(tile.width, tile.height), min(tile.width, tile.height)
        theta = math.radians(self.angle_degrees)
        run = long * math.cos(theta)
        thickness = short / math.cos(theta)
        rise = run * math.tan(theta)
        return run, thickness, rise, thickness + joint.joint_width / math.cos(theta)

    def raw_positions(
        self,
        surface: Surface,
        tile: Tile,
        joint: JointSpec,
        offset_x: float,
        offset_y: float,
    ) -> Iterator[RawPlacement]:
        run, thickness, rise, band_pitch = self.geometry(tile, joint)
        long, short = max(tile.width, tile.height), min(tile.width, tile.height)
        arm_pitch = run + joint.joint_width

        for band in _index_range(
            offset_y - rise, band_pitch, thickness + rise, surface.height
        ):
            y0 = offset_y + band * band_pitch
            for arm in _index_range(offset_x, arm_pitch, run, surface.width):
                x0 = offset_x + arm * arm_pitch
                if arm % 2 == 0:  # rising: the far end is higher (smaller y)
                    left, right, axis = 0.0, -rise, -self.angle_degrees
                else:
                    left, right, axis = -rise, 0.0, self.angle_degrees
                corners = (
                    (x0, y0 + left),
                    (x0 + run, y0 + right),
                    (x0 + run, y0 + right + thickness),
                    (x0, y0 + left + thickness),
                )
                yield RawPlacement.polygon(corners, long, short, axis)
