"""
Tests for the tile layout SVG visualizer.

These specifically guard the contract that makes client-side PNG export
work (see frontend/src/utils/svgToPng.js and .plans/tile-layout.md): the
SVG must carry intrinsic width/height attributes and must not reference any
CSS custom property, because it is rasterized outside the page's stylesheet.
"""

import base64
import re
import xml.etree.ElementTree as ET

import pytest

from partsible.tile_layout.geometry import (
    Cutout,
    JointSpec,
    PlacedTile,
    Surface,
    Tile,
    TileKind,
)
from partsible.tile_layout.solver import solve_tile_layout
from partsible.tile_visualization import (
    FULL_TILE_FILL,
    TileSVGVisualizer,
    assign_size_colors,
    assign_size_labels,
    generate_diagonal_piece_diagram,
    generate_piece_diagram,
    generate_saved_tile_diagram,
    generate_tile_layout_visualization,
    tile_size_key,
)


def _decode(data_url: str) -> str:
    assert data_url.startswith("data:image/svg+xml;base64,")
    b64 = data_url.split(",", 1)[1]
    return base64.b64decode(b64).decode("utf-8")


def _rect_tile(
    width,
    height,
    nominal_width=300,
    nominal_height=600,
    kind=TileKind.CUT,
    notches=(),
):
    return PlacedTile(
        x=0,
        y=0,
        width=width,
        height=height,
        rotated=False,
        kind=kind,
        nominal_width=nominal_width,
        nominal_height=nominal_height,
        notches=notches,
    )


def _piece_svg(tile):
    svg = _decode(generate_piece_diagram(tile, "#d9c98a"))
    ET.fromstring(svg)
    return svg


def _texts(svg):
    return re.findall(r"<text[^>]*>([^<]*)</text>", svg)


def test_layout_tile_annotations_do_not_duplicate_dimensions_or_escape_pieces():
    visualizer = TileSVGVisualizer()
    rectangle = visualizer._create_tile_rect(
        0, 0, 300, 600, "#abc", False, False, 0.2, 0, 0, "A"
    )
    full_polygon = visualizer._create_tile_polygon(
        [(0, 50), (50, 0), (100, 50), (50, 100)],
        "#abc",
        False,
        False,
        True,
        400,
        200,
        0.3,
        0,
        0,
    )
    small_polygon = visualizer._create_tile_polygon(
        [(0, 0), (100, 0), (0, 8)],
        "#abc",
        False,
        False,
        False,
        400,
        200,
        0.3,
        0,
        0,
        "B",
    )
    assert _texts(rectangle) == ["A"]
    assert _texts(full_polygon) == []
    assert _texts(small_polygon) == []


def test_opening_pieces_keep_letters_on_material_outside_the_opening():
    surface = Surface(
        width=2400,
        height=1200,
        cutouts=(Cutout(x=1000, y=400, width=300, height=300, label="Window"),),
    )
    result = solve_tile_layout(
        surface,
        Tile(width=300, height=600),
        JointSpec(joint_width=3),
        "running",
        min_edge_cut=100,
        candidate_count=5,
    )
    candidate = result.candidates[result.recommended_index]
    root = ET.fromstring(
        _decode(generate_tile_layout_visualization(candidate, surface))
    )
    ns = "{http://www.w3.org/2000/svg}"
    drawing = root.find(f'{ns}rect[@data-tile-surface="true"]')
    scale = float(drawing.get("width")) / surface.width
    x_off, y_off = float(drawing.get("x")), float(drawing.get("y"))
    labels = assign_size_labels(candidate.tiles)
    notched = [tile for tile in candidate.tiles if tile.kind == TileKind.NOTCHED]
    assert notched
    for tile in notched:
        letter = labels[tile_size_key(tile)]
        matching = [node for node in root.findall(f"{ns}text") if node.text == letter]
        assert len(matching) == 1, f"Notched piece {letter} has no diagram letter"
        x, y = float(matching[0].get("x")), float(matching[0].get("y"))
        assert x_off + tile.x * scale < x < x_off + (tile.x + tile.width) * scale
        assert y_off + tile.y * scale < y < y_off + (tile.y + tile.height) * scale
        for opening in surface.cutouts:
            left, top = x_off + opening.x * scale, y_off + opening.y * scale
            right, bottom = left + opening.width * scale, top + opening.height * scale
            half_width = len(letter) * 3.5 + 6
            assert (
                x + half_width <= left
                or x - half_width >= right
                or y + 10 <= top
                or y - 10 >= bottom
            )


