from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from partsible.measurement_inputs import MeasurementRequest
from partsible.sheet_optimization import SheetOptimizationAlgorithm
from partsible.validation import (
    sanitize_project_name,
    validate_numeric_input,
    validate_sheet_workload,
)


class SheetPartSpec(BaseModel):
    width: float
    height: float
    quantity: int

    @field_validator("width", "height")
    @classmethod
    def validate_dimensions(cls, v):
        return validate_numeric_input(v, 1.0, 5000.0)

    @field_validator("quantity")
    @classmethod
    def validate_quantity(cls, v):
        if not isinstance(v, int) or v < 1 or v > 1000:
            raise ValueError("Quantity must be an integer between 1 and 1000")
        return v


class SheetStockFormat(BaseModel):
    id: str = Field(min_length=1, max_length=100)
    width: float = Field(ge=100, le=10000, allow_inf_nan=False)
    height: float = Field(ge=100, le=10000, allow_inf_nan=False)
    price_per_sheet: float | None = Field(default=None, gt=0, allow_inf_nan=False)


class SheetPricing(BaseModel):
    currency: str = Field(min_length=3, max_length=12)
    vat_rate: float = Field(default=25, ge=0, le=100, allow_inf_nan=False)
    prices_include_vat: bool = True

    @field_validator("currency", mode="before")
    @classmethod
    def strip_currency(cls, value):
        return value.strip() if isinstance(value, str) else value


class SheetStockOptions(BaseModel):
    available_sheet_formats: list[SheetStockFormat] = Field(min_length=1, max_length=10)
    optimization_goal: Literal["waste", "cost"] = "waste"
    pricing: SheetPricing | None = None

    @model_validator(mode="after")
    def validate_stock(self):
        formats = self.available_sheet_formats
        if len({f.id for f in formats}) != len(formats):
            raise ValueError("Sheet format identifiers must be unique")
        if len({(f.width, f.height) for f in formats}) != len(formats):
            raise ValueError("Sheet dimensions must be distinct")
        if self.optimization_goal == "cost" and (
            not self.pricing or any(f.price_per_sheet is None for f in formats)
        ):
            raise ValueError(
                "Every sheet format needs a price and currency for cost optimization"
            )
        return self


class SheetOptimizationRequest(MeasurementRequest):
    parts: dict[str, SheetPartSpec]
    sheet_width: float | None = None
    sheet_height: float | None = None
    available_sheet_formats: list[SheetStockFormat] | None = None
    optimization_goal: Literal["waste", "cost"] = "waste"
    pricing: SheetPricing | None = None
    kerf_width: float = 3.0
    material_type: str = "plywood"
    project_name: str | None = None
    algorithm: str | None = None
    allow_rotation: bool = True

    @field_validator("sheet_width", "sheet_height")
    @classmethod
    def validate_sheet_dimensions(cls, v):
        if v is None:
            return v
        return validate_numeric_input(v, 100.0, 10000.0)

    @field_validator("kerf_width")
    @classmethod
    def validate_kerf_width(cls, v):
        return validate_numeric_input(v, 0.1, 50.0)

    @field_validator("project_name")
    @classmethod
    def validate_project_name(cls, v):
        return sanitize_project_name(v)

    @field_validator("algorithm")
    @classmethod
    def validate_algorithm(cls, v):
        if v is not None and v not in {a.value for a in SheetOptimizationAlgorithm}:
            raise ValueError(f"Invalid algorithm '{v}'")
        return v

    @field_validator("parts")
    @classmethod
    def validate_parts_dict(cls, v):
        if not v:
            raise ValueError("At least one part must be provided")
        if len(v) > 100:
            raise ValueError("Maximum 100 different part types allowed")
        return v

    @model_validator(mode="after")
    def validate_workload(self):
        if self.available_sheet_formats is not None:
            if "material_type" not in self.model_fields_set:
                self.material_type = ""
            if self.sheet_width is not None or self.sheet_height is not None:
                raise ValueError("Use sheet formats or a single sheet size, not both")
            SheetStockOptions(
                available_sheet_formats=self.available_sheet_formats,
                optimization_goal=self.optimization_goal,
                pricing=self.pricing,
            )
        elif self.sheet_width is None or self.sheet_height is None:
            raise ValueError("Provide available sheet formats or a complete sheet size")
        elif self.optimization_goal == "cost":
            raise ValueError("Cost optimization requires priced sheet formats")
        validate_sheet_workload(
            {part_id: spec.model_dump() for part_id, spec in self.parts.items()},
            self.algorithm,
        )
        return self


class SheetLayoutInfo(BaseModel):
    stock_format_id: str | None = None
    sheet_width: float
    sheet_height: float
    used_area: float
    waste_area: float
    efficiency: float
    parts_count: int
    parts: list[dict]


class SheetPurchase(BaseModel):
    stock_format_id: str
    width: float
    height: float
    quantity: int
    price_per_sheet: float | None = None
    total_cost: float | None = None


class SheetOptimizationResponse(BaseModel):
    total_sheets: int
    total_waste_area: float
    overall_efficiency: float
    sheets: list[SheetLayoutInfo]
    algorithm_used: str
    computation_time: float | None = None
    material_type: str
    visualization: str
    sheet_visualizations: list[str]
    optimization_goal: Literal["waste", "cost"] = "waste"
    purchase_summary: list[SheetPurchase] = Field(default_factory=list)
    total_cost: float | None = None
    pricing: SheetPricing | None = None
