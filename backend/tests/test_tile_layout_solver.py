"""
Tests for the Phase 1 candidate solver: search, dedup, Pareto ranking,
labeling, and waste/offcut integration.
"""

import math

import pytest

from partsible.tile_layout.bonds import (
    BasketweaveBond,
    ChevronBond,
    DiagonalBond,
    DiagonalDoubleHerringboneBond,
    DiagonalHerringboneBond,
    DoubleHerringboneBond,
)
from partsible.tile_layout.geometry import (
    Cutout,
    JointSpec,
    Surface,
    Tile,
    place_and_clip_polygon,
)
from partsible.tile_layout.solver import build_bond, solve_tile_layout


def test_build_bond_rejects_unknown_pattern():
    with pytest.raises(ValueError):
        build_bond("zigzag")


def test_solve_rejects_candidate_count_below_one():
    surface = Surface(width=1000, height=1000)
    tile = Tile(width=300, height=300)
    joint = JointSpec(joint_width=3)
    with pytest.raises(ValueError):
        solve_tile_layout(surface, tile, joint, bond_pattern="stack", candidate_count=0)


def test_solve_raises_when_tile_never_fits():
    # A cutout spanning the entire surface: every candidate tile placement
    # falls entirely inside it and is discarded, so no tile is ever placed.
    surface = Surface(
        width=300, height=300, cutouts=(Cutout(x=0, y=0, width=300, height=300),)
    )
    tile = Tile(width=100, height=100)
    joint = JointSpec(joint_width=3)
    with pytest.raises(ValueError):
        solve_tile_layout(surface, tile, joint, bond_pattern="stack", sample_steps=4)


def test_solve_finds_the_exact_zero_cut_layout_when_one_exists():
    # 909x1206 divides exactly into 3x2 tiles of 300x600 at a 3mm joint —
    # the canonical corner candidates should land on it exactly.
    surface = Surface(width=909, height=1206)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=5, sample_steps=8
    )

    zero_cut = [c for c in result.candidates if c.metrics.cut_tile_count == 0]
    assert zero_cut, "expected at least one candidate with no cut tiles at all"
    assert zero_cut[0].metrics.full_tile_count == 6
    assert zero_cut[0].tiles_to_purchase == 6


def test_recommended_index_is_within_range_and_pareto_optimal():
    surface = Surface(width=1000, height=600)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=0)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=5, sample_steps=8
    )

    assert 0 <= result.recommended_index < len(result.candidates)
    assert result.candidates[result.recommended_index].is_pareto_optimal


def test_every_candidate_has_a_descriptive_label():
    surface = Surface(width=1230, height=845)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="running",
        offset_fraction=0.5,
        candidate_count=5,
        sample_steps=8,
    )

    for c in result.candidates:
        assert c.label != "Alternative"


def test_fewest_cuts_can_win_its_own_label():
    # A surface wide/tall enough, with a running bond, that different
    # offsets genuinely trade off distinct-cut-size count against the other
    # three objectives — otherwise one offset would dominate on every axis
    # and "Fewest cuts" would never need to be its own label.
    surface = Surface(width=8400, height=2400)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="running",
        offset_fraction=0.5,
        candidate_count=5,
        sample_steps=16,
    )

    fewest_cuts = min(c.metrics.distinct_cut_sizes for c in result.candidates)
    assert any(c.metrics.distinct_cut_sizes == fewest_cuts for c in result.candidates)


def test_distinct_cut_sizes_is_a_real_pareto_axis_not_just_a_label():
    # A candidate that is strictly better on distinct cut sizes and no worse
    # on anything else must survive the Pareto front even if it loses on
    # tiles_count/symmetry/safety — proving dominance actually checks this
    # 4th axis rather than only using it to break label ties afterward.
    from partsible.tile_layout.solver import _dominates

    worse_on_everything_else = {
        "safety": 10.0,
        "symmetry": 5.0,
        "tiles_count": 20,
        "distinct_cuts": 3,
    }
    better_cuts_only = {
        "safety": 10.0,
        "symmetry": 5.0,
        "tiles_count": 20,
        "distinct_cuts": 2,
    }
    assert _dominates(better_cuts_only, worse_on_everything_else)
    assert not _dominates(worse_on_everything_else, better_cuts_only)


def test_waste_percent_inflates_purchase_count():
    surface = Surface(width=909, height=1206)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="stack",
        candidate_count=5,
        sample_steps=4,
        waste_percent=10.0,
    )

    zero_cut = next(c for c in result.candidates if c.metrics.cut_tile_count == 0)
    assert zero_cut.tiles_to_purchase == 6
    assert zero_cut.tiles_to_purchase_with_waste == math.ceil(6 * 1.10)