@pytest.mark.parametrize(
    "points",
    [
        [(0, 0), (200, 0), (200, 200), (0, 200)],
        [(0, 100), (100, 0), (200, 100), (100, 200)],
    ],
)
def test_notched_polygon_letter_avoids_an_internal_opening(points):
    svg = TileSVGVisualizer()._create_tile_polygon(
        points,
        "#abc",
        True,
        False,
        False,
        200,
        200,
        1,
        0,
        0,
        "AA",
        excluded_rects=((80, 80, 40, 40),),
    )
    root = ET.fromstring(f'<svg xmlns="http://www.w3.org/2000/svg">{svg}</svg>')
    text = root.find("{http://www.w3.org/2000/svg}text")
    assert text is not None
    x, y = float(text.get("x")), float(text.get("y"))
    assert x + 13 <= 80 or x - 13 >= 120 or y + 10 <= 80 or y - 10 >= 120
    for dx in (-13, 13):
        for dy in (-10, 10):
            crosses = [
                (x2 - x1) * (y + dy - y1) - (y2 - y1) * (x + dx - x1)
                for (x1, y1), (x2, y2) in zip(
                    points, points[1:] + points[:1], strict=True
                )
            ]
            assert all(c >= 0 for c in crosses) or all(c <= 0 for c in crosses)


def test_notched_letter_is_omitted_when_only_an_unreadably_thin_border_remains():
    svg = TileSVGVisualizer()._create_tile_rect(
        0,
        0,
        200,
        200,
        "#abc",
        True,
        False,
        1,
        0,
        0,
        "A",
        excluded_rects=((5, 5, 190, 190),),
    )
    assert _texts(svg) == []


def test_layout_header_has_title_and_surface_on_separate_lines():
    surface = Surface(width=2400, height=1200)
    result = solve_tile_layout(
        surface, Tile(width=300, height=600), JointSpec(joint_width=3), "running"
    )
    candidate = result.candidates[result.recommended_index]
    svg = _decode(generate_tile_layout_visualization(candidate, surface))
    root = ET.fromstring(svg)
    ns = "{http://www.w3.org/2000/svg}"
    title = root.find(f'{ns}text[@class="surface-title"]')
    size = root.find(f'{ns}text[@class="surface-info"]')
    drawing = root.find(f'{ns}rect[@data-tile-surface="true"]')
    assert title.text == "Tile layout"
    assert size.text == "Surface: 2400 × 1200 mm"
    assert float(title.get("y")) < float(size.get("y")) < float(drawing.get("y"))
    assert candidate.label not in _texts(svg)


def _saw_lines(svg):
    return re.findall(r'<line[^>]*stroke="#d94801" stroke-width="3"', svg)


def _waste_rects(svg):
    return re.findall(r'<rect[^>]*fill="url\(#waste\)"', svg)


def _dimensions(svg):
    labels = ET.fromstring(svg).iter("{http://www.w3.org/2000/svg}text")
    return [label.get("aria-label") for label in labels]


def test_straight_cut_template_marks_the_saw_line_and_the_strip_to_remove():
    svg = _piece_svg(_rect_tile(287, 600))

    texts = _dimensions(svg)
    assert "287 mm" in texts
    assert "600 mm" in texts
    assert texts.count("CUT 13 mm") == 1
    assert not any(t.startswith("CUT") and t != "CUT 13 mm" for t in texts)
    assert len(_saw_lines(svg)) == 1
    assert len(_waste_rects(svg)) == 1


def test_corner_cut_template_marks_both_saw_lines():
    svg = _piece_svg(_rect_tile(287, 500))

    texts = _dimensions(svg)
    assert "CUT 13 mm" in texts
    assert "CUT 100 mm" in texts
    assert "287 mm" in texts
    assert "500 mm" in texts
    assert len(_saw_lines(svg)) == 2


def test_cut_template_of_a_rotated_tile_measures_from_its_rotated_shape():
    svg = _piece_svg(_rect_tile(287, 300, nominal_width=600, nominal_height=300))

    texts = _dimensions(svg)
    assert "CUT 313 mm" in texts
    assert not any(t.startswith("CUT") and t != "CUT 313 mm" for t in texts)


def test_cut_template_lengths_always_add_up_to_the_whole_tile():
    # 286.6 and 13.4 both round to whole mm that must still sum to 300.
    svg = _piece_svg(_rect_tile(286.6, 600))

    texts = _dimensions(svg)
    assert "287 mm" in texts
    assert "CUT 13 mm" in texts


