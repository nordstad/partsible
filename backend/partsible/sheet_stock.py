"""Bounded mixed-format purchasing, using the existing sheet placement rules.

Uniform runs remain candidates, not the only candidates. Mixed runs fill a
prospective sheet of each offered format and compare material/cost per placed
area; several part orders reduce that greedy choice's sensitivity. Genetic mode
evolves those orders. Every published result is complete and physically checked.
"""

import random
import time
from decimal import Decimal

from partsible.sheet_optimization import (
    SheetLayout,
    SheetOptimizationAlgorithm,
    SheetOptimizationResult,
    _place_with_guillotine,
    _placement_score,
    _validate_sheet_result,
    expand_sheet_parts,
    find_best_fit_position,
    find_bottom_left_position,
)


def _result(sheets, algorithm):
    area = sum(s.total_area for s in sheets)
    used = sum(s.used_area for s in sheets)
    return SheetOptimizationResult(
        sheets, algorithm, len(sheets), area - used, 100 * used / area
    )


def _fits(rectangle, stock, rotation):
    return (
        rectangle.width <= stock["width"] and rectangle.height <= stock["height"]
    ) or (
        rotation
        and rectangle.height <= stock["width"]
        and rectangle.width <= stock["height"]
    )


def _fill(order, stock, kerf, rotation, algorithm, deadline):
    sheet = SheetLayout(stock["width"], stock["height"], [], kerf_width=kerf)
    for rectangle in order:
        if time.monotonic() > deadline:
            raise TimeoutError("Sheet search budget exhausted")
        orientations = [rectangle]
        if rotation and rectangle.width != rectangle.height:
            orientations.append(rectangle.rotate())
        placements = []
        for part in orientations:
            if algorithm == SheetOptimizationAlgorithm.GUILLOTINE_CUT:
                if _place_with_guillotine(sheet, part):
                    break
            else:
                finder = (
                    find_best_fit_position
                    if algorithm == SheetOptimizationAlgorithm.BEST_FIT_2D
                    else find_bottom_left_position
                )
                position = finder(sheet, part)
                if position is not None:
                    placements.append(
                        (_placement_score(sheet, part, position), part, position)
                    )
        if placements:
            _, part, (x, y) = min(placements, key=lambda placement: placement[0])
            sheet.place_part(part, x, y)
    return sheet


def optimize_sheet_stock(parts, formats, kerf, rotation, algorithm, goal):
    rectangles = expand_sheet_parts(parts)
    formats = sorted(formats, key=lambda stock: stock["id"])
    for rectangle in rectangles:
        if not any(_fits(rectangle, stock, rotation) for stock in formats):
            raise ValueError(
                f"Part {rectangle.part_id} does not fit any available sheet size"
            )
    prices = {
        (stock["width"], stock["height"]): Decimal(
            str(stock.get("price_per_sheet") or 0)
        )
        for stock in formats
    }

    def score(result):
        signature = tuple(
            (
                s.sheet_width,
                s.sheet_height,
                tuple((p.part_id, p.x, p.y, p.rotated) for p in s.parts),
            )
            for s in result.sheets
        )
        waste = result.total_waste_area
        if goal == "cost":
            cost = sum(prices[(s.sheet_width, s.sheet_height)] for s in result.sheets)
            return cost, waste, result.total_sheets, signature
        return waste, result.total_sheets, signature

    deadline = time.monotonic() + 24

    def mixed(order, offers=formats):
        remaining = list(order)
        sheets = []
        while remaining:
            candidates = []
            for stock in offers:
                sheet = _fill(remaining, stock, kerf, rotation, algorithm, deadline)
                if not sheet.parts:
                    continue
                expense = (
                    float(prices[(stock["width"], stock["height"])])
                    if goal == "cost"
                    else sheet.total_area
                )
                candidates.append(
                    ((expense / sheet.used_area, sheet.waste_area, stock["id"]), sheet)
                )
            if not candidates:
                raise ValueError("No complete mixed sheet layout could be produced")
            sheet = min(candidates, key=lambda candidate: candidate[0])[1]
            sheets.append(sheet)
            placed = {part.part_id for part in sheet.parts}
            remaining = [part for part in remaining if part.part_id not in placed]
        return _result(sheets, algorithm)

    # A cheap, complete incumbent survives an exhausted search budget. It uses
    # the same placement rules and never publishes a partially packed plan.
    seed = []
    for rectangle in rectangles:
        choices = []
        for stock in formats:
            if _fits(rectangle, stock, rotation):
                sheet = _fill(
                    [rectangle], stock, kerf, rotation, algorithm, float("inf")
                )
                choices.append(_result([sheet], algorithm))
        seed.extend(min(choices, key=score).sheets)
    best = _result(seed, algorithm)
    try:
        candidate = mixed(rectangles)
        if score(candidate) < score(best):
            best = candidate
    except TimeoutError:
        pass
    # Uniform candidates share the deadline and deterministic placement helpers;
    # no unbounded or process-global-random legacy genetic run is nested here.
    for stock in formats:
        if time.monotonic() > deadline:
            break
        if not all(_fits(rectangle, stock, rotation) for rectangle in rectangles):
            continue
        try:
            uniform = mixed(rectangles, [stock])
        except TimeoutError:
            break
        if score(uniform) < score(best):
            best = uniform

    orders = [
        sorted(rectangles, key=lambda p: (-max(p.width, p.height), -p.area, p.part_id)),
        sorted(rectangles, key=lambda p: (-p.width, -p.height, p.part_id)),
        sorted(rectangles, key=lambda p: (-p.height, -p.width, p.part_id)),
    ]
    if algorithm == SheetOptimizationAlgorithm.GENETIC_2D:
        rng = random.Random(0)
        population = [rectangles, *orders]
        try:
            for _ in range(8):
                ranked = sorted(
                    [
                        (score(result := mixed(order)), order, result)
                        for order in population
                    ],
                    key=lambda item: item[0],
                )
                if ranked[0][0] < score(best):
                    best = ranked[0][2]
                elite = [entry[1] for entry in ranked[:2]]
                population = elite.copy()
                while len(population) < 6:
                    left, right = rng.sample(elite, 2)
                    cut = rng.randrange(len(left) + 1)
                    child = left[:cut]
                    ids = {part.part_id for part in child}
                    child = child + [part for part in right if part.part_id not in ids]
                    if len(child) > 1:
                        a, b = rng.sample(range(len(child)), 2)
                        child[a], child[b] = child[b], child[a]
                    population.append(child)
        except TimeoutError:
            pass
    else:
        for order in orders:
            try:
                candidate = mixed(order)
                if score(candidate) < score(best):
                    best = candidate
            except TimeoutError:
                break
    # Check membership as well as bounds: an arbitrary larger sheet is not stock.
    offered = {(stock["width"], stock["height"]) for stock in formats}
    if any((s.sheet_width, s.sheet_height) not in offered for s in best.sheets):
        raise ValueError("Layout uses a sheet size that was not offered")
    _validate_sheet_result(best, parts, 0, 0, kerf, rotation, per_sheet_bounds=True)
    return best