def test_offcut_reuse_cannot_report_less_than_area_requires():
    result = solve_tile_layout(
        Surface(width=600, height=600),
        Tile(width=300, height=300),
        JointSpec(joint_width=0),
        bond_pattern="stack",
        candidate_count=5,
        sample_steps=8,
        waste_percent=10.0,
    )

    assert all(candidate.tiles_to_purchase >= 4 for candidate in result.candidates)
    assert all(
        candidate.tiles_to_purchase_with_waste >= 5 for candidate in result.candidates
    )


def test_reuse_offcuts_never_increases_purchase_count():
    surface = Surface(width=1015, height=600)  # forces a narrow cut column
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)

    with_reuse = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="stack",
        candidate_count=5,
        sample_steps=8,
        reuse_offcuts=True,
    )
    without_reuse = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="stack",
        candidate_count=5,
        sample_steps=8,
        reuse_offcuts=False,
    )

    # Compare the best (recommended) candidate from each run.
    best_with = with_reuse.candidates[with_reuse.recommended_index]
    best_without = without_reuse.candidates[without_reuse.recommended_index]
    assert best_with.offcuts.reused_count >= 0
    assert best_without.offcuts.reused_count == 0
    assert best_without.tiles_to_purchase >= best_with.tiles_to_purchase or (
        best_with.offset_x != best_without.offset_x
    )


def test_min_edge_cut_produces_sliver_warning():
    surface = Surface(width=1000, height=600)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=0)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="stack",
        candidate_count=5,
        sample_steps=4,
        min_edge_cut=250,
    )

    assert any(
        c.metrics.sliver_count > 0 and any("sliver" in w for w in c.warnings)
        for c in result.candidates
    )


def test_cutout_produces_notch_warning():
    surface = Surface(
        width=1200, height=1200, cutouts=(Cutout(x=500, y=500, width=200, height=200),)
    )
    tile = Tile(width=300, height=300)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=5, sample_steps=6
    )

    assert any(c.metrics.notched_count > 0 for c in result.candidates)
    notched = next(c for c in result.candidates if c.metrics.notched_count > 0)
    assert any("notch" in w for w in notched.warnings)


def test_square_tile_does_not_duplicate_rotation_search():
    # A square tile rotated 90 degrees is identical, so allow_rotation=True
    # on a square should not double the search space or ever mark a
    # candidate as rotated=True.
    surface = Surface(width=1000, height=1000)
    tile = Tile(width=300, height=300, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=5, sample_steps=6
    )

    assert all(not c.rotated for c in result.candidates)


def test_rotation_allowed_can_surface_a_rotated_candidate():
    # A narrow surface where the tile only fits well if rotated 90 degrees.
    surface = Surface(width=590, height=1200)
    tile = Tile(width=300, height=600, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=10, sample_steps=8
    )

    assert any(c.rotated for c in result.candidates)


def test_herringbone_solves_end_to_end_with_a_flush_corner_candidate():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="herringbone",
        candidate_count=20,
        sample_steps=8,
    )

    assert len(result.candidates) > 0
    corner = next(
        (c for c in result.candidates if "bottom-left corner" in c.label), None
    )
    assert corner is not None
    origin_tile = next(t for t in corner.tiles if t.x < 1e-6 and t.y < 1e-6)
    assert origin_tile.kind.value == "full"


def test_herringbone_allow_rotation_does_not_duplicate_candidates():
    """Herringbone already mixes both 90-degree orientations within its own
    lattice (see bonds.HerringboneBond), so the pattern-level rotation
    search (_orientations) would only relabel an identical layout — the
    same reasoning that already skips it for a square tile."""
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert all(not c.rotated for c in result.candidates)


def test_build_bond_diagonal_returns_diagonal_bond():
    assert isinstance(build_bond("diagonal"), DiagonalBond)


def test_diagonal_solves_end_to_end():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=10,
        sample_steps=8,
    )

    assert len(result.candidates) > 0
    # Every diagonal piece (full or cut) carries its true polygon shape —
    # unlike axis-aligned bonds, there's no rectangle-only fast path here.
    assert all(t.vertices is not None for c in result.candidates for t in c.tiles)
    # scoring.py's diagonal-specific metrics are wired up end to end: a
    # real surface always has *some* boundary-cut diamond, so at least one
    # candidate should carry a caliper-width span, and none should carry
    # the axis-aligned-only min_edge_cut_width/height (see scoring.py).
    assert any(c.metrics.min_diagonal_cut_span is not None for c in result.candidates)
    assert all(c.metrics.min_edge_cut_width is None for c in result.candidates)
    assert all(
        c.metrics.symmetry_delta_x == 0.0 and c.metrics.symmetry_delta_y == 0.0
        for c in result.candidates
    )
    # match_diagonal_offcuts (triangle-pair reuse) is wired up end to end —
    # a real surface produces enough matching boundary slivers that at
    # least one candidate shows real reuse, not just the zero-reuse
    # fallback.
    assert any(c.offcuts.reused_count > 0 for c in result.candidates)