def test_notched_template_draws_the_opening_and_measures_its_position():
    svg = _piece_svg(
        _rect_tile(
            300,
            300,
            nominal_width=300,
            nominal_height=300,
            kind=TileKind.NOTCHED,
            notches=((50.0, 0.0, 100.0, 100.0),),
        )
    )

    texts = _dimensions(svg)
    assert texts.count("NOTCH 100 mm") == 2  # its width and its height
    assert "50 mm" in texts  # from the left edge to the opening
    assert "150 mm" in texts  # from the opening to the right edge
    assert "200 mm" in texts  # from the opening up to the top edge
    assert not any(t.startswith("CUT") for t in texts)  # nothing is trimmed
    assert len(_waste_rects(svg)) == 2  # the surround is waste, so is the notch


def test_notch_in_the_middle_of_a_tile_is_measured_from_every_side():
    svg = _piece_svg(
        _rect_tile(
            300,
            600,
            kind=TileKind.NOTCHED,
            notches=((100.0, 200.0, 80.0, 60.0),),
        )
    )

    texts = _dimensions(svg)
    assert "NOTCH 80 mm" in texts
    assert "NOTCH 60 mm" in texts
    assert {"100 mm", "120 mm", "200 mm", "340 mm"} <= set(texts)
    assert len(_saw_lines(svg)) == 4


def test_trimmed_and_notched_template_shows_both_kinds_of_waste():
    svg = _piece_svg(
        _rect_tile(
            287,
            600,
            kind=TileKind.NOTCHED,
            notches=((0.0, 0.0, 100.0, 100.0),),
        )
    )

    texts = _dimensions(svg)
    assert "CUT 13 mm" in texts
    assert "NOTCH 100 mm" in texts
    assert len(_saw_lines(svg)) == 3  # trim plus the two internal notch edges


@pytest.mark.parametrize("notched", [True, False])
def test_template_reserves_orange_for_actual_cuts(notched):
    svg = _piece_svg(
        _rect_tile(
            1200,
            600 if notched else 300,
            1200,
            600,
            kind=TileKind.NOTCHED if notched else TileKind.CUT,
            notches=((200, 300, 200, 300),) if notched else (),
        )
    )
    root = ET.fromstring(svg)
    assert sorted(_texts(svg)) == sorted(
        ["1200 mm", "600 mm", "200 mm", "200 mm", "800 mm", "300 mm", "300 mm"]
        if notched
        else ["1200 mm", "300 mm", "300 mm"]
    )
    tile = root.find('.//{*}rect[@fill="url(#waste)"]')
    x, y = float(tile.get("x")), float(tile.get("y"))
    scale = float(tile.get("width")) / 1200
    cuts = [
        tuple(
            round((float(line.get(attr)) - origin) / scale)
            for attr, origin in zip(("x1", "y1", "x2", "y2"), (x, y, x, y))
        )
        for line in root.findall('.//*[@stroke="#d94801"]')
    ]
    assert cuts == (
        [(200, 300, 200, 600), (400, 300, 400, 600), (200, 300, 400, 300)]
        if notched
        else [(0, 300, 1200, 300)]
    )


def test_every_dimension_label_stays_inside_the_canvas():
    tile = _rect_tile(
        287,
        500,
        kind=TileKind.NOTCHED,
        notches=((10.0, 10.0, 5.0, 5.0), (200.0, 300.0, 40.0, 40.0)),
    )
    svg = _piece_svg(tile)

    root = ET.fromstring(svg)
    canvas_w, canvas_h = float(root.get("width")), float(root.get("height"))
    for text in root.iter("{http://www.w3.org/2000/svg}text"):
        assert -1 <= float(text.get("x")) <= canvas_w + 1
        assert -1 <= float(text.get("y")) <= canvas_h + 1


def _label_boxes(svg):
    """Approximate bounding box of every text label (12px bold Arial)."""
    ns = "{http://www.w3.org/2000/svg}"
    boxes = []
    for text in ET.fromstring(svg).iter(f"{ns}text"):
        x, y = float(text.get("x")), float(text.get("y"))
        length = len(text.text) * 7.2
        start = -length / 2 if text.get("text-anchor") == "middle" else 0
        if text.get("transform"):  # rotated -90: reads upward from (x, y)
            boxes.append((x - 12, y - (start + length), x + 3, y - start, text.text))
        else:
            boxes.append((x + start, y - 12, x + start + length, y + 3, text.text))
    return boxes


_SWEEP_NOTCHES = [
    (),
    ((0.0, 0.0, 100.0, 100.0),),  # top-left corner
    ((100.0, 200.0, 80.0, 60.0),),  # floating in the middle
    ((20.0, 10.0, 60.0, 50.0),),  # close to the top edge
    ((20.0, 540.0, 60.0, 50.0),),  # close to the bottom edge
    ((210.0, 500.0, 90.0, 100.0),),  # bottom-right corner
    ((0.0, 250.0, 40.0, 120.0),),  # against the left edge
    ((10.0, 10.0, 5.0, 5.0), (200.0, 300.0, 40.0, 40.0)),
    ((120.0, 0.0, 60.0, 600.0),),  # a full-height slot
]


