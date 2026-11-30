"""The bodies the saved-project, group and settings endpoints accept.

Shared by those endpoints and by the browser runtime (`local_api`), so a request
is validated the same way wherever it is stored.

Nothing here may import the server stack; `tests/test_core_isolation.py` runs
this module with it blocked.
"""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, ValidationInfo, field_validator, model_validator

from partsible.measurement_inputs import check_inputs
from partsible.schemas.product import ProductSnapshot
from partsible.schemas.sheet import SheetStockOptions

# `auto` follows the language (decided by the client); the rest pick a catalogue.
CatalogueChoice = Literal["auto", "SE", "NO", "generic"]


class ProjectCreateRequest(BaseModel):
    """A plan the user has chosen to keep. Carries the plan itself, not a
    request to compute one: /cutting-plans solves and returns, this stores."""

    name: str = Field(min_length=1, max_length=200)
    project_group_id: UUID | None = None
    parts_data: dict | list[dict]
    board_lengths: list[float]
    saw_blade_width: float
    material_type: str = ""
    board_thickness: float = 0
    board_width: float = 0
    # The prices behind this plan's cost analysis, if it was priced. Stored so
    # loading the plan restores the pricing panel — supplier prices and stocked
    # lengths differ per job, so they belong to the plan, not to the app.
    board_costs: dict | None = None
    # The catalogue product (or free text) the plan is for, snapshotted so later
    # catalogue changes never alter it. material_type stays the readable label.
    product: ProductSnapshot | None = None
    optimization_result: dict


class ProjectUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    project_group_id: UUID | None = None
    parts_data: dict | list[dict] | None = None
    board_lengths: list[float] | None = None
    saw_blade_width: float | None = None
    material_type: str | None = None
    board_thickness: float | None = None
    board_width: float | None = None
    board_costs: dict | None = None
    product: ProductSnapshot | None = None
    optimization_result: dict | None = None


class CreateSheetProjectRequest(BaseModel):
    """A layout the user has chosen to keep. The diagram is redrawn server-side
    from optimization_result, so no image comes over the wire."""

    name: str = Field(min_length=1, max_length=200)
    project_group_id: UUID | None = None
    parts_data: list
    sheet_width: float | None = None
    sheet_height: float | None = None
    stock_options: SheetStockOptions | None = None
    kerf_width: float
    material_type: str = "plywood"
    sheet_thickness: float = 0
    algorithm: str | None = None
    allow_rotation: bool = True
    optimization_result: dict | None = None
    pricing: dict | None = None
    product: ProductSnapshot | None = None

    @model_validator(mode="after")
    def validate_sheet_stock(self, info: ValidationInfo):
        if self.stock_options is not None:
            if "material_type" not in self.model_fields_set:
                self.material_type = ""
            if self.sheet_width is not None or self.sheet_height is not None:
                raise ValueError("Use stock options or a single sheet size, not both")
            if not (info.context or {}).get("stored_record"):
                check_inputs(self.stock_options.model_dump())
        elif self.sheet_width is None or self.sheet_height is None:
            raise ValueError("Provide stock options or a complete sheet size")
        return self


class UpdateSheetProjectRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    project_group_id: UUID | None = None
    parts_data: list | None = None
    sheet_width: float | None = None
    sheet_height: float | None = None
    stock_options: SheetStockOptions | None = None
    kerf_width: float | None = None
    material_type: str | None = None
    sheet_thickness: float | None = None
    algorithm: str | None = None
    allow_rotation: bool | None = None
    optimization_result: dict | None = None
    pricing: dict | None = None
    product: ProductSnapshot | None = None

    @model_validator(mode="after")
    def validate_sheet_stock(self, info: ValidationInfo):
        if self.stock_options is not None:
            if self.sheet_width is not None or self.sheet_height is not None:
                raise ValueError("Use stock options or a single sheet size, not both")
            if not (info.context or {}).get("stored_record"):
                check_inputs(self.stock_options.model_dump())
        else:
            if any(
                field in self.model_fields_set and getattr(self, field) is None
                for field in ("sheet_width", "sheet_height")
            ):
                raise ValueError("A single sheet size needs both dimensions")
            if "stock_options" in self.model_fields_set and (
                self.sheet_width is None or self.sheet_height is None
            ):
                raise ValueError(
                    "Provide a complete sheet size to replace stock options"
                )
        return self


class CreateTileProjectRequest(BaseModel):
    """A layout the user has chosen to keep. The diagram is redrawn
    server-side from surface_data + layout_result, so no image comes over
    the wire — same reasoning as CreateSheetProjectRequest."""

    name: str = Field(min_length=1, max_length=200)
    project_group_id: UUID | None = None
    surface_data: dict
    tile_data: dict
    bond_data: dict
    options_data: dict = {}
    layout_result: dict | None = None
    pricing: dict | None = None


class UpdateTileProjectRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    project_group_id: UUID | None = None
    surface_data: dict | None = None
    tile_data: dict | None = None
    bond_data: dict | None = None
    options_data: dict | None = None
    layout_result: dict | None = None
    pricing: dict | None = None


class WallpaperRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    data: dict


class WallpaperProjectRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    project_group_id: UUID | None = None
    wallpaper_data: dict
    room_data: dict
    options_data: dict = {}
    plan_result: dict | None = None
    ordered_rolls: int | None = Field(default=None, ge=0)
    progress_data: dict = {}


class UpdateWallpaperProjectRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    project_group_id: UUID | None = None
    wallpaper_data: dict | None = None
    room_data: dict | None = None
    options_data: dict | None = None
    plan_result: dict | None = None
    ordered_rolls: int | None = Field(default=None, ge=0)
    progress_data: dict | None = None


class ProjectGroupRequest(BaseModel):
    name: str
    spare_margin_percent: float | None = Field(default=None, ge=0, le=100)


class PreferredSheetSize(BaseModel):
    width: int = Field(strict=True, ge=100, le=10000)
    height: int = Field(strict=True, ge=100, le=10000)


class UserSettingsUpdate(BaseModel):
    default_sheet_sizes: list[PreferredSheetSize] | None = Field(
        default=None, max_length=10
    )
    default_sheet_kerf: int | None = Field(default=None, strict=True, ge=1, le=50)
    default_board_lengths: list[int] | None = None
    default_saw_blade_width: float | None = None
    default_currency: str | None = None
    default_vat_rate: float | None = None
    default_prices_include_vat: bool | None = None
    preferred_algorithm: str | None = None
    preferred_units: str | None = None
    preferred_language: Literal["en-GB", "sv-SE", "nb-NO"] | None = None
    spare_margin_percent: float | None = Field(default=None, ge=0, le=100)
    catalogue_country: CatalogueChoice | None = None

    @field_validator("default_sheet_sizes")
    @classmethod
    def distinct_sizes(cls, sizes):
        if sizes and len({(size.width, size.height) for size in sizes}) != len(sizes):
            raise ValueError("Sheet dimensions must be distinct")
        return sizes
