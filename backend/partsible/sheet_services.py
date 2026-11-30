import time

from partsible.schemas import (
    SheetLayoutInfo,
    SheetOptimizationRequest,
    SheetOptimizationResponse,
)
from partsible.sheet_optimization import (
    SheetOptimizationAlgorithm,
    get_sheet_algorithm_recommendation,
    optimize_sheet_cutting,
)
from partsible.sheet_stock import optimize_sheet_stock
from partsible.sheet_visualization import (
    generate_sheet_cutting_visualization,
    generate_single_sheet_visualization,
)


def run_sheet_optimization(
    sheet_request: SheetOptimizationRequest,
) -> SheetOptimizationResponse:
    """Optimize a sheet cutting plan and draw it; shared by the API and the browser."""
    started = time.time()
    parts = {
        k: {"width": v.width, "height": v.height, "quantity": v.quantity}
        for k, v in sheet_request.parts.items()
    }
    algorithm = (
        SheetOptimizationAlgorithm(sheet_request.algorithm)
        if sheet_request.algorithm
        else get_sheet_algorithm_recommendation(parts)
    )
    formats = sheet_request.available_sheet_formats
    result = (
        optimize_sheet_stock(
            parts,
            [stock.model_dump() for stock in formats],
            sheet_request.kerf_width,
            sheet_request.allow_rotation,
            algorithm,
            sheet_request.optimization_goal,
        )
        if formats
        else optimize_sheet_cutting(
            parts=parts,
            sheet_width=sheet_request.sheet_width,
            sheet_height=sheet_request.sheet_height,
            kerf_width=sheet_request.kerf_width,
            material_type=sheet_request.material_type,
            algorithm=algorithm,
            allow_rotation=sheet_request.allow_rotation,
        )
    )
    sheets = [
        SheetLayoutInfo(
            stock_format_id=next(
                (
                    stock.id
                    for stock in formats or []
                    if (stock.width, stock.height) == (s.sheet_width, s.sheet_height)
                ),
                None,
            ),
            sheet_width=s.sheet_width,
            sheet_height=s.sheet_height,
            used_area=s.used_area,
            waste_area=s.waste_area,
            efficiency=s.efficiency,
            parts_count=len(s.parts),
            parts=[
                {
                    "part_id": p.part_id,
                    "width": p.width,
                    "height": p.height,
                    "x": p.x,
                    "y": p.y,
                    "rotated": p.rotated,
                }
                for p in s.parts
            ],
        )
        for s in result.sheets
    ]
    visualization = generate_sheet_cutting_visualization(
        {
            "sheets": sheets,
            "overall_efficiency": result.overall_efficiency,
            "total_waste_area": result.total_waste_area,
        },
        sheet_request.project_name,
    )
    sheet_visualizations = [
        generate_single_sheet_visualization(sheet.model_dump(), sheet_index)
        for sheet_index, sheet in enumerate(sheets)
    ]
    purchases = []
    for stock in formats or []:
        quantity = sum(sheet.stock_format_id == stock.id for sheet in sheets)
        if quantity:
            purchases.append(
                {
                    "stock_format_id": stock.id,
                    "width": stock.width,
                    "height": stock.height,
                    "quantity": quantity,
                    "price_per_sheet": stock.price_per_sheet,
                    "total_cost": quantity * stock.price_per_sheet
                    if stock.price_per_sheet is not None
                    else None,
                }
            )
    return SheetOptimizationResponse(
        total_sheets=result.total_sheets,
        total_waste_area=result.total_waste_area,
        overall_efficiency=result.overall_efficiency,
        sheets=sheets,
        algorithm_used=result.algorithm_used.value,
        computation_time=time.time() - started,
        material_type=sheet_request.material_type,
        visualization=visualization,
        sheet_visualizations=sheet_visualizations,
        optimization_goal=sheet_request.optimization_goal,
        purchase_summary=purchases,
        pricing=sheet_request.pricing,
        total_cost=sum(row["total_cost"] for row in purchases)
        if purchases
        and sheet_request.pricing
        and all(row["total_cost"] is not None for row in purchases)
        else None,
    )
