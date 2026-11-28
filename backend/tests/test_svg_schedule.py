import xml.etree.ElementTree as ET

from partsible.svg_visualization import SVGCuttingVisualizer


def test_described_parts_show_their_cut_length_in_the_board():
    svg = SVGCuttingVisualizer().generate_svg_cut_list(
        [[1800]], 3000, part_labels={1800: "Uprights"}
    )
    root = ET.fromstring(svg)
    texts = [
        (element.text, float(element.get("y")))
        for element in root.iter()
        if element.tag.endswith("text") and element.text in {"1 800", "Uprights"}
    ]
    assert [text for text, _ in texts] == ["1 800", "Uprights"]
    assert texts[0][1] < texts[1][1]
    assert "CUT SCHEDULE" not in svg


def test_descriptions_are_escaped_and_do_not_replace_decimal_lengths():
    svg = SVGCuttingVisualizer().generate_svg_cut_list(
        [[1800.5]], 3000, part_labels={1800.5: "Rail & <edge>"}
    )
    root = ET.fromstring(svg)
    assert "1 800.5" in list(root.itertext())
    assert "Rail & <edge>" in list(root.itertext())
    assert "CUT SCHEDULE" not in svg


def test_offcut_text_is_not_drawn_when_it_would_overflow():
    svg = SVGCuttingVisualizer().generate_svg_cut_list([[4800]], 5000)
    assert ">OFFCUT</text>" not in svg


def test_svg_keeps_a_schedule_when_a_piece_is_too_small_to_label():
    svg = SVGCuttingVisualizer().generate_svg_cut_list(
        [[2500.4, 0.49]], 3000.49, saw_blade_width=3.25
    )

    assert "Cut order" in svg
    assert "B1: 2 500.4 · 0.49 mm" in svg


def test_offcuts_preserve_the_solver_geometry_and_kerf():
    cuts = [
        [1200, 1200, 450],
        [1200, 1200, 450],
        [800, 800, 800, 450],
        [800, 450, 450, 450],
    ]
    root = ET.fromstring(
        SVGCuttingVisualizer().generate_svg_cut_list(cuts, [3000, 3000, 3000, 2400], 3)
    )
    offcuts = [
        element for element in root.iter() if element.get("class") == "offcut-label"
    ]
    assert [label.get("data-length") for label in offcuts] == [
        "144",
        "144",
        "141",
        "241",
    ]
    bands = [
        element
        for element in root.iter()
        if element.tag.endswith("rect") and element.get("fill") == "#cc2200"
    ]
    markers = [
        element
        for element in root.iter()
        if element.get("vector-effect") == "non-scaling-stroke"
    ]
    assert len(markers) == len(bands) == 10
    assert all(float(band.get("width")) == 0.8 for band in bands)
    assert root.get("width") == "848"


def test_long_names_never_replace_lengths_or_spill_into_neighbouring_parts():
    name = "Very long user-entered part name " * 10
    root = ET.fromstring(
        SVGCuttingVisualizer().generate_svg_cut_list(
            [[450, 450]], 3000, part_labels={450: name}
        )
    )
    assert name not in list(root.itertext())
    assert list(root.itertext()).count("450") == 2


def test_narrow_stock_has_separate_header_and_offcut_lines():
    root = ET.fromstring(SVGCuttingVisualizer().generate_svg_cut_list([[30]], 40))
    board = next(
        element for element in root.iter() if element.get("class") == "board-label"
    )
    offcut = next(
        element for element in root.iter() if element.get("class") == "offcut-label"
    )
    assert float(board.get("y")) < float(offcut.get("y"))
    assert float(offcut.get("x")) >= 160


def test_short_stock_offcuts_do_not_collide_with_the_next_board_heading():
    root = ET.fromstring(
        SVGCuttingVisualizer().generate_svg_cut_list([[10], [10]], [40, 40])
    )
    headings = [
        element for element in root.iter() if element.get("class") == "board-label"
    ]
    offcuts = [
        element for element in root.iter() if element.get("class") == "offcut-label"
    ]
    assert float(headings[1].get("y")) - float(offcuts[0].get("y")) >= 26


def test_long_fallback_schedule_wraps_without_losing_any_cuts():
    root = ET.fromstring(
        SVGCuttingVisualizer().generate_svg_cut_list([[1] * 150], 3000)
    )
    lines = [
        element.text for element in root.iter() if element.get("class") == "legend-text"
    ]
    assert len(lines) > 1
    assert all(len(line) <= 96 for line in lines)
    assert sum(line.split().count("1") for line in lines) == 150
