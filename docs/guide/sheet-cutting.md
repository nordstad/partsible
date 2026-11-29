# Sheet cutting

For plywood, MDF, metal, glass, acrylic — rectangular parts nested onto sheet
stock. Route: `/sheet-cutting`.

## Inputs

| Field | What it means |
| --- | --- |
| **Parts to cut** | Every rectangle you need, its width × height in millimetres, and how many. Name each one if it helps you tell them apart later. |
| **Cut width (kerf)** | Subtracted between every part, the same as board cutting. |
| **Sheet stock** | One material and thickness for the plan. Material is optional; choose a catalogue material or enter your own. Actual thickness overrides the catalogue suggestion. Species, grade and finish are optional. |
| **Available sizes to buy** | Add up to ten distinct width × height formats, manually or with **Add standard size…** when available. Every format has unlimited availability; this is not an inventory count. |
| **Rotation** | Allow 90° rotation only when grain or face pattern permits it. |
| **Prices & optimisation** | Choose least waste or lowest cost and optionally set a price per sheet for each size. Lowest cost requires a positive price for every offered size. Packing strategy is auto-selected unless you choose Bottom-Left Fill, Best Fit, Genetic or Guillotine. |

## Running the plan

Click **Plan the sheet cuts**. Partsible compares combinations of offered sizes.
Least waste minimizes total purchased/unused area, then sheet count. Lowest cost
minimizes your purchase cost, then unused area and sheet count. It returns:

- The number of sheets required, and material used / waste per sheet.
- A layout diagram per sheet, each part drawn at its real proportions and
  position.
- Exact placements — where every part sits, in millimetres from the sheet's
  top-left corner.
- What to buy, grouped by actual size, with per-format prices and a complete total
  when every purchased size is priced.

Changing material, its details or thickness keeps the sizes and chosen goal but
clears inherited prices. Editing planning inputs retires the previous result.

![Sheet cutting result](../assets/screenshots/sheet-cutting-result.png)

Hatching in the diagram is waste; a dashed outline is a part turned 90° to
fit.

## Saving a plan

**Name and save** keeps the material specification, offered sizes, prices and
layout together. Saved plans, print and project shopping lists use the actual
purchased sizes. Lite stores plans in this browser; export a backup to keep them.

## Limits

- Use whole millimetres: part sides 1–5000 mm, stock sides 100–10 000 mm,
  positive thickness and kerf 1–50 mm.
- Up to 100 part types and 1000 parts total; explicit Genetic strategy supports
  a smaller workload (see the API limits).
- Rotation is 90° only; there is no arbitrary-angle nesting.
- Optimization is heuristic — a good layout, not a guaranteed minimum.
