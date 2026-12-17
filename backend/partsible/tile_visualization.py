"""
Tile/surface layout visualization system using SVG.

Follows the same contract as svg_visualization.py and sheet_visualization.py:
a single self-contained SVG string (intrinsic width/height, inline styles,
literal hex colors — no CSS custom properties), because a saved diagram is
later rasterized to PNG client-side with no page stylesheet or webfonts
available (see frontend/src/utils/svgToPng.js). Do not introduce `var(...)`
or any color outside COLORS/this module's own literal palette.

Joints and the perimeter gap are drawn implicitly: PlacedTile coordinates
already exclude joint spacing (each lattice pitch is tile + joint), so the
background color visible between drawn tile rectangles *is* the grout line,
at true scale. Nothing extra needs to be drawn for a joint.
"""

import base64
import colorsys
import itertools
import math
import textwrap
from xml.sax.saxutils import escape

from .tile_layout.geometry import PERIMETER_SIDES, JointSpec, TileKind
from .visualization_constants import get_css_styles

_SVG_TEXT_ENTITIES = {'"': "&quot;", "'": "&apos;"}


def perimeter_gaps(perimeter) -> tuple[float, float, float, float]:
    """(top, right, bottom, left) from one width, a JointSpec, a stored
    joint/bond dict (perimeter_gap plus optional perimeter_<side>), or a
    four-tuple."""
    if isinstance(perimeter, JointSpec):
        return tuple(perimeter.side_gap(side) for side in PERIMETER_SIDES)
    if isinstance(perimeter, dict):
        uniform = float(perimeter.get("perimeter_gap") or 0)
        return tuple(
            uniform
            if perimeter.get(f"perimeter_{side}") is None
            else float(perimeter[f"perimeter_{side}"])
            for side in PERIMETER_SIDES
        )
    if isinstance(perimeter, (tuple, list)):
        return tuple(float(g) for g in perimeter)
    return (float(perimeter or 0),) * 4


# Muted, desaturated tones shared with the cutting/sheet visualizers — kept
# clear of amber (the frontend page's one accent) and revision red (reserved
# here for slivers, exactly as the design system reserves it for "over-limit
# and delete affordances" elsewhere).
FULL_TILE_FILL = "#c7d9c0"
_SLIVER_STROKE = "#cc2200"
_INK = "#16150f"
_BACKGROUND = "#ecebe4"


def _generate_size_palette(count: int) -> list[str]:
    """`count` light, muted hues for coloring cut/notched tiles by their
    exact size (see assign_size_colors).

    Hues use two broad arcs, while lightness and saturation vary independently.
    This keeps adjacent entries distinguishable when a layout has many cut
    sizes, while avoiding the fixed green and red meanings.

    Assigned by a golden-ratio step (i * 0.618... mod 1) rather than an even
    i/count split: an even split packs the first few entries close together
    whenever the actual distinct-size count is smaller than `count` (the
    common case — most bond patterns produce well under a dozen distinct cut
    sizes), which is exactly when they need to be most different. The golden
    ratio scatters every prefix of the sequence roughly evenly across the
    whole arc instead."""
    golden = 0.6180339887498949
    hue_arcs = ((25, 85), (145, 340))
    colors = []
    for i in range(count):
        hue = (i * golden) % 1.0
        arc_start, arc_end = hue_arcs[i % len(hue_arcs)]
        hue_deg = arc_start + hue * (arc_end - arc_start)
        lightness = 0.68 + ((i * 0.38196601125) % 1.0) * 0.16
        saturation = 0.42 + ((i * 0.2360679775) % 1.0) * 0.16
        r, g, b = colorsys.hls_to_rgb(hue_deg / 360, lightness, saturation)
        colors.append(f"#{int(r * 255):02x}{int(g * 255):02x}{int(b * 255):02x}")
    return colors


# Comfortably more than a typical bond pattern's distinct cut-size count
# (single digits in practice); beyond this the palette repeats and two
# unrelated sizes could share a color — an accepted MVP limitation, not
# silently wrong (the dimension label and cut list still disambiguate).
_SIZE_PALETTE = _generate_size_palette(14)


def tile_size_key(t) -> tuple:
    """The key assign_size_colors groups tiles by. Exposed (not a
    underscore-private helper) because api.py's fill_color lookup must
    compute the exact same key a second time — this is the one place the
    key is defined, so the SVG (grouped here) and the API response (set in
    api.py from this same function) can never drift apart.

    A bounding-box match alone (round(width), round(height)) isn't enough
    to guarantee two *diagonal* pieces are actually the same shape — a
    triangle and a pentagon can share a bounding box — so a diagonal
    tile's key also includes its vertex count and true polygon area.
    Axis-aligned tiles are keyed by the piece, the tile it was cut from (the
    same 287x300 piece is a 13 mm trim of a 300x600 tile but a 313 mm trim of
    a rotated one, as herringbone mixes both), and the exact opening notches
    cut into it, so every key is one physical cut and has one template."""
    if t.vertices is not None:
        return (
            round(t.width),
            round(t.height),
            round(t.nominal_width),
            round(t.nominal_height),
            len(t.vertices),
            round(t.area),
        )
    key = (
        round(t.width),
        round(t.height),
        round(t.nominal_width),
        round(t.nominal_height),
    )
    if t.notches:
        key += tuple(sorted(tuple(round(v) for v in notch) for notch in t.notches))
    return key


def assign_size_colors(tiles) -> dict[tuple, str]:
    """Deterministic size -> color mapping, one entry per distinct
    tile_size_key() among non-full tiles (a notched piece is a different cut
    from a plain one, or from one with its opening elsewhere, so it gets its
    own key — the diagram still marks the notch with a hatch overlay rather
    than a second color). Ordered by descending area so the biggest/most common groups get
    the earliest, most distinguishable palette entries.

    Pure function of `tiles`, so the SVG (drawn here) and the API's
    PlacedTileInfo.fill_color (set in api.py from this same function) can
    never drift apart — there is exactly one place this mapping is computed."""
    ordered = _ordered_cut_keys(tiles)
    return {key: _SIZE_PALETTE[i % len(_SIZE_PALETTE)] for i, key in enumerate(ordered)}


