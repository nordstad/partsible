# Board cutting

For boards, lumber, trim, pipe — anything cut to length from a single
dimension. Route: `/cutting`.

![Board cutting input](../assets/screenshots/board-cutting-input.png)

## Inputs

| Field | What it means |
| --- | --- |
| **Required parts** | Length and quantity for each part, in millimetres. |
| **Cut width (kerf)** | Material removed by each cut, in whole millimetres. |
| **Stock available** | The lengths your supplier sells, not your parts. |
| **Product** | Optional. What you are buying: search the catalogue by name or size (`regel 45x95`), or type your own words. See [Choosing a product](#choosing-a-product). |

You can type parts one row at a time, or paste several lines at once (one
length and quantity per line).

## Choosing a product

Use one board type, thickness and width per plan. Lengths can vary. You can
enter measurements directly or use the optional **Product** search:

- Type a name (*regel*, *trall*, *glulam*), a size (*45x95*, *45 × 95*), or both.
  Names work in English, Swedish and Norwegian.
- Pick a result, or **Use “…” as my own product** to keep your own words.
- Picking a specific size fills in thickness and width. Apply suggested stock
  lengths separately if they match what your supplier sells.
- **Details** (species, treatment, grade, surface, a note) are optional and stay
  folded away until you want them.

If you see no **Product catalogue** selector, open **Product** and choose
Sweden or Norway under **Standard sizes** to use that country's sizes in any
language. You can also change the catalogue in **Settings**. See
[Configuration](../reference/configuration.md#product-catalogue) for defaults.
Saved plans keep a copy of the product, even if the catalogue changes.

## Starting from a larger board

If you buy stock that already fits, enter its thickness and width as usual.
If you plan to reduce either dimension, enter the finished size and select
**Start from a larger board**. Then enter the stock size, pick a product,
or apply a suggested size. With a product type selected, suggestions stay
within that type. You can always enter the size your supplier offers.

For example, to make **41 × 38 mm** parts from Swedish **45 × 45 mm**
framing timber (*Träreglar*), enter 41 and 38 as the finished thickness
and width, then 45 for both stock measurements. The hatched area shows
the total reduction: 4 mm in thickness and 7 mm in width. You decide
how to distribute that across the faces.

The plan shows how many boards to prepare, the finished thickness to plane
to and the finished width to rip or mill to. A dimension that already fits
needs no work and has no instruction. Check the actual board measurements
before starting. Reductions are totals per board, not amounts per face or
per pass. The same guidance and drawing appear in saved and printed plans.

Each board yields one full-length strip. Waste and efficiency measure length
only. Prices and shopping lists use the purchased size. Changing the stock
size during preparation clears its prices.

## Running the plan

The planning action stays available. If required inputs are missing or invalid,
the action area lists links to the relevant fields. Clicking **Plan the cuts**
shows inline guidance and focuses the first field to complete; no calculation
runs until the inputs are valid. A filled-in profile or stock count does not
replace checking the physical material.

With valid inputs, click **Plan the cuts**. Partsible packs your parts onto the
fewest boards it can from the stock lengths you gave it, and returns:

- The number of boards required, and which stock length each one is.
- A cutting diagram, drawn to one scale, with every board's cuts in order.
- The cut order for each board — read this off at the saw.
- Material bought, offcut, blade waste, and efficiency.

The result shows the material once, followed by the plan figures, diagram and
purchase list. Use **Enlarge** for a readable full-size drawing; the phone
overview always shows the complete diagram. **Download PNG** exports that same
diagram. Offcuts are labelled with their remaining length. Red hairlines mark
the kerf without changing the physical dimensions.

Open **Show cuts as text** for each board's cut order and full part names.
Lengths take priority in the diagram; names that do not fit remain in the text
list. If different source parts share a length, their individual names remain
in that list rather than being assigned arbitrarily to diagram pieces.

![Board cutting result](../assets/screenshots/board-cutting-result.png)

!!! warning "No board is long enough for the largest part"
    This means your longest part is longer than every stock length you
    offered. Add a longer stock length, or split the part.

## Saving a plan

Once you have a result, **Name and save** keeps it on your instance under
your account, filed in a project, so you can open it again later from any browser
signed into the same instance.

Give the plan a name and choose an existing project, or **New project…**.
The new-project name is optional: its hint shows the name used if you leave it
blank. A new project is created only when you save. The first project starts
with the editable name **My plans**.

**Save plan** saves a new plan; **Update plan** asks before replacing a loaded
plan. While saving, the fields and step navigation are locked. If saving fails,
your entries remain available to retry. If a project was already created, retry
uses it rather than creating another. If projects cannot be loaded, retry loading
them before saving.

After success, **Open plan** goes directly to the saved document. **My projects**
and starting another plan remain available; move plans from project management.

## Cost analysis

Open **Prices & cost optimisation** on the parts step to price your stock
(per length or per metre). The result's **Add stock prices** or **Change prices**
action takes you back there with your inputs preserved.

Priced results add prices and a currency-qualified total to the purchase list,
including bulk pricing where it applies. **Cost details** shows offcut value,
cost per useful metre, the strategy and any available previous-run comparison.

**Least waste** works without prices. **Lowest cost** can be selected before
prices are entered, but needs a price above zero for every stock length before
planning. Use the missing-price action to reach the first incomplete price, or
set one common price for all lengths. The selected strategy is kept when stock
or prices change; the app does not silently switch back to least waste.

## Limits

- Part and board length: up to 15 000 mm.
- Board dimensions and kerf use whole millimetres.
- Up to 1000 different part lengths, 10 000 of each, and 5000 parts in total.
- Optimization is heuristic, not proven-optimal — a good plan, not a
  guaranteed minimum.