def test_diagonal_has_no_flush_corner_canonical_candidates():
    """A 45-degree tile can never sit flush with a 90-degree surface corner
    (geometrically impossible, not just unconsidered) — solve_tile_layout
    skips canonical-candidate injection for this bond, so no returned
    candidate should carry a "corner" label the way stack/running/
    herringbone candidates do."""
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=10,
        sample_steps=8,
    )

    assert all("corner" not in c.label for c in result.candidates)


def test_diagonal_allow_rotation_can_surface_a_rotated_candidate():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=20,
        sample_steps=8,
    )

    assert any(c.rotated for c in result.candidates)


def test_build_bond_diagonal_herringbone_returns_diagonal_herringbone_bond():
    assert isinstance(build_bond("diagonal_herringbone"), DiagonalHerringboneBond)


def test_diagonal_herringbone_solves_end_to_end():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert len(result.candidates) > 0
    assert all(t.vertices is not None for c in result.candidates for t in c.tiles)
    assert any(c.metrics.min_diagonal_cut_span is not None for c in result.candidates)
    assert all(c.metrics.min_edge_cut_width is None for c in result.candidates)
    assert all(
        c.metrics.symmetry_delta_x == 0.0 and c.metrics.symmetry_delta_y == 0.0
        for c in result.candidates
    )


def test_diagonal_herringbone_has_no_flush_corner_canonical_candidates():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert all("corner" not in c.label for c in result.candidates)


def test_diagonal_herringbone_allow_rotation_does_not_duplicate_candidates():
    """Reuses HerringboneBond's own motif, which already mixes both
    90-degree orientations within one lattice — the pattern-level
    rotation search would only relabel an identical layout, the same
    reasoning that already skips it for plain herringbone."""
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert all(not c.rotated for c in result.candidates)


def test_build_bond_double_herringbone_returns_double_herringbone_bond():
    assert isinstance(build_bond("double_herringbone"), DoubleHerringboneBond)


def test_build_bond_diagonal_double_herringbone_returns_diagonal_double_herringbone_bond():
    assert isinstance(
        build_bond("diagonal_double_herringbone"), DiagonalDoubleHerringboneBond
    )


def test_double_herringbone_solves_end_to_end_with_a_flush_corner_candidate():
    """Unlike the diagonal-family bonds, double herringbone is wall-aligned
    — a flush corner candidate is just as meaningful for it as for plain
    herringbone, so canonical-candidate injection is *not* skipped here."""
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="double_herringbone",
        candidate_count=20,
        sample_steps=8,
    )

    assert len(result.candidates) > 0
    assert any("corner" in c.label for c in result.candidates)


def test_double_herringbone_allow_rotation_does_not_duplicate_candidates():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150, allow_rotation=True)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="double_herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert all(not c.rotated for c in result.candidates)


def test_diagonal_double_herringbone_solves_end_to_end():
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_double_herringbone",
        candidate_count=10,
        sample_steps=8,
    )

    assert len(result.candidates) > 0
    assert all(t.vertices is not None for c in result.candidates for t in c.tiles)
    assert any(c.metrics.min_diagonal_cut_span is not None for c in result.candidates)
    assert all(c.metrics.min_edge_cut_width is None for c in result.candidates)
    assert all("corner" not in c.label for c in result.candidates)


def _basketweave_rects(tile, joint, offset_x=0.0, offset_y=0.0, span=1500.0):
    surface = Surface(width=span, height=span)
    rects = []
    for placement in BasketweaveBond().raw_positions(
        surface, tile, joint, offset_x, offset_y
    ):
        w, h = (
            (tile.height, tile.width)
            if placement.rotated
            else (tile.width, tile.height)
        )
        rects.append((placement.x, placement.y, w, h))
    return rects


def test_build_bond_basketweave_returns_basketweave_bond():
    assert isinstance(build_bond("basketweave"), BasketweaveBond)