def _ordered_cut_keys(tiles) -> list[tuple]:
    areas: dict[tuple, float] = {}
    for t in tiles:
        if t.kind != TileKind.FULL:
            areas.setdefault(tile_size_key(t), t.area)
    return sorted(areas, key=lambda key: areas[key], reverse=True)


def _label_for_index(index: int) -> str:
    label = ""
    while True:
        label = chr(65 + index % 26) + label
        index = index // 26 - 1
        if index < 0:
            return label


def assign_size_labels(tiles) -> dict[tuple, str]:
    return {key: _label_for_index(i) for i, key in enumerate(_ordered_cut_keys(tiles))}


def _cut_label_position(points, openings, label):
    """Fit the complete letter box inside retained material, never an opening."""
    half_width, half_height = len(label) * 3.5 + 6.1, 10.1
    left, right = min(x for x, _ in points), max(x for x, _ in points)
    top, bottom = min(y for _, y in points), max(y for _, y in points)
    openings = [
        (x, y, w, h)
        for x, y, w, h in openings
        if x < right and x + w > left and y < bottom and y + h > top
    ]

    def fits(cx, cy):
        for dx in (-half_width, half_width):
            for dy in (-half_height, half_height):
                x, y = cx + dx, cy + dy
                crosses = [
                    (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
                    for (x1, y1), (x2, y2) in zip(
                        points, points[1:] + points[:1], strict=True
                    )
                ]
                if not (all(c >= 0 for c in crosses) or all(c <= 0 for c in crosses)):
                    return False
        return not any(
            cx + half_width > x
            and cx - half_width < x + w
            and cy + half_height > y
            and cy - half_height < y + h
            for x, y, w, h in openings
        )

    center = (
        sum(x for x, _ in points) / len(points),
        sum(y for _, y in points) / len(points),
    )
    if fits(*center):
        return center

    # Opening edges divide the bounding box into unobstructed cells. Prefer
    # the largest cell whose letter box also fits the actual polygon.
    xs = sorted(
        {left, right}
        | {
            max(left, min(right, edge))
            for x, _, w, _ in openings
            for edge in (x, x + w)
        }
    )
    ys = sorted(
        {top, bottom}
        | {
            max(top, min(bottom, edge))
            for _, y, _, h in openings
            for edge in (y, y + h)
        }
    )
    cells = sorted(
        (
            ((x2 - x1) * (y2 - y1), (x1 + x2) / 2, (y1 + y2) / 2)
            for x1, x2 in itertools.pairwise(xs)
            for y1, y2 in itertools.pairwise(ys)
            if x2 - x1 >= half_width * 2 and y2 - y1 >= half_height * 2
        ),
        reverse=True,
    )
    return next(((x, y) for _, x, y in cells if fits(x, y)), None)


class TileSVGVisualizer:
    """SVG-based tile/surface layout diagram generator."""

    def __init__(self, labels: dict[str, str] | None = None):
        self.labels = labels or {}

    def _create_svg_header(self, width: int, height: int) -> str:
        return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg width="{width}" height="{height}" viewBox="0 0 {width} {height}"
     xmlns="http://www.w3.org/2000/svg">
  <defs>
    <pattern id="notch-hatch" width="6" height="6" patternUnits="userSpaceOnUse"
             patternTransform="rotate(45)">
      <rect width="6" height="6" fill="{_BACKGROUND}"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#8f8d80" stroke-width="1"/>
    </pattern>
    <pattern id="notch-overlay" width="6" height="6" patternUnits="userSpaceOnUse"
             patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(22,21,15,0.4)" stroke-width="1.5"/>
    </pattern>
    <pattern id="perimeter-hatch" width="8" height="8" patternUnits="userSpaceOnUse"
             patternTransform="rotate(-45)">
      <rect width="8" height="8" fill="{_BACKGROUND}"/>
      <line x1="0" y1="0" x2="0" y2="8" stroke="#b4b1a3" stroke-width="1"/>
    </pattern>
    <style>
{get_css_styles("tile")}
    </style>
  </defs>
  <rect width="100%" height="100%" fill="{_BACKGROUND}"/>
'''

    def svg_to_base64(self, svg_content: str) -> str:
        svg_b64 = base64.b64encode(svg_content.encode("utf-8")).decode("utf-8")
        return f"data:image/svg+xml;base64,{svg_b64}"

    def _create_header_section(self, title_lines: list[str], label: str) -> str:
        parts = [
            f'<text x="40" y="{28 + index * 22}" class="surface-title">'
            f"{escape(line, _SVG_TEXT_ENTITIES)}</text>"
            for index, line in enumerate(title_lines)
        ]
        parts.append(
            f'<text x="40" y="{28 + len(title_lines) * 22}" class="surface-info">'
            f"{escape(label, _SVG_TEXT_ENTITIES)}</text>"
        )
        return "".join(parts)

    def _create_tile_rect(
        self,
        x: float,
        y: float,
        width: float,
        height: float,
        fill: str,
        is_notched: bool,
        is_sliver: bool,
        scale: float,
        x_off: float,
        y_off: float,
        label: str | None = None,
        excluded_rects=(),
    ) -> str:
        px, py = x_off + x * scale, y_off + y * scale
        pw, ph = width * scale, height * scale
        stroke = _SLIVER_STROKE if is_sliver else _INK
        stroke_width = 2 if is_sliver else 1

        elements = [
            (
                f'<rect x="{px:.1f}" y="{py:.1f}" width="{pw:.1f}" height="{ph:.1f}" '
                f'fill="{fill}" stroke="{stroke}" stroke-width="{stroke_width}"/>'
            )
        ]
        if is_notched:
            # A hatch overlay, not a second fill color: notched pieces keep
            # their size's own color (the hatch is the only signal that this
            # piece also needs a notch cut, not which size it is).
            elements.append(
                f'<rect x="{px:.1f}" y="{py:.1f}" width="{pw:.1f}" height="{ph:.1f}" fill="url(#notch-overlay)" pointer-events="none"/>'
            )

        position = (
            _cut_label_position(
                [(px, py), (px + pw, py), (px + pw, py + ph), (px, py + ph)],
                excluded_rects,
                label,
            )
            if label
            else None
        )
        if position:
            elements.append(
                f'<text x="{position[0]:.1f}" y="{position[1]:.1f}" '
                f'class="tile-label" font-weight="bold" text-anchor="middle" '
                f'dominant-baseline="middle">{escape(label, _SVG_TEXT_ENTITIES)}</text>'
            )

        return "".join(elements)

    def _create_tile_polygon(
        self,
        vertices,
        fill: str,
        is_notched: bool,
        is_sliver: bool,
        is_full: bool,
        nominal_width: float,
        nominal_height: float,
        scale: float,
        x_off: float,
        y_off: float,
        label: str | None = None,
        excluded_rects=(),
    ) -> str:
        """Diagonal counterpart to _create_tile_rect: the piece is an
        arbitrary convex polygon (see geometry.place_and_clip_diagonal).
        A cut letter is shown only if its whole text box fits inside the
        polygon. Dimensions belong in the cut list, not on the drawing."""
        points = " ".join(
            f"{x_off + vx * scale:.1f},{y_off + vy * scale:.1f}" for vx, vy in vertices
        )
        stroke = _SLIVER_STROKE if is_sliver else _INK
        stroke_width = 2 if is_sliver else 1

        elements = [
            f'<polygon points="{points}" fill="{fill}" stroke="{stroke}" stroke-width="{stroke_width}"/>'
        ]
        if is_notched:
            elements.append(
                f'<polygon points="{points}" fill="url(#notch-overlay)" pointer-events="none"/>'
            )

        if label and not is_full:
            points_px = [(x_off + x * scale, y_off + y * scale) for x, y in vertices]
            position = _cut_label_position(points_px, excluded_rects, label)
            if position:
                cx, cy = position
                elements.append(
                    f'<text x="{cx:.1f}" y="{cy:.1f}" class="tile-label" '
                    f'font-weight="bold" text-anchor="middle" dominant-baseline="middle">'
                    f"{escape(label, _SVG_TEXT_ENTITIES)}</text>"
                )

        return "".join(elements)

    def _create_cutout_rect(
        self, cutout, scale: float, x_off: float, y_off: float
    ) -> str:
        px, py = x_off + cutout.x * scale, y_off + cutout.y * scale
        pw, ph = cutout.width * scale, cutout.height * scale
        elements = [
            (
                f'<rect x="{px:.1f}" y="{py:.1f}" width="{pw:.1f}" height="{ph:.1f}" '
                f'fill="url(#notch-hatch)" stroke="{_INK}" stroke-width="1"/>'
            )
        ]
        if cutout.label and pw > 30 and ph > 16:
            elements.append(
                f'<text x="{px + pw / 2:.1f}" y="{py + ph / 2:.1f}" class="tile-label" '
                f'text-anchor="middle" dominant-baseline="middle">{escape(cutout.label, _SVG_TEXT_ENTITIES)}</text>'
            )
        return "".join(elements)

    def _create_perimeter_band(
        self,
        gaps: tuple[float, float, float, float],
        surface,
        scale: float,
        x_off: float,
        y_off: float,
    ) -> str:
        """The perimeter gap is uncovered surface, like an opening, so it is
        hatched rather than left as plain background that reads as margin.
        Only sides with a gap are hatched and edged; each is labelled with
        its width, or once on top when all four are equal."""
        top, right, bottom, left = (g * scale for g in gaps)
        surface_w, surface_h = surface.width * scale, surface.height * scale
        inner_x, inner_y = x_off + left, y_off + top
        inner_w = max(surface_w - left - right, 0)
        inner_h = max(surface_h - top - bottom, 0)
        band = (
            f'<rect data-perimeter-gap="true" x="{x_off}" y="{y_off}" '
            f'width="{surface_w:.1f}" height="{surface_h:.1f}" fill="url(#perimeter-hatch)"/>'
        )
        inner = (
            f'<rect data-perimeter-inner="true" x="{inner_x:.1f}" y="{inner_y:.1f}" '
            f'width="{inner_w:.1f}" height="{inner_h:.1f}" fill="{_BACKGROUND}"/>'
        )
        parts = [band, inner]
        edges = {
            "top": (inner_x, inner_y, inner_x + inner_w, inner_y),
            "right": (inner_x + inner_w, inner_y, inner_x + inner_w, inner_y + inner_h),
            "bottom": (
                inner_x,
                inner_y + inner_h,
                inner_x + inner_w,
                inner_y + inner_h,
            ),
            "left": (inner_x, inner_y, inner_x, inner_y + inner_h),
        }
        for side, gap in zip(PERIMETER_SIDES, gaps, strict=True):
            if gap > 0:
                x1, y1, x2, y2 = edges[side]
                parts.append(
                    f'<line data-perimeter-edge="{side}" x1="{x1:.1f}" y1="{y1:.1f}" '
                    f'x2="{x2:.1f}" y2="{y2:.1f}" stroke="{_INK}" stroke-width="1" '
                    f'stroke-dasharray="4 3"/>'
                )

        label = self.labels.get("perimeter", "Perimeter gap")
        centre_x, centre_y = x_off + surface_w / 2, y_off + surface_h / 2
        anchors = {
            "top": (centre_x, y_off + top / 2, top, 0),
            "bottom": (centre_x, y_off + surface_h - bottom / 2, bottom, 0),
            "left": (x_off + left / 2, centre_y, left, -90),
            "right": (x_off + surface_w - right / 2, centre_y, right, 90),
        }
        uniform = len(set(gaps)) == 1
        for side, gap in zip(PERIMETER_SIDES, gaps, strict=True):
            x, y, band_px, angle = anchors[side]
            if gap <= 0 or band_px < 12:
                continue
            rotate = f' transform="rotate({angle} {x:.1f} {y:.1f})"' if angle else ""
            parts.append(
                f'<text data-perimeter-label="{side}" x="{x:.1f}" y="{y:.1f}"{rotate} '
                f'class="perimeter-label legend-text" text-anchor="middle" dominant-baseline="middle" '
                f'stroke="{_BACKGROUND}" stroke-width="3" paint-order="stroke">'
                f"{escape(f'{label} {gap:g} mm', _SVG_TEXT_ENTITIES)}</text>"
            )
            if uniform:
                break
        return "".join(parts)

    def _create_legend(
        self, x: int, y: int, distinct_cut_sizes: int, perimeter_gap: float = 0
    ) -> str:
        parts = []
        cx = x
        parts.append(
            f'<rect x="{cx}" y="{y - 8}" width="10" height="10" fill="{FULL_TILE_FILL}" stroke="{_INK}"/>'
        )
        parts.append(
            f'<text x="{cx + 14}" y="{y}" class="legend-text">{escape(self.labels.get("full", "Full tile"), _SVG_TEXT_ENTITIES)}</text>'
        )
        cx += 110

        # A hatch sample over a neutral chip, since "notched" is the overlay
        # pattern now, not a fixed fill color — its own size still gets a
        # color from the palette on the tiles themselves.
        parts.append(
            f'<rect x="{cx}" y="{y - 8}" width="10" height="10" fill="{_BACKGROUND}" stroke="{_INK}"/>'
        )
        parts.append(
            f'<rect x="{cx}" y="{y - 8}" width="10" height="10" fill="url(#notch-overlay)"/>'
        )
        parts.append(
            f'<text x="{cx + 14}" y="{y}" class="legend-text">{escape(self.labels.get("notched", "Notched"), _SVG_TEXT_ENTITIES)}</text>'
        )
        cx += 110

        parts.append(
            f'<rect x="{cx}" y="{y - 8}" width="10" height="10" fill="none" stroke="{_SLIVER_STROKE}" stroke-width="2"/>'
        )
        parts.append(
            f'<text x="{cx + 14}" y="{y}" class="legend-text">{escape(self.labels.get("sliver", "Sliver"), _SVG_TEXT_ENTITIES)}</text>'
        )
        cx += 80

        if perimeter_gap > 0:
            perimeter = self.labels.get("perimeter", "Perimeter gap")
            parts.append(
                f'<rect x="{cx}" y="{y - 8}" width="10" height="10" fill="url(#perimeter-hatch)" stroke="{_INK}"/>'
            )
            parts.append(
                f'<text x="{cx + 14}" y="{y}" class="legend-text">{escape(perimeter, _SVG_TEXT_ENTITIES)}</text>'
            )
            cx += 24 + int(len(perimeter) * 6.5)

        if distinct_cut_sizes > 0:
            note = (
                self.labels.get("cuts")
                or f"{distinct_cut_sizes} cut size{'s' if distinct_cut_sizes != 1 else ''} \u2014 see cut list"
            )
            parts.append(
                f'<text x="{cx}" y="{y}" class="legend-text">{escape(note, _SVG_TEXT_ENTITIES)}</text>'
            )

        return "".join(parts)

    def generate_layout_visualization(
        self,
        candidate,
        surface,
        project_name: str | None = None,
        perimeter_gap=0,
    ) -> str:
        """`candidate` is a solver.LayoutCandidate; `surface` is a
        geometry.Surface (needed for cutouts and true dimensions)."""
        if candidate is None or not candidate.tiles:
            return self._create_empty_svg()

        margin = 40
        legend_height = 30
        target_width = 900

        scale = min(target_width / surface.width, 700 / surface.height, 1.0)
        surface_w = surface.width * scale
        surface_h = surface.height * scale

        total_width = max(surface_w + margin * 2, 640)
        title_lines = textwrap.wrap(
            project_name or self.labels.get("title", "Tile layout"),
            width=max(1, int((total_width - 80) / 11)),
        ) or [self.labels.get("title", "Tile layout")]
        header_height = 28 + len(title_lines) * 22 + 20
        total_height = header_height + surface_h + legend_height + margin

        x_off, y_off = margin, header_height
        excluded_rects = tuple(
            (
                x_off + opening.x * scale,
                y_off + opening.y * scale,
                opening.width * scale,
                opening.height * scale,
            )
            for opening in surface.cutouts
        )

        label = f"{self.labels.get('surface', 'Surface')}: {surface.width:g} \u00d7 {surface.height:g} mm"

        size_colors = assign_size_colors(candidate.tiles)
        size_labels = assign_size_labels(candidate.tiles)

        svg_parts = [self._create_svg_header(int(total_width), int(total_height))]
        svg_parts.append(self._create_header_section(title_lines, label))
        svg_parts.append(
            f'<rect data-tile-surface="true" x="{x_off}" y="{y_off}" width="{surface_w:.1f}" height="{surface_h:.1f}" '
            f'fill="{_BACKGROUND}" stroke="{_INK}" stroke-width="2"/>'
        )
        gaps = perimeter_gaps(perimeter_gap)
        if any(gaps):
            svg_parts.append(
                self._create_perimeter_band(gaps, surface, scale, x_off, y_off)
            )

        for tile in candidate.tiles:
            label_tag = None
            if tile.kind == TileKind.FULL:
                fill = FULL_TILE_FILL
            else:
                fill = size_colors[tile_size_key(tile)]
                label_tag = size_labels[tile_size_key(tile)]
            if tile.vertices is not None:
                svg_parts.append(
                    self._create_tile_polygon(
                        tile.vertices,
                        fill,
                        tile.kind == TileKind.NOTCHED,
                        tile.is_sliver,
                        tile.kind == TileKind.FULL,
                        tile.nominal_width,
                        tile.nominal_height,
                        scale,
                        x_off,
                        y_off,
                        label_tag,
                        excluded_rects,
                    )
                )
            else:
                svg_parts.append(
                    self._create_tile_rect(
                        tile.x,
                        tile.y,
                        tile.width,
                        tile.height,
                        fill,
                        tile.kind == TileKind.NOTCHED,
                        tile.is_sliver,
                        scale,
                        x_off,
                        y_off,
                        label_tag,
                        excluded_rects,
                    )
                )

        for cutout in surface.cutouts:
            svg_parts.append(self._create_cutout_rect(cutout, scale, x_off, y_off))

        svg_parts.append(
            self._create_legend(
                x_off, int(y_off + surface_h + 24), len(size_colors), max(gaps)
            )
        )
        svg_parts.append("</svg>")
        return "".join(svg_parts)

    def _create_empty_svg(self) -> str:
        return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg width="400" height="200" viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="{_BACKGROUND}"/>
  <text x="200" y="100" text-anchor="middle" font-family="Arial, sans-serif"
        font-size="16" fill="#666">No tile layout available</text>
        </svg>'''


def generate_piece_diagram(tile, fill: str) -> str:
    """Render a cut tile with its kept area and the material to remove."""
    if tile.vertices is None:
        return generate_rectangular_piece_diagram(tile, fill)
    return generate_diagonal_piece_diagram(tile, fill)


_SAW_COLOR = "#d94801"
_GUIDE = "#827e70"
_TEMPLATE_PAPER = "#ffffff"
_WASTE_PATTERN = (
    '<defs><pattern id="waste" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    '<rect width="7" height="7" fill="#f2f1ed"/>'
    '<path d="M3.5 0v7" stroke="#969386" stroke-width="1"/>'
    "</pattern></defs>"
)
_LABEL_CHAR_WIDTH = 7.2  # px per character at the 12px bold label size
_LABEL_ROW_HEIGHT = 18
_MIN_PAD = 44
_END = -1  # label placement: beyond the end of its chain


def _measurement(label):
    # Keep the cut type in the accessible name, outside the printed dimensions.
    return label.removeprefix("NOTCH ").removeprefix("CUT ")


def _label_width(label):
    return len(_measurement(label)) * _LABEL_CHAR_WIDTH


def _dimension_text(x, y, label, anchor="middle", rotate=""):
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}"{rotate} '
        f'font-family="Arial,sans-serif" font-size="12" font-weight="600" '
        f'fill="{_INK}" stroke="{_TEMPLATE_PAPER}" stroke-width="4" '
        f'stroke-linejoin="round" paint-order="stroke" aria-label="{label}">'
        f"{_measurement(label)}</text>"
    )


