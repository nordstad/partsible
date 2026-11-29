import pytest
from pydantic import ValidationError

from partsible.schemas.sheet import SheetOptimizationRequest
from partsible.sheet_services import run_sheet_optimization


def request(**changes):
    return SheetOptimizationRequest.model_validate(
        {
            "parts": {"panel": {"width": 900, "height": 1100, "quantity": 3}},
            "available_sheet_formats": [
                {"id": "large", "width": 1200, "height": 2500, "price_per_sheet": 500},
                {"id": "small", "width": 1000, "height": 1200, "price_per_sheet": 350},
            ],
            "pricing": {"currency": "SEK"},
            **changes,
        }
    )


@pytest.mark.parametrize(
    "algorithm", ["bottom_left_fill", "best_fit_2d", "guillotine_cut", "genetic_2d"]
)
def test_mixed_sheet_objectives_choose_real_purchases(algorithm):
    waste = run_sheet_optimization(request(algorithm=algorithm))
    cost = run_sheet_optimization(
        request(algorithm=algorithm, optimization_goal="cost")
    )
    assert waste.total_sheets == 3
    assert waste.total_waste_area == 630000
    assert {s.stock_format_id for s in waste.sheets} == {"small"}
    assert cost.total_sheets == 2
    assert cost.total_cost == 850
    assert cost.total_waste_area == 1230000
    assert {s.stock_format_id for s in cost.sheets} == {"large", "small"}
    assert sum(row.quantity for row in cost.purchase_summary) == cost.total_sheets
    assert sum(s.parts_count for s in cost.sheets) == 3
    assert cost.sheet_visualizations and cost.visualization


def test_mixed_only_feasibility_preserves_every_instance():
    result = run_sheet_optimization(
        request(
            parts={
                "wide": {"width": 2000, "height": 200, "quantity": 1},
                "tall": {"width": 200, "height": 2000, "quantity": 1},
            },
            available_sheet_formats=[
                {"id": "wide", "width": 2100, "height": 300},
                {"id": "tall", "width": 300, "height": 2100},
            ],
            allow_rotation=False,
        )
    )
    assert result.total_sheets == 2
    assert {p["part_id"] for s in result.sheets for p in s.parts} == {
        "wide_1",
        "tall_1",
    }
    assert all(not p["rotated"] for s in result.sheets for p in s.parts)
    assert result.total_cost is None


@pytest.mark.parametrize(
    "changes",
    [
        {"sheet_width": 1200, "sheet_height": 2500},
        {"available_sheet_formats": []},
        {"available_sheet_formats": [{"id": "x", "width": 1200.5, "height": 2500}]},
        {"available_sheet_formats": [{"id": "x", "width": 99, "height": 2500}]},
        {
            "available_sheet_formats": [
                {"id": "x", "width": 1200, "height": 2500},
                {"id": "x", "width": 1000, "height": 1200},
            ]
        },
        {
            "available_sheet_formats": [
                {"id": "x", "width": 1200, "height": 2500},
                {"id": "y", "width": 1200, "height": 2500},
            ]
        },
        {
            "optimization_goal": "cost",
            "available_sheet_formats": [{"id": "x", "width": 1200, "height": 2500}],
        },
        {"optimization_goal": "cost", "pricing": {"currency": "   "}},
        {
            "available_sheet_formats": [
                {"id": "x", "width": 1200, "height": 2500, "price_per_sheet": 0}
            ]
        },
    ],
)
def test_invalid_stock_requests_are_rejected(changes):
    with pytest.raises(ValidationError):
        request(**changes)


def test_legacy_scalar_request_still_works():
    result = run_sheet_optimization(
        SheetOptimizationRequest(
            parts={"p": {"width": 800, "height": 400, "quantity": 3}},
            sheet_width=1200,
            sheet_height=2500,
        )
    )
    assert result.total_sheets >= 1
    assert all(s.sheet_width == 1200 and s.sheet_height == 2500 for s in result.sheets)
    assert result.material_type == "plywood"


def test_unnamed_new_stock_is_not_labelled_as_plywood():
    assert run_sheet_optimization(request()).material_type == ""


def test_stock_limit_and_missing_currency():
    with pytest.raises(ValidationError):
        request(
            available_sheet_formats=[
                {"id": str(i), "width": 1000 + i, "height": 1200} for i in range(11)
            ]
        )
    with pytest.raises(ValidationError):
        request(optimization_goal="cost", pricing=None)


def test_no_format_fits_is_an_error_not_a_partial_plan():
    with pytest.raises(ValueError, match="does not fit"):
        run_sheet_optimization(
            request(parts={"too_big": {"width": 3000, "height": 3000, "quantity": 1}})
        )


@pytest.mark.parametrize(
    "algorithm", ["bottom_left_fill", "best_fit_2d", "guillotine_cut", "genetic_2d"]
)
def test_kerf_and_grain_are_preserved(algorithm):
    options = {
        "parts": {"p": {"width": 500, "height": 600, "quantity": 2}},
        "available_sheet_formats": [{"id": "a", "width": 1000, "height": 600}],
        "allow_rotation": False,
        "algorithm": algorithm,
    }
    # Two parts exactly cover the geometric width, but leave no room for kerf.
    result = run_sheet_optimization(request(**options))
    assert result.total_sheets == 2
    assert all(not p["rotated"] for s in result.sheets for p in s.parts)
    with pytest.raises(ValueError, match="does not fit"):
        run_sheet_optimization(
            request(
                **{
                    **options,
                    "parts": {"p": {"width": 600, "height": 900, "quantity": 1}},
                }
            )
        )
    rotated = run_sheet_optimization(
        request(
            **{
                **options,
                "allow_rotation": True,
                "parts": {"p": {"width": 600, "height": 900, "quantity": 1}},
            }
        )
    )
    assert rotated.sheets[0].parts[0]["rotated"]


@pytest.mark.parametrize("goal", ["waste", "cost"])
def test_matches_tiny_exhaustive_purchase_oracle(goal):
    from itertools import product

    # Identical panels make per-format capacity exact and exhaustively enumerable.
    formats = [
        {"id": "large", "width": 1200, "height": 2500, "price_per_sheet": 500},
        {"id": "small", "width": 1000, "height": 1200, "price_per_sheet": 350},
    ]
    for quantity in range(1, 8):
        feasible = [
            (
                large * 500 + small * 350,
                large * 3000000 + small * 1200000 - quantity * 990000,
                large + small,
            )
            for large, small in product(range(quantity + 1), repeat=2)
            if large * 2 + small >= quantity
        ]
        expected = min(feasible, key=lambda row: row if goal == "cost" else row[1:])
        result = run_sheet_optimization(
            request(
                parts={"p": {"width": 900, "height": 1100, "quantity": quantity}},
                available_sheet_formats=formats,
                optimization_goal=goal,
                algorithm="best_fit_2d",
            )
        )
        assert (
            result.total_cost,
            result.total_waste_area,
            result.total_sheets,
        ) == expected


def test_ties_and_genetic_search_are_repeatable():
    outputs = [
        run_sheet_optimization(request(algorithm="genetic_2d")).model_dump(
            exclude={"computation_time"}
        )
        for _ in range(3)
    ]
    assert outputs[0] == outputs[1] == outputs[2]


def test_expired_search_keeps_a_complete_valid_incumbent(monkeypatch):
    from partsible import sheet_stock

    ticks = iter([0])
    monkeypatch.setattr(sheet_stock.time, "monotonic", lambda: next(ticks, 25))
    result = run_sheet_optimization(request())
    assert sum(sheet.parts_count for sheet in result.sheets) == 3