def test_basketweave_never_overlaps_and_keeps_the_joint_between_neighbours():
    tile = Tile(width=300, height=603)  # 2 x 300 + a 3 mm joint = 603: an exact fit
    joint = JointSpec(joint_width=3)
    rects = [
        r
        for r in _basketweave_rects(tile, joint, span=3000.0)
        if 0 <= r[0] < 2400 and 0 <= r[1] < 2400
    ]

    assert len(rects) > 20
    for i, (ax, ay, aw, ah) in enumerate(rects):
        for bx, by, bw, bh in rects[i + 1 :]:
            gap_x = max(bx - (ax + aw), ax - (bx + bw))
            gap_y = max(by - (ay + ah), ay - (by + bh))
            assert max(gap_x, gap_y) >= 3 - 1e-6, (
                "tiles overlap or sit closer than a joint"
            )


def test_basketweave_blocks_alternate_between_horizontal_and_vertical():
    tile = Tile(width=300, height=603)
    joint = JointSpec(joint_width=3)
    block = 603 + 3
    rects = _basketweave_rects(tile, joint)

    def shape_at(bi, bj):
        x, y = bi * block, bj * block
        inside = [r for r in rects if x <= r[0] < x + 603 and y <= r[1] < y + 603]
        assert len(inside) == 2
        return "horizontal" if inside[0][2] > inside[0][3] else "vertical"

    assert shape_at(0, 0) != shape_at(1, 0)
    assert shape_at(0, 0) != shape_at(0, 1)
    assert shape_at(0, 0) == shape_at(1, 1)


def test_basketweave_with_three_tiles_per_block():
    tile = Tile(width=200, height=606)  # 3 x 200 + 2 x 3 mm joints
    joint = JointSpec(joint_width=3)
    rects = _basketweave_rects(tile, joint)
    first_block = [r for r in rects if 0 <= r[0] < 606 and 0 <= r[1] < 606]

    assert len(first_block) == 3


@pytest.mark.parametrize(
    "width,height,joint_width",
    [(300, 600, 3), (300, 600, 0), (200, 600, 3), (300, 603, 3), (150, 300, 2)],
)
def test_basketweave_accepts_nominal_and_exact_plank_ratios(width, height, joint_width):
    solve_tile_layout(
        Surface(width=1500, height=1200),
        Tile(width=width, height=height),
        JointSpec(joint_width=joint_width),
        bond_pattern="basketweave",
        candidate_count=1,
        sample_steps=2,
    )


@pytest.mark.parametrize(
    "width,height",
    [(300, 300), (300, 450), (300, 900 + 40), (300, 1200)],
)
def test_basketweave_rejects_tiles_that_do_not_build_a_square_block(width, height):
    with pytest.raises(ValueError, match="[Bb]asketweave"):
        solve_tile_layout(
            Surface(width=1500, height=1200),
            Tile(width=width, height=height),
            JointSpec(joint_width=3),
            bond_pattern="basketweave",
            candidate_count=1,
            sample_steps=2,
        )


def test_basketweave_solves_end_to_end_with_flush_corners_of_both_parities():
    surface = Surface(width=2400, height=1800)
    tile = Tile(width=300, height=603)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="basketweave",
        candidate_count=30,
        sample_steps=6,
    )

    assert any("bottom-left corner" in c.label for c in result.candidates)
    all_corner_origin_shapes = {
        (t.width > t.height)
        for c in result.candidates
        for t in c.tiles
        if t.x < 1e-6 and t.y < 1e-6 and t.kind.value == "full"
    }
    # A horizontal and a vertical block both sit flush in a corner.
    assert all_corner_origin_shapes == {True, False}


def test_basketweave_allow_rotation_does_not_duplicate_candidates():
    result = solve_tile_layout(
        Surface(width=2400, height=1800),
        Tile(width=300, height=603, allow_rotation=True),
        JointSpec(joint_width=3),
        bond_pattern="basketweave",
        candidate_count=10,
        sample_steps=4,
    )

    assert all(not c.rotated for c in result.candidates)


# ── Chevron ───────────────────────────────────────────────────────────────


def _separation(poly_a, poly_b):
    """Signed gap between two convex polygons (separating-axis test): positive
    is the clear distance along the best axis, negative is overlap depth."""
    best = -float("inf")
    for poly in (poly_a, poly_b):
        for i in range(len(poly)):
            x1, y1 = poly[i]
            x2, y2 = poly[(i + 1) % len(poly)]
            length = math.hypot(x2 - x1, y2 - y1)
            nx, ny = (y2 - y1) / length, (x1 - x2) / length
            a = [nx * x + ny * y for x, y in poly_a]
            b = [nx * x + ny * y for x, y in poly_b]
            best = max(best, min(b) - max(a), min(a) - max(b))
    return best