def _label_rows(
    lengths_px: list[float], labels: list[str], allow_end: bool = True
) -> list[int]:
    """Placement for each dimension label: 0 when it fits on its own segment,
    END when it is the chain's last segment and too short (it then sits just
    beyond the chain's end), else its own raised row reached by a leader line,
    so labels never collide."""
    rows, next_row = [], 1
    for index, (length, label) in enumerate(zip(lengths_px, labels)):
        if length >= _label_width(label) + 8:
            rows.append(0)
        elif allow_end and index == len(labels) - 1:
            rows.append(_END)
        else:
            rows.append(next_row)
            next_row += 1
    return rows


def _lane_gap(rows: list[int]) -> float:
    return 32 + _LABEL_ROW_HEIGHT * max(max(rows, default=0), 0)


def _end_overflow(rows: list[int], labels: list[str]) -> float:
    """How far a label placed beyond the chain's end reaches past the tile."""
    return max(
        (_label_width(label) + 24 for row, label in zip(rows, labels) if row == _END),
        default=0,
    )


def _dimension_chain(
    elements, side, positions, labels, ext_px, lane_px, offset, rows
) -> None:
    """Draw ticks and a baseline just outside the previous lane, with labels
    on the far side. `positions` are screen coordinates along the chain."""
    horizontal = side in ("top", "bottom")
    sign = -1 if side in ("top", "left") else 1
    base = lane_px + sign * (offset + 13)

    def at(along, across):
        return (along, across) if horizontal else (across, along)

    def line(a, b, width):
        (x1, y1), (x2, y2) = a, b
        elements.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{_GUIDE}" stroke-width="{width}"/>'
        )

    for position in positions:
        line(at(position, ext_px + sign * 3), at(position, base + sign * 3), 0.7)
        line(at(position - 2.5, base + 2.5), at(position + 2.5, base - 2.5), 1.2)
    line(at(positions[0], base), at(positions[-1], base), 0.8)
    for start, end, label, row in zip(positions, positions[1:], labels, rows):
        mid = (start + end) / 2
        along, anchor = mid, "middle"
        if row == _END:
            # Beyond the chain's end, in the direction the chain runs (right
            # for a horizontal chain, down for a vertical one — whose text
            # reads upward, so it starts a label's length past the end).
            length = _label_width(label)
            line(at(mid, base), at(end + 5, base + sign * 10), 0.7)
            along = end + 8 if horizontal else end + 8 + length
            anchor = "start"
            row = 0
        elif row:
            # A raised label stays within the span it measures, so it never
            # runs into another chain's labels past the tile's edge.
            half = _label_width(label) / 2
            low, high = min(positions) + half, max(positions) - half
            along = min(max(mid, low), high) if low <= high else low
        text_across = base + sign * (12 + _LABEL_ROW_HEIGHT * row) + 4
        if row:
            reach = 4 + _LABEL_ROW_HEIGHT * row
            line(at(mid, base), at(mid, base + sign * reach), 0.7)
        x, y = at(along, text_across)
        rotate = "" if horizontal else f' transform="rotate(-90 {x:.1f} {y:.1f})"'
        elements.append(_dimension_text(x, y, label, anchor, rotate))