def _sweep_cases():
    """Every (nominal, trim, notches) worth drawing: openings that don't fit
    inside a trimmed tile are dropped, and an untrimmed, un-notched tile is
    not a cut at all."""
    cases = {}
    for nominal_w, nominal_h in [(300, 600), (600, 300), (200, 200), (600, 1200)]:
        for trim_w, trim_h in [
            (0, 0),
            (1, 0),
            (13, 0),
            (0, 3),
            (3, 3),
            (0, 100),
            (13, 100),
            (150, 150),
        ]:
            width, height = nominal_w - trim_w, nominal_h - trim_h
            for notches in _SWEEP_NOTCHES:
                kept = tuple(
                    n for n in notches if n[0] + n[2] <= width and n[1] + n[3] <= height
                )
                if notches and not kept:
                    continue
                if not kept and (trim_w, trim_h) == (0, 0):
                    continue
                cases[(nominal_w, nominal_h, trim_w, trim_h, kept)] = None
    return list(cases)


@pytest.mark.parametrize(
    ("nominal_w", "nominal_h", "trim_w", "trim_h", "kept"), _sweep_cases()
)
def test_labels_never_overlap_and_stay_inside_the_canvas(
    nominal_w, nominal_h, trim_w, trim_h, kept
):
    width, height = nominal_w - trim_w, nominal_h - trim_h
    svg = _piece_svg(
        _rect_tile(
            width,
            height,
            nominal_w,
            nominal_h,
            kind=TileKind.NOTCHED if kept else TileKind.CUT,
            notches=tuple(kept),
        )
    )

    root = ET.fromstring(svg)
    canvas_w, canvas_h = float(root.get("width")), float(root.get("height"))
    boxes = _label_boxes(svg)
    for left, top, right, bottom, text in boxes:
        assert left >= 0 and top >= 0, f"{text!r} leaves the canvas"
        assert right <= canvas_w and bottom <= canvas_h, f"{text!r} leaves the canvas"
    for i, a in enumerate(boxes):
        for b in boxes[i + 1 :]:
            overlaps = (
                a[0] < b[2] - 1
                and b[0] < a[2] - 1
                and a[1] < b[3] - 1
                and b[1] < a[3] - 1
            )
            assert not overlaps, f"{a[4]!r} overlaps {b[4]!r}"


def test_notch_is_drawn_where_the_layout_puts_it_measured_from_the_top():
    # Surface y runs downward in the layout, so a notch 100 mm from the top
    # edge must be 100 mm from the top of the template as well.
    svg = _piece_svg(
        _rect_tile(
            300,
            600,
            kind=TileKind.NOTCHED,
            notches=((0.0, 100.0, 50.0, 60.0),),
        )
    )

    root = ET.fromstring(svg)
    ns = "{http://www.w3.org/2000/svg}"
    waste = [r for r in root.iter(f"{ns}rect") if r.get("fill") == "url(#waste)"]
    tile_rect, notch_rect = waste
    scale = float(tile_rect.get("width")) / 300
    from_top = (float(notch_rect.get("y")) - float(tile_rect.get("y"))) / scale
    assert from_top == pytest.approx(100, abs=0.5)
    assert float(notch_rect.get("height")) / scale == pytest.approx(60, abs=0.5)
    texts = _dimensions(svg)
    assert "NOTCH 60 mm" in texts
    assert "100 mm" in texts  # from the top edge down to the opening
    assert "440 mm" in texts  # from the opening down to the bottom edge


def test_rectangular_templates_are_valid_svg_data_urls():
    assert generate_piece_diagram(_rect_tile(287, 600), "#d9c98a").startswith(
        "data:image/svg+xml;base64,"
    )


def _solve_simple():
    surface = Surface(
        width=909,
        height=1206,
        cutouts=(Cutout(x=100, y=100, width=100, height=100, label="socket"),),
    )
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)
    return surface, solve_tile_layout(
        surface, tile, joint, bond_pattern="stack", candidate_count=3, sample_steps=6
    )


