# 3D model / STEP cutlists

Start from the model you already designed instead of typing a part list.
Route: `/model-cutlist`.

![Model cutlist upload](../assets/screenshots/model-cutlist.png)

## Supported files

| Format | What you get |
| --- | --- |
| **STL** | Every solid in the file, split out and measured. |
| **STEP / STP** | Measured solids with names, materials and assembly data. |

Files up to 50 MB. Partsible works in millimetres; the file's own declared unit
is used if it has one.

!!! tip "No model to hand? Try the demo bench"
    The project ships a small demo model, a 1 800 × 800 × 770 mm workbench, so
    you can try this page without a CAD file of your own. Find both files in the
    [`example/` folder](https://github.com/nordstad/partsible/tree/main/example)
    of the repository, or in `example/` if you have cloned it.

    - **`bench.stl`** shows the STL path: a preview in the browser, then 23
      parts grouped into 3 cutlists (two board sizes and one sheet).
    - **`Bench.step`** is the same bench as a STEP file, so you can compare. It
      gives the same 23 parts and 3 cutlists, and keeps the real component names
      from the CAD model, such as *Top Studs*, *Front Left Leg* and *Top Ply*.

    Choose **Try an example** to load the bench STL in the app, or drop
    either file on the page. Then press **Read the model**.

## Workflow

1. Drop or browse to your file and click **Read the model**.
2. Partsible measures every solid, classifies each as a board-shaped or
   sheet-shaped part, and groups them into cutlists by size. Any solid it
   cannot measure is left out. A collapsed note below the parts lineup, such
   as "8 parts were left out", lists those parts by name when you open it.
3. Review the cutlists. For each one you can rename it, choose a product
   (or leave it empty), and expand the list of lengths or sizes it contains.
   Untick any you don't want. Partsible matches each measured cross-section to the
   catalogue (within 1 mm) and pre-selects the common match, marked
   **Suggested** until you press **Looks right** or change it. A product you
   choose is remembered for that cross-section next time.

   A STEP file's own material names are read the same way. Names such as
   `C24`, `Furu`, `OSB/3` or `Birch plywood` are looked up among the catalogue's
   type names and aliases, species, treatments, profiles and grades, in any of
   Partsible's languages and regardless of case or spacing, so equivalent names
   (`C24`, `c24`) end up in one cutlist rather than two. When the name says what
   the product is (a type or a grade), exactly one product type fits it at the
   measured size, and nothing in it is ambiguous, the product is selected and
   marked **From model**. Anything weaker, such as a species alone or a size
   the type doesn't come in, is still offered but marked **Suggested**, and a
   name the catalogue doesn't know stays your own words. Either way you can
   review and change it.
4. Set each selected cutlist's stock lengths (or single sheet size) —
   the chosen product can offer its standard lengths or sheet sizes —
   cut width and optional prices. **Apply to all board groups** and **Apply to
   all sheet groups** copy these settings to the other groups of that kind.
   Review **Allow 90° rotation** for sheets; turn it off when grain or a pattern
   must keep its direction. Grain is not inferred from the CAD model.
   Prices are never required: without them a cutlist is planned for
   the least waste; with a price on every length (or the sheet) the saved
   plan carries its cost. Invalid prices must be corrected or cleared.
5. Choose **Calculate plans** to review the selected cutlists together. This
   does not save anything. Switch between the Board and Sheet results to inspect
   diagrams, purchases and source parts, download PNGs or print the batch.
   Source references retain names and any CAD IDs or assembly paths. Equal-sized
   sheets with distinct source names stay separate. Where equal-length board
   cuts cannot be assigned an unambiguous source, their dimensions remain the
   cutting instruction and the source key lists the original rows.

   Alternatively, **Plan alone** opens one cutlist on the
   [board](board-cutting.md) or [sheet](sheet-cutting.md) page with its parts,
   chosen product, stock, cut width and sheet rotation setting pre-filled.
6. Choose **Name and save**. By default every cutlist goes into a new project
   named after the model
   file (rename it in place), made when you save. If you already have a project
   with that name it is picked instead, so importing the same model again keeps
   its plans together. You can also choose another project, or none. A link
   takes you straight to that project.

   Every cutlist creates a **new plan** by default, including when that project
   already holds plans of the same kind and size. To replace one, explicitly
   select it beside the relevant cutlist. Saving then asks you to confirm the
   named replacements. Changing project clears those selections.

   If only some saves succeed, their rows stay locked. Correct the failed rows
   and choose **Retry failed saves**; successful plans and the newly created
   project are reused, not duplicated, and calculation is not repeated.

!!! note "Uploading needs an account"
    Reading a model, like planning and saving the resulting cutlist, requires a
    local account. The simple install has no sign-in.

## Previewing the model

### STL preview

When you choose an STL file, Partsible can show an interactive browser preview
before reading the model. Rotate, zoom, or pan the model to check that the
correct file is selected. The preview is read from the selected file in your
browser; it is not uploaded separately and is not saved with a project.

![STL preview with the navigation cube](../assets/screenshots/model-preview.png)

Very large or highly detailed files may skip the browser preview to keep the
page responsive. This does not change the 50 MB model-upload limit or prevent
you from pressing **Read the model**. If the browser cannot provide a 3D
context, the cutlist workflow remains available without the preview.

STEP and STP files do not have a geometry preview before reading. Once the
model has been read, both formats get the parts lineup below.

### Parts lineup

After reading a supported STL, Partsible can keep the assembly in view and
highlight the parts in a selected cutlist. Use **Separate parts** to see how
the pieces fit together and **Assemble** to return them to their original
positions.

![The demo bench alongside the three cutlists](../assets/screenshots/model-assembled.png)

For STEP files and STLs whose solids cannot be matched reliably, Partsible
draws a schematic lineup of the measured parts. Each cutlist has its own
colour, shown as a dot beside its row. Within a cutlist, each distinct length
gets its own shade, longest darkest.

![Measured parts from a STEP file alongside their cutlists](../assets/screenshots/model-parts-lineup.png)

- Point at, or tab to, a cutlist row to highlight its parts. The others fade.
- Open **Show lengths** on a cutlist to see a swatch beside each length. Point
  at a length to highlight just those parts in the lineup.
- Untick a cutlist and its parts fade out of the lineup.
- Every part is drawn, up to 500. Beyond that, repeated parts are combined into
  one box per size, and the page says so.
- The lineup starts open. **Hide lineup** collapses it and **Show lineup**
  opens it again.

The lineup is arranged for inspection. Parts are laid out in rows by cutlist, so
it does not preserve assembly placement or reconstruct the assembled CAD model
in the browser.

### Navigating the view

Both previews can be turned with the mouse: drag to rotate, scroll to zoom, and
Shift-drag or right-drag to pan. On a touch screen, one finger rotates and two
fingers pan and zoom. A hint under the preview reminds you of this. A
navigation cube in the top-right corner shows which way the model is turned and
gives you quicker ways to move it:

![The navigation cube with its arrows, pan and home buttons](../assets/screenshots/model-view-cube.png){width=300}

- Click a **face** of the cube to look from the front, back, left, right, top or
  bottom. Click an **edge** or **corner** to look from between two or three
  faces. The view flies there instead of jumping.
- The **arrows** turn the model a quarter turn in the direction they point, the
  same way as dragging it.
- The **pan** button (four arrows) makes a plain drag move the model instead of
  turning it, which helps on a trackpad where right-drag is awkward. Press it
  again to go back to rotating.
- The **house** returns to the starting angle, zoom and position, undoing any
  panning.

The cube keeps its light colours in dark mode, because the 3D view behind it is
light in both themes.

From a face-on view, the neighbouring faces are edge-on and cannot be clicked.
Use the cube's edges, the arrows, or the house to move on.

STL files are treated as Z-up, as CAD programs export them, so the front, top
and side views match your CAD program. The size under the preview is X × Y × Z
as stored in the file.

## Limits

- Up to 50 MB per file.
- Splitting relies on the model being composed of separate solids/bodies —
  a single fused solid won't be split into its logical parts.