def _chain_spans(total: int, notch: tuple[int, int]):
    """(start, end, label) segments covering 0..total, split at the notch
    span. Lengths are differences of whole-mm boundaries, so they always add
    up to `total`."""
    start, end = notch
    bounds = sorted({0, start, end, total})
    return [
        (a, b, f"NOTCH {b - a} mm" if (a, b) == (start, end) else f"{b - a} mm")
        for a, b in itertools.pairwise(bounds)
    ]


def generate_rectangular_piece_diagram(tile, fill: str) -> str:
    """Render the template for an axis-aligned cut tile.

    Drawn the way the layout is: y runs downward, so the whole tile is waste
    with the piece to keep anchored at its top-left corner, an orange saw line
    for each trimmed side, and each opening cut into the piece drawn as waste
    too. A notch therefore sits where it does in the layout, measured from the
    piece's own top-left corner.
    """
    nominal_w, nominal_h = round(tile.nominal_width), round(tile.nominal_height)
    kept_w = min(round(tile.width), nominal_w)
    kept_h = min(round(tile.height), nominal_h)
    notches = []
    for nx, ny, nw, nh in tile.notches:
        left, right = round(nx), min(round(nx + nw), kept_w)
        top, bottom = round(ny), min(round(ny + nh), kept_h)
        if right > left and bottom > top:
            notches.append((left, right, top, bottom))

    scale = min(360 / nominal_w, 280 / nominal_h)
    tile_w, tile_h = nominal_w * scale, nominal_h * scale

    def chain_specs(spans):
        return (
            [span[2] for span in spans],
            [(span[1] - span[0]) * scale for span in spans],
        )

    top_spans = [(0, kept_w, f"{kept_w} mm")]
    left_spans = [(0, kept_h, f"{kept_h} mm")]
    if kept_w < nominal_w:
        top_spans.append((kept_w, nominal_w, f"CUT {nominal_w - kept_w} mm"))
    if kept_h < nominal_h:
        left_spans.append((kept_h, nominal_h, f"CUT {nominal_h - kept_h} mm"))

    top_labels, top_lengths = chain_specs(top_spans)
    left_labels, left_lengths = chain_specs(left_spans)
    top_rows = _label_rows(top_lengths, top_labels)
    left_rows = _label_rows(left_lengths, left_labels)
    top_gap, left_gap = _lane_gap(top_rows), _lane_gap(left_rows)

    # Each opening is measured by its own chains below and to the right.
    notch_lanes = []
    bottom_offset = right_offset = 0.0
    overflow_right = _end_overflow(top_rows, top_labels)
    overflow_bottom = _end_overflow(left_rows, left_labels)
    for left, right, top, bottom in notches:
        h_spans = _chain_spans(kept_w, (left, right))
        v_spans = _chain_spans(kept_h, (top, bottom))
        h_labels, h_lengths = chain_specs(h_spans)
        v_labels, v_lengths = chain_specs(v_spans)
        h_rows = _label_rows(h_lengths, h_labels)
        v_rows = _label_rows(v_lengths, v_labels, allow_end=False)
        overflow_right = max(overflow_right, _end_overflow(h_rows, h_labels))
        notch_lanes.append(
            (
                h_spans,
                h_labels,
                h_rows,
                bottom_offset,
                v_spans,
                v_labels,
                v_rows,
                right_offset,
            )
        )
        bottom_offset += _lane_gap(h_rows)
        right_offset += _lane_gap(v_rows)

    pad_top = max(top_gap + 12, _MIN_PAD)
    pad_left = max(left_gap + 12, _MIN_PAD)
    pad_bottom = max(bottom_offset + 12, _MIN_PAD, overflow_bottom)
    pad_right = max(right_offset + 12, _MIN_PAD, overflow_right)
    svg_width = pad_left + tile_w + pad_right
    svg_height = pad_top + tile_h + pad_bottom
    x0, y0 = pad_left, pad_top

    def sx(x):
        return x0 + x * scale

    def sy(y):
        return y0 + y * scale

    elements = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{svg_width:.0f}" height="{svg_height:.0f}" viewBox="0 0 {svg_width:.0f} {svg_height:.0f}">',
        _WASTE_PATTERN,
        f'<rect width="100%" height="100%" fill="{_TEMPLATE_PAPER}"/>',
        f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{tile_w:.1f}" height="{tile_h:.1f}" fill="url(#waste)"/>',
        f'<rect x="{sx(0):.1f}" y="{sy(0):.1f}" width="{kept_w * scale:.1f}" height="{kept_h * scale:.1f}" fill="{fill}"/>',
    ]
    saw = []
    for left, right, top, bottom in notches:
        elements.append(
            f'<rect x="{sx(left):.1f}" y="{sy(top):.1f}" width="{(right - left) * scale:.1f}" height="{(bottom - top) * scale:.1f}" fill="url(#waste)"/>'
        )
        # An opening against an existing tile edge needs no cut along that edge.
        for x in (left, right):
            if 0 < x < kept_w:
                saw.append((sx(x), sy(top), sx(x), sy(bottom)))
        for y in (top, bottom):
            if 0 < y < kept_h:
                saw.append((sx(left), sy(y), sx(right), sy(y)))

    elements.append(
        f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{tile_w:.1f}" height="{tile_h:.1f}" fill="none" stroke="{_INK}" stroke-width="1.2"/>'
    )
    if kept_w < nominal_w:
        saw.append((sx(kept_w), sy(0), sx(kept_w), sy(nominal_h)))
    if kept_h < nominal_h:
        saw.append((sx(0), sy(kept_h), sx(nominal_w), sy(kept_h)))
    for x1, y1, x2, y2 in saw:
        elements.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{_SAW_COLOR}" stroke-width="3" stroke-linecap="square"/>'
        )

    _dimension_chain(
        elements,
        "top",
        [sx(top_spans[0][0])] + [sx(span[1]) for span in top_spans],
        top_labels,
        y0,
        y0,
        0,
        top_rows,
    )
    _dimension_chain(
        elements,
        "left",
        [sy(left_spans[0][0])] + [sy(span[1]) for span in left_spans],
        left_labels,
        x0,
        x0,
        0,
        left_rows,
    )
    for (
        h_spans,
        h_labels,
        h_rows,
        h_offset,
        v_spans,
        v_labels,
        v_rows,
        v_offset,
    ) in notch_lanes:
        _dimension_chain(
            elements,
            "bottom",
            [sx(h_spans[0][0])] + [sx(span[1]) for span in h_spans],
            h_labels,
            sy(kept_h),
            y0 + tile_h,
            h_offset,
            h_rows,
        )
        _dimension_chain(
            elements,
            "right",
            [sy(v_spans[0][0])] + [sy(span[1]) for span in v_spans],
            v_labels,
            sx(kept_w),
            x0 + tile_w,
            v_offset,
            v_rows,
        )

    elements.append("</svg>")
    return TileSVGVisualizer().svg_to_base64("".join(elements))