def test_saved_diagram_labels_are_escaped_without_changing_geometry_or_user_names():
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]
    original = ET.fromstring(
        _decode(generate_saved_tile_diagram(candidate, surface, "Ägare <room>"))
    )
    translated = ET.fromstring(
        _decode(
            generate_saved_tile_diagram(
                candidate,
                surface,
                "Ägare <room>",
                labels={
                    "surface": "Yta <mått>",
                    "full": "Hel <platta>",
                    "notched": "Urjackad",
                    "sliver": "Smal bit",
                    "cuts": "Storlekar & kaplista",
                },
            )
        )
    )
    shapes = lambda root: [
        (node.tag, node.attrib)
        for node in root.iter()
        if node.tag.rsplit("}", 1)[-1] in {"rect", "polygon", "path"}
    ]
    assert shapes(translated) == shapes(original)
    text = " ".join(translated.itertext())
    assert "Ägare <room>" in text
    assert "socket" in text
    assert "Hel <platta>" in text
    assert "Yta <mått>: 909 × 1206 mm" in text
    assert "Storlekar & kaplista" in text


def test_visualization_is_a_valid_svg_data_url():
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]

    data_url = generate_tile_layout_visualization(
        candidate, surface, project_name="Kitchen splashback"
    )
    svg = _decode(data_url)

    assert svg.startswith("<?xml")
    assert "<svg" in svg
    assert "Kitchen splashback" in svg
    ET.fromstring(svg)


def test_saved_and_diagonal_svg_data_urls_are_well_formed():
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]
    ET.fromstring(_decode(generate_saved_tile_diagram(candidate, surface)))

    diagonal_surface = Surface(width=1500, height=1200)
    diagonal_result = solve_tile_layout(
        diagonal_surface,
        Tile(width=300, height=150),
        JointSpec(joint_width=3),
        bond_pattern="diagonal",
        candidate_count=3,
        sample_steps=6,
    )
    diagonal_tile = next(
        tile
        for tile in diagonal_result.candidates[0].tiles
        if tile.kind != TileKind.FULL and tile.vertices
    )
    ET.fromstring(_decode(generate_diagonal_piece_diagram(diagonal_tile, "#d9c98a")))


def test_diagonal_piece_rendering_terminates_when_annotations_do_not_fit():
    vertices = ((-150.0, -213.0), (-150.0, 213.0), (62.8, 0.0))
    tile = PlacedTile(
        x=0,
        y=0,
        width=300,
        height=426,
        rotated=False,
        kind=TileKind.CUT,
        nominal_width=300,
        nominal_height=600,
        vertices=vertices,
        local_vertices=vertices,
    )

    svg = _decode(generate_diagonal_piece_diagram(tile, "#d9c98a"))

    ET.fromstring(svg)
    assert "CUT" in svg


def test_svg_has_intrinsic_dimensions_and_no_css_variables():
    """Load-bearing for browser-side PNG rasterization — see module docstring."""
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    svg_tag = re.search(r"<svg[^>]*>", svg).group(0)
    assert re.search(r'width="\d', svg_tag), (
        "svg root must carry an intrinsic width attribute"
    )
    assert re.search(r'height="\d', svg_tag), (
        "svg root must carry an intrinsic height attribute"
    )
    assert "var(" not in svg, (
        "tile SVG must use literal hex colors, not CSS custom properties"
    )


def test_svg_renders_a_rect_per_placed_tile():
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    # One outline rect for the surface + one per tile + one per cutout, at minimum.
    assert svg.count("<rect") >= len(candidate.tiles) + 1


def test_sliver_tiles_get_the_revision_red_stroke():
    surface = Surface(width=1000, height=600)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=0)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="stack",
        candidate_count=3,
        sample_steps=4,
        min_edge_cut=250,
    )
    sliver_candidate = next(c for c in result.candidates if c.metrics.sliver_count > 0)

    svg = _decode(generate_tile_layout_visualization(sliver_candidate, surface))

    assert "#cc2200" in svg


def test_empty_candidate_falls_back_to_placeholder_svg():
    visualizer = TileSVGVisualizer()
    svg = visualizer.generate_layout_visualization(None, Surface(width=100, height=100))
    assert "No tile layout available" in svg


def test_generate_saved_tile_diagram_matches_live_contract():
    surface, result = _solve_simple()
    candidate = result.candidates[result.recommended_index]

    saved = generate_saved_tile_diagram(candidate, surface, project_name="Saved plan")
    svg = _decode(saved)

    assert "Saved plan" in svg
    assert "var(" not in svg