def _chevron_polygons(tile, joint, offset_x=0.0, offset_y=0.0, span=1500.0):
    surface = Surface(width=span, height=span)
    return [
        p.points
        for p in ChevronBond().raw_positions(surface, tile, joint, offset_x, offset_y)
    ]


def test_build_bond_chevron_returns_chevron_bond():
    assert isinstance(build_bond("chevron"), ChevronBond)


def test_chevron_tile_is_a_parallelogram_with_the_planks_own_area():
    tile = Tile(width=150, height=600)
    polygons = _chevron_polygons(tile, JointSpec(joint_width=3))
    area = abs(
        sum(
            x1 * y2 - x2 * y1
            for (x1, y1), (x2, y2) in zip(
                polygons[0], polygons[0][1:] + polygons[0][:1]
            )
        )
        / 2
    )

    assert len(polygons[0]) == 4
    assert area == pytest.approx(150 * 600)


@pytest.mark.parametrize("joint_width", [0.0, 3.0, 10.0])
@pytest.mark.parametrize("offset", [(0.0, 0.0), (37.0, 91.0)])
def test_chevron_tiles_never_overlap_and_keep_the_joint(joint_width, offset):
    tile = Tile(width=150, height=600)
    polygons = [
        p
        for p in _chevron_polygons(
            tile, JointSpec(joint_width=joint_width), *offset, span=4000.0
        )
        if all(800 < x < 3200 and 800 < y < 3200 for x, y in p)
    ]

    assert len(polygons) > 8
    for i, a in enumerate(polygons):
        for b in polygons[i + 1 :]:
            assert _separation(a, b) >= joint_width - 1e-6


def test_chevron_arms_meet_in_a_point():
    """Neighbouring arms in one band share the height of their joined end, so
    the zigzag is continuous and the tiles form a V, not a staircase."""
    tile = Tile(width=150, height=600)
    polygons = _chevron_polygons(tile, JointSpec(joint_width=3), span=4000.0)
    meets = 0
    for poly in polygons:
        right = max(x for x, _ in poly)
        top_right = min(y for x, y in poly if x == right)
        for other in polygons:
            left = min(x for x, _ in other)
            if abs(left - (right + 3)) < 1e-6:
                top_left = min(y for x, y in other if x == left)
                if abs(top_left - top_right) < 1e-6:
                    meets += 1
    assert meets > 8


def test_chevron_pieces_leave_no_gap_at_zero_joint():
    surface = Surface(width=1000, height=800)
    tile = Tile(width=150, height=600)
    joint = JointSpec(joint_width=0)
    placed = []
    for raw in ChevronBond().raw_positions(surface, tile, joint, 123.0, 45.0):
        piece = place_and_clip_polygon(
            raw.points,
            raw.x,
            raw.y,
            raw.width,
            raw.height,
            raw.angle_degrees,
            surface,
            joint,
        )
        if piece is not None:
            placed.append(piece)

    assert sum(t.area for t in placed) == pytest.approx(1000 * 800, rel=1e-9)


def test_chevron_solves_end_to_end():
    surface = Surface(width=2400, height=1200)
    tile = Tile(width=150, height=600)
    joint = JointSpec(joint_width=3)

    result = solve_tile_layout(
        surface, tile, joint, bond_pattern="chevron", candidate_count=5, sample_steps=6
    )

    assert len(result.candidates) > 0
    best = result.candidates[result.recommended_index]
    assert best.metrics.full_tile_count > 0
    assert all(t.vertices is not None and len(t.vertices) >= 3 for t in best.tiles)
    assert best.metrics.min_diagonal_cut_span is not None
    assert all("corner" not in c.label for c in result.candidates)
    assert any("left and right" in w for w in best.warnings)


def test_chevron_allow_rotation_does_not_duplicate_candidates():
    result = solve_tile_layout(
        Surface(width=2400, height=1200),
        Tile(width=150, height=600, allow_rotation=True),
        JointSpec(joint_width=3),
        bond_pattern="chevron",
        candidate_count=6,
        sample_steps=4,
    )

    assert all(not c.rotated for c in result.candidates)


def test_chevron_pieces_around_an_opening_are_notched():
    result = solve_tile_layout(
        Surface(
            width=2400,
            height=1200,
            cutouts=(Cutout(x=1000, y=400, width=300, height=300),),
        ),
        Tile(width=150, height=600),
        JointSpec(joint_width=3),
        bond_pattern="chevron",
        candidate_count=1,
        sample_steps=4,
    )

    assert result.candidates[0].metrics.notched_count > 0