def generate_diagonal_piece_diagram(tile, fill: str) -> str:
    """Render a full tile with its kept polygon and marked cut edges.

    Text describing the piece belongs outside this SVG. Keeping the diagram
    image-only prevents long labels from being clipped when the image is
    displayed at a different size and keeps that information selectable.

    Args:
        tile: PlacedTile object with nominal dimensions and vertices
        fill: Fill color for the kept area
    """
    outline = tile.local_outline
    if outline:
        # A tile that is not a rectangle (chevron's mitred parallelogram) is
        # drawn as itself, sized by the outline's own extent.
        xs, ys = [v[0] for v in outline], [v[1] for v in outline]
        width, height = max(xs) - min(xs), max(ys) - min(ys)
    else:
        width, height = tile.nominal_width, tile.nominal_height
    padding = 120
    scale = min(360 / width, 280 / height, 1.0)

    local = tile.local_vertices or ()
    svg_width = width * scale + padding * 2
    svg_height = height * scale + padding * 2
    ox, oy = padding, padding

    def point(vertex):
        return ox + (vertex[0] + width / 2) * scale, oy + (
            height / 2 - vertex[1]
        ) * scale

    polygon = " ".join(f"{x:.1f},{y:.1f}" for x, y in (point(v) for v in local))
    if outline:
        full_points = " ".join(
            f"{x:.1f},{y:.1f}" for x, y in (point(v) for v in outline)
        )
    else:
        full_points = (
            f"{ox:.1f},{oy + height * scale:.1f} "
            f"{ox + width * scale:.1f},{oy + height * scale:.1f} "
            f"{ox + width * scale:.1f},{oy:.1f} {ox:.1f},{oy:.1f}"
        )

    elements = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{svg_width:.0f}" height="{svg_height:.0f}" viewBox="0 0 {svg_width:.0f} {svg_height:.0f}">',
        _WASTE_PATTERN,
        f'<rect width="100%" height="100%" fill="{_TEMPLATE_PAPER}"/>',
    ]

    elements.extend(
        [
            f'<polygon points="{full_points}" fill="url(#waste)" stroke="{_INK}" stroke-width="1.2"/>',
            f'<polygon points="{polygon}" fill="{fill}" stroke="{_INK}" stroke-width="1.2"/>',
        ]
    )

    signed_area = (
        sum(
            start[0] * end[1] - end[0] * start[1]
            for start, end in zip(local, local[1:] + local[:1])
        )
        / 2
    )
    centroid = (
        sum(vertex[0] for vertex in local) / len(local),
        sum(vertex[1] for vertex in local) / len(local),
    )

    def outward_normal(start, end, reference):
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy)
        if not length:
            return 0, 0
        if signed_area > 0:
            candidate = (dy / length, -dx / length)
        else:
            candidate = (-dy / length, dx / length)
        midpoint = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2)
        if (
            candidate[0] * (midpoint[0] - reference[0])
            + candidate[1] * (midpoint[1] - reference[1])
        ) < 0:
            return -candidate[0], -candidate[1]
        return candidate

    label_boxes = []
    dimension_labels = []

    def add_dimension(start, end, normal, label):
        sx, sy = point(start)
        ex, ey = point(end)
        screen_normal = (normal[0], -normal[1])
        text_width = _label_width(label)
        text_height = 14
        _midpoint_x, _midpoint_y = (sx + ex) / 2, (sy + ey) / 2

        def overlaps(box):
            return any(
                box[0] < other[2] + 4
                and box[2] + 4 > other[0]
                and box[1] < other[3] + 4
                and box[3] + 4 > other[1]
                for other in label_boxes
            )

        # A horizontal label on a sloped or vertical edge must clear the cut
        # with its nearest corner, not just its centre.
        nx, ny = screen_normal
        offset = max(22, abs(nx) * text_width / 2 + abs(ny) * 9 + 10 * ny + 5)
        max_attempts = max(1, int(max(svg_width, svg_height) / 22) + 1)
        for _ in range(max_attempts):
            ox1, oy1 = sx + screen_normal[0] * offset, sy + screen_normal[1] * offset
            ox2, oy2 = ex + screen_normal[0] * offset, ey + screen_normal[1] * offset
            text_x, text_y = (ox1 + ox2) / 2, (oy1 + oy2) / 2 - 5
            box = (
                text_x - text_width / 2,
                text_y - text_height,
                text_x + text_width / 2,
                text_y + 3,
            )
            if (
                not overlaps(box)
                and min(box) >= 4
                and box[2] <= svg_width - 4
                and box[3] <= svg_height - 4
            ):
                label_boxes.append(box)
                break
            offset += 22
        else:
            # Keep the dimension visible when no collision-free position fits.
            ox1, oy1 = sx + screen_normal[0] * offset, sy + screen_normal[1] * offset
            ox2, oy2 = ex + screen_normal[0] * offset, ey + screen_normal[1] * offset
            text_x, text_y = (ox1 + ox2) / 2, (oy1 + oy2) / 2 - 5

        elements.append(
            f'<line x1="{ox1:.1f}" y1="{oy1:.1f}" x2="{ox2:.1f}" y2="{oy2:.1f}" stroke="{_GUIDE}" stroke-width="0.8"/>'
        )
        elements.append(
            f'<line x1="{sx:.1f}" y1="{sy:.1f}" x2="{ox1:.1f}" y2="{oy1:.1f}" stroke="{_GUIDE}" stroke-width="0.7"/>'
        )
        elements.append(
            f'<line x1="{ex:.1f}" y1="{ey:.1f}" x2="{ox2:.1f}" y2="{oy2:.1f}" stroke="{_GUIDE}" stroke-width="0.7"/>'
        )
        dimension_labels.append(_dimension_text(text_x, text_y, label))

    def is_on_side(vertex, side):
        half_width, half_height = width / 2, height / 2
        x, y = vertex
        if side == "left":
            return abs(x + half_width) < 1e-3
        if side == "right":
            return abs(x - half_width) < 1e-3
        if side == "bottom":
            return abs(y + half_height) < 1e-3
        return abs(y - half_height) < 1e-3

    side_corners = {
        "left": ((-width / 2, -height / 2), (-width / 2, height / 2)),
        "right": ((width / 2, -height / 2), (width / 2, height / 2)),
        "bottom": ((-width / 2, -height / 2), (width / 2, -height / 2)),
        "top": ((-width / 2, height / 2), (width / 2, height / 2)),
    }

    # Measure the parts of the original tile boundary that are not polygon
    # edges. These locate each cut intersection from a tile corner.
    for side, corners in side_corners.items():
        boundary_vertices = [vertex for vertex in local if is_on_side(vertex, side)]
        boundary_points = list(corners) + boundary_vertices
        if side in ("left", "right"):
            boundary_points.sort(key=lambda vertex: vertex[1])
        else:
            boundary_points.sort(key=lambda vertex: vertex[0])
        for start, end in itertools.pairwise(boundary_points):
            segment_length = math.hypot(end[0] - start[0], end[1] - start[1])
            if segment_length < 1e-3:
                continue
            is_polygon_edge = any(
                (start == edge_start and end == edge_end)
                or (start == edge_end and end == edge_start)
                for edge_start, edge_end in zip(local, local[1:] + local[:1])
            )
            has_cut_intersection = (
                start in boundary_vertices or end in boundary_vertices
            )
            if has_cut_intersection and not is_polygon_edge:
                add_dimension(
                    start,
                    end,
                    outward_normal(start, end, centroid),
                    f"{segment_length:.0f} mm",
                )

    # Add dimension lines for each edge of the piece polygon. The labels are
    # deliberately offset away from the kept polygon, including cut edges.
    for i, start in enumerate(local):
        end = local[(i + 1) % len(local)]

        # Convert to screen coordinates
        sx, sy = point(start)
        ex, ey = point(end)
        length = math.hypot(end[0] - start[0], end[1] - start[1])

        # Check if this is a cut edge (not on boundary)
        on_boundary = (
            abs(start[0] - end[0]) < 1e-6
            and abs(abs(start[0]) - width / 2) < 1e-3
            or abs(start[1] - end[1]) < 1e-6
            and abs(abs(start[1]) - height / 2) < 1e-3
        )

        normal = outward_normal(start, end, centroid)
        if on_boundary:
            add_dimension(start, end, normal, f"{length:.0f} mm")
        else:
            # This is a cut edge - draw the actual saw line, then annotate it
            # with a second dimension line outside the kept polygon.
            elements.append(
                f'<line x1="{sx:.1f}" y1="{sy:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{_SAW_COLOR}" stroke-width="3"/>'
            )
            add_dimension(start, end, normal, f"CUT {length:.0f} mm")

    # Later extension lines can cross earlier dimensions on a diagonal piece.
    elements.extend(dimension_labels)
    elements.append("</svg>")
    visualizer = TileSVGVisualizer()
    return visualizer.svg_to_base64("".join(elements))


def generate_tile_layout_visualization(
    candidate, surface, project_name: str | None = None, perimeter_gap=0
) -> str:
    """Generate a tile layout visualization. Compatible with the API response format."""
    visualizer = TileSVGVisualizer()
    svg_content = visualizer.generate_layout_visualization(
        candidate, surface, project_name, perimeter_gap
    )
    return visualizer.svg_to_base64(svg_content)


def generate_saved_tile_diagram(
    candidate,
    surface,
    project_name: str | None = None,
    labels: dict[str, str] | None = None,
    perimeter_gap=0,
) -> str:
    """Generate the SVG data URL stored with a saved tile project. See
    svg_visualization.generate_saved_diagram for why there is no PNG here."""
    visualizer = TileSVGVisualizer(labels)
    svg_content = visualizer.generate_layout_visualization(
        candidate, surface, project_name, perimeter_gap
    )
    return visualizer.svg_to_base64(svg_content)