def test_assign_size_colors_ignores_full_tiles_and_is_deterministic():
    common = {"rotated": False, "nominal_width": 100, "nominal_height": 100}
    tiles = [
        PlacedTile(x=0, y=0, width=100, height=100, kind=TileKind.FULL, **common),
        PlacedTile(x=0, y=0, width=50, height=100, kind=TileKind.CUT, **common),
        PlacedTile(x=0, y=0, width=50, height=100, kind=TileKind.CUT, **common),
        PlacedTile(
            x=0,
            y=0,
            width=30,
            height=100,
            kind=TileKind.NOTCHED,
            notch_area=10,
            **common,
        ),
    ]

    colors = assign_size_colors(tiles)

    # One entry per distinct non-full size — the repeated 50x100 CUT tile
    # doesn't produce a second entry, and the FULL tile produces none.
    assert set(colors.keys()) == {(50, 100, 100, 100), (30, 100, 100, 100)}
    assert len(set(colors.values())) == 2  # the two sizes get different colors
    # Calling it again on the same input must produce the exact same mapping
    # (the SVG and the API's fill_color field both depend on this).
    assert assign_size_colors(tiles) == colors


def test_size_colors_never_collide_with_the_fixed_full_tile_color():
    _surface, result = _solve_simple()
    for candidate in result.candidates:
        colors = assign_size_colors(candidate.tiles)
        assert FULL_TILE_FILL not in colors.values()


def test_svg_uses_a_distinct_color_per_cut_size():
    surface = Surface(width=8400, height=2400)
    tile = Tile(width=300, height=600)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="running",
        offset_fraction=0.5,
        candidate_count=3,
        sample_steps=8,
    )
    candidate = result.candidates[result.recommended_index]
    colors = assign_size_colors(candidate.tiles)
    assert len(colors) > 1  # this surface genuinely produces several cut sizes

    svg = _decode(generate_tile_layout_visualization(candidate, surface))
    for hex_color in colors.values():
        assert hex_color in svg


def test_tile_size_key_disambiguates_polygons_sharing_a_bounding_box():
    # A triangle and a pentagon can share a bounding box (both clipped from
    # the same corner region) -- the key must not conflate them.
    common = {
        "x": 0,
        "y": 0,
        "width": 10,
        "height": 10,
        "rotated": False,
        "nominal_width": 100,
        "nominal_height": 100,
        "kind": TileKind.CUT,
    }
    triangle = PlacedTile(vertices=((0.0, 0.0), (10.0, 0.0), (0.0, 10.0)), **common)
    pentagon = PlacedTile(
        vertices=((0.0, 0.0), (10.0, 0.0), (10.0, 5.0), (5.0, 10.0), (0.0, 10.0)),
        **common,
    )

    assert tile_size_key(triangle) != tile_size_key(pentagon)


def test_tile_size_key_includes_nominal_shape_for_axis_aligned_tiles():
    """Axis-aligned pieces with different source tile shapes must not collide."""
    tile = PlacedTile(
        x=0,
        y=0,
        width=50,
        height=100,
        rotated=False,
        kind=TileKind.CUT,
        nominal_width=100,
        nominal_height=100,
    )
    assert tile_size_key(tile) == (50, 100, 100, 100)


def test_same_size_cut_from_a_tile_and_from_a_rotated_tile_are_different_cuts():
    # 287x300 is a 13 mm trim off a 300x600 tile, but a 313 mm trim off a
    # rotated 600x300 one (herringbone mixes both).
    common = {
        "x": 0,
        "y": 0,
        "width": 287,
        "height": 300,
        "rotated": False,
        "kind": TileKind.CUT,
    }
    upright = PlacedTile(nominal_width=300, nominal_height=600, **common)
    rotated = PlacedTile(nominal_width=600, nominal_height=300, **common)

    assert tile_size_key(upright) != tile_size_key(rotated)


def test_tile_size_key_separates_different_notches_of_the_same_size():
    common = {
        "x": 0,
        "y": 0,
        "width": 300,
        "height": 300,
        "rotated": False,
        "kind": TileKind.NOTCHED,
        "nominal_width": 300,
        "nominal_height": 300,
    }
    corner = PlacedTile(notches=((0.0, 0.0, 100.0, 100.0),), **common)
    other_corner = PlacedTile(notches=((200.0, 0.0, 100.0, 100.0),), **common)
    same_as_corner = PlacedTile(notches=((0.2, 0.0, 99.8, 100.0),), **common)
    plain = PlacedTile(**{**common, "kind": TileKind.CUT})

    assert tile_size_key(corner) != tile_size_key(other_corner)
    assert tile_size_key(corner) == tile_size_key(same_as_corner)
    assert tile_size_key(corner) != tile_size_key(plain)


def test_diagonal_svg_draws_polygons_not_rects_for_tiles():
    surface = Surface(width=1500, height=1200)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    assert svg.count("<polygon") >= len(candidate.tiles)


def test_diagonal_svg_has_intrinsic_dimensions_and_no_css_variables():
    """Same PNG-export contract as the axis-aligned bonds — see
    test_svg_has_intrinsic_dimensions_and_no_css_variables above."""
    surface = Surface(width=1500, height=1200)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    svg_tag = re.search(r"<svg[^>]*>", svg).group(0)
    assert re.search(r'width="\d', svg_tag)
    assert re.search(r'height="\d', svg_tag)
    assert "var(" not in svg


def test_diagonal_svg_uses_cut_letters_not_repeated_dimensions():
    """Dimensions belong in the cut list, not on every diagonal tile."""
    surface = Surface(width=1500, height=1200)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]
    assert any(
        t.kind != TileKind.FULL for t in candidate.tiles
    )  # sanity: real cut pieces exist
    full_tile = next(t for t in candidate.tiles if t.kind == TileKind.FULL)

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    full_label = f"{full_tile.nominal_width:.0f}\u00d7{full_tile.nominal_height:.0f}"
    assert full_label not in _texts(svg)
    assert any(re.fullmatch(r"[A-Z]+", text) for text in _texts(svg))


def test_diagonal_piece_template_keeps_description_text_outside_svg():
    surface = Surface(width=1500, height=1200)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]
    cut_tile = next(
        t for t in candidate.tiles if t.kind != TileKind.FULL and t.vertices is not None
    )

    svg = _decode(generate_diagonal_piece_diagram(cut_tile, "#d9c98a"))

    assert "Piece A" not in svg
    assert "Final size:" not in svg
    assert "Colored area = keep" not in svg
    assert "CUT " in svg


def test_diagonal_piece_template_measures_boundary_offsets_outside_piece():
    vertices = ((-150.0, -213.0), (-150.0, 213.0), (62.8, 0.0))
    tile = PlacedTile(
        x=0,
        y=0,
        width=300,
        height=426,
        rotated=False,
        kind=TileKind.CUT,
        nominal_width=300,
        nominal_height=600,
        vertices=vertices,
        local_vertices=vertices,
    )

    svg = _decode(generate_diagonal_piece_diagram(tile, "#d9c98a"))

    # The two 87mm corner offsets locate the cut intersections on the
    # original 600mm tile; 426mm is the kept boundary and 301mm are the cuts.
    assert sorted(_texts(svg)) == ["301 mm", "301 mm", "426 mm", "87 mm", "87 mm"]
    assert _dimensions(svg).count("CUT 301 mm") == 2
    assert len(_saw_lines(svg)) == 2
    assert svg.count('stroke="#827e70"') == 15  # five dimensions with extensions
    labels = [
        (float(label.get("x")), float(label.get("y")), label.text)
        for label in ET.fromstring(svg).iter("{http://www.w3.org/2000/svg}text")
    ]
    boxes = [
        (x - len(text) * 7.2 / 2, y - 14, x + len(text) * 7.2 / 2, y + 3)
        for x, y, text in labels
    ]
    for i, box in enumerate(boxes):
        for other in boxes[i + 1 :]:
            assert not (
                box[0] < other[2] + 4
                and box[2] + 4 > other[0]
                and box[1] < other[3] + 4
                and box[3] + 4 > other[1]
            )


def test_diagonal_svg_suppresses_labels_when_tiles_render_too_small():
    """Regression test for a real reported bug: a large surface with small
    tiles produced hundreds of overlapping/smeared labels. The bug was
    gating on the rotated piece's *bounding box* (inflated relative to its
    true footprint) instead of its real scaled size — see
    _create_tile_polygon. 4400x2200mm / 300x100mm tile is the exact
    surface/tile combination that was reported broken."""
    surface = Surface(width=4400, height=2200)
    tile = Tile(width=300, height=100)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_herringbone",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]
    assert (
        candidate.metrics.full_tile_count > 0
    )  # sanity: labels would exist if not suppressed

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    assert (
        svg.count("tile-label") == 1
    )  # only the CSS class definition, no rendered <text> elements


def test_diagonal_herringbone_svg_shows_labels_when_there_is_room():
    """Companion to the regression test above — guards against
    over-correcting the fix into never showing a label at all."""
    surface = Surface(width=2000, height=1500)
    tile = Tile(width=300, height=150)
    joint = JointSpec(joint_width=3)
    result = solve_tile_layout(
        surface,
        tile,
        joint,
        bond_pattern="diagonal_herringbone",
        candidate_count=3,
        sample_steps=6,
    )
    candidate = result.candidates[result.recommended_index]

    svg = _decode(generate_tile_layout_visualization(candidate, surface))

    assert svg.count("tile-label") > 1


def _perimeter_layout(gap):
    surface = Surface(width=2400, height=1200)
    result = solve_tile_layout(
        surface,
        Tile(width=300, height=600),
        JointSpec(joint_width=5, perimeter_gap=gap),
        "stack",
        candidate_count=1,
    )
    return surface, result.candidates[result.recommended_index]


def test_perimeter_gap_is_marked_as_a_labelled_hatched_band():
    surface, candidate = _perimeter_layout(190)
    root = ET.fromstring(
        _decode(generate_tile_layout_visualization(candidate, surface, None, 190))
    )
    ns = "{http://www.w3.org/2000/svg}"
    band = root.find(f'{ns}rect[@data-perimeter-gap="true"]')
    assert band is not None
    assert band.get("fill") == "url(#perimeter-hatch)"
    drawing = root.find(f'{ns}rect[@data-tile-surface="true"]')
    scale = float(drawing.get("width")) / surface.width
    inner = root.find(f'{ns}rect[@data-perimeter-inner="true"]')
    assert float(inner.get("x")) == pytest.approx(
        float(drawing.get("x")) + 190 * scale, abs=0.1
    )
    assert float(inner.get("width")) == pytest.approx((2400 - 380) * scale, abs=0.1)
    labels = [node.text for node in root.iter(f"{ns}text")]
    assert "Perimeter gap 190 mm" in labels
    assert "Perimeter gap" in labels  # legend entry


def test_no_perimeter_marking_without_a_gap():
    surface, candidate = _perimeter_layout(0)
    svg = _decode(generate_tile_layout_visualization(candidate, surface, None, 0))
    assert "data-perimeter-gap" not in svg
    assert "Perimeter gap" not in svg


def test_saved_diagram_uses_translated_perimeter_label():
    surface, candidate = _perimeter_layout(50)
    svg = _decode(
        generate_saved_tile_diagram(
            candidate, surface, "Gang", {"perimeter": "Kantavstand"}, 50
        )
    )
    assert "Kantavstand 50 mm" in svg


def test_saved_layout_redraw_marks_the_stored_perimeter_gap():
    from partsible.saved_diagrams import render_saved_tile_layout

    _surface, candidate = _perimeter_layout(120)
    tiles = [
        {
            "x": t.x,
            "y": t.y,
            "width": t.width,
            "height": t.height,
            "kind": t.kind.value,
        }
        for t in candidate.tiles
    ]
    surface_data = {"width": 2400, "height": 1200, "cutouts": []}
    layout = {"tiles": tiles}
    marked = _decode(
        render_saved_tile_layout(
            surface_data, layout, "Gang", {"perimeter_gap": 120, "joint_width": 5}
        )
    )
    assert "Perimeter gap 120 mm" in marked
    older = _decode(render_saved_tile_layout(surface_data, layout, "Gang"))
    assert "data-perimeter-gap" not in older


def test_only_the_sides_with_a_gap_are_edged_and_labelled():
    surface = Surface(width=2400, height=1200)
    result = solve_tile_layout(
        surface,
        Tile(width=300, height=600),
        JointSpec(joint_width=5, perimeter_gaps=(0, 100, 0, 150)),
        "stack",
        candidate_count=1,
    )
    candidate = result.candidates[result.recommended_index]
    root = ET.fromstring(
        _decode(
            generate_tile_layout_visualization(
                candidate, surface, None, (0, 100, 0, 150)
            )
        )
    )
    ns = "{http://www.w3.org/2000/svg}"
    edges = {node.get("data-perimeter-edge") for node in root.iter(f"{ns}line")} - {
        None
    }
    assert edges == {"left", "right"}
    labels = {
        node.get("data-perimeter-label"): node.text
        for node in root.iter(f"{ns}text")
        if node.get("data-perimeter-label")
    }
    assert labels == {"left": "Perimeter gap 150 mm", "right": "Perimeter gap 100 mm"}
    assert "rotate(-90" in root.find(f'{ns}text[@data-perimeter-label="left"]').get(
        "transform"
    )
    assert min(t.x for t in candidate.tiles) == pytest.approx(150)


def test_saved_redraw_reads_per_side_gaps_from_the_bond_data():
    from partsible.saved_diagrams import render_saved_tile_layout

    _surface, candidate = _perimeter_layout(0)
    tiles = [
        {"x": t.x, "y": t.y, "width": t.width, "height": t.height, "kind": t.kind.value}
        for t in candidate.tiles
    ]
    svg = _decode(
        render_saved_tile_layout(
            {"width": 2400, "height": 1200, "cutouts": []},
            {"tiles": tiles},
            "Gang",
            {"perimeter_gap": 40, "perimeter_top": 0, "perimeter_bottom": 0},
        )
    )
    assert 'data-perimeter-label="left"' in svg
    assert 'data-perimeter-label="top"' not in svg
