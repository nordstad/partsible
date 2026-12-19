---
name: Partsible
description: The self-hosted README — warm paper by day, crisp charcoal and vivid orange by night, with aligned structure and restrained interaction.
colors:
  ground: "#fafaf7"
  ground-2: "#f2efe6"
  ground-3: "#e9e6da"
  card: "#ffffff"
  ink: "#16150f"
  ink-2: "#5c594c"
  ink-3: "#6f6a55"
  ink-4: "#d6d2c2"
  rule-hair: "#e9e6da"
  accent: "#a34f18"
  accent-ink: "#ffffff"
  accent-bg: "#fdf0e4"
  header: "#fafaf7"
  header-control: "#f2efe6"
  interactive-line: "#8a846f"
  card-hover: "#f2efe6"
  icon-bg: "#fdf0e4"
  revision: "#cc2200"
  revision-bg: "#fdeeea"
  shop: "#16150f"
  field: "#fbfaf6"
  field-line: "#8a846f"
  builtin: "#3d6a2c"
  builtin-bg: "#eaf2e3"
  done: "#3d6a2c"
  night-ground: "#0e1014"
  night-ground-2: "#171b22"
  night-ground-3: "#303845"
  night-card: "#1b2028"
  night-ink: "#f8fafc"
  night-ink-2: "#cbd1db"
  night-ink-3: "#afb9c8"
  night-ink-4: "#454f5e"
  night-rule-hair: "#303845"
  night-accent: "#ff7a18"
  night-accent-ink: "#0e1014"
  night-accent-bg: "#42200b"
  night-header: "#111419"
  night-header-control: "#222832"
  night-interactive-line: "#626d7e"
  night-card-hover: "#222833"
  night-icon-bg: "#2b323d"
  night-revision: "#ff6b45"
  night-revision-bg: "#2e1410"
  night-field: "#0b0d11"
  night-field-line: "#7e8b9e"
  night-builtin: "#9fcb8b"
  night-builtin-bg: "#1c2716"
  night-done: "#9fcb8b"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(56px, 7vw, 88px)"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-.03em"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-.02em"
  'title':
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-.005em"
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "normal"
  data:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "normal"
    fontFeature: "tabular-nums"
  label:
    fontFamily: "Archivo Narrow, Archivo, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: ".1em"
rounded:
  sm: "4px"
  DEFAULT: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  gutter: "40px"
components:
  button:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "9px 16px"
    height: "38px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "9px 16px"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
  button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "9px 16px"
    height: "38px"
  button-order:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.xl}"
    padding: "14px 18px"
    height: "50px"
    width: "100%"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "40px"
    width: "100%"
  input-focus:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.2xl}"
    padding: "22px"
  hp-card-icon:
    backgroundColor: "var(--icon-bg)"
    textColor: "{colors.accent}"
    rounded: "{rounded.md}"
    size: "44px"
---

# Design System: Partsible

## Overview

This is the repository's normative interface contract. Current rules below take
precedence over the historical rationale explicitly identified as such. Obsidian
holds the review programme and evidence, not a second design system. The product
UI is an **Operate** surface; Help and saved instructions prioritize **Read**.
Preserve the warm-paper day edition and the approved charcoal night edition.

### Approved Start-Page Baseline — 2026-11-27

The start page is the first page approved in a page-by-page design review.
Shared header and night-theme tokens apply across the app, but do not imply
approval of other pages. Continue their review individually, using this page
as the visual baseline. Decisions and rejected previews are archived in the
Obsidian Partsible project's `UI/` directory; this file remains normative.

- Prefer crisp charcoal, near-white type and vivid orange over low-separation
  warm dark surfaces or pale, washed-out brown/peach alternatives.
- Keep Archivo; strengthen hierarchy through size, weight and contrast rather
  than replacing the font. Neutral charcoal tiles hold orange tool icons.
- Treat invisible alignment lines as a design requirement: shared header/body
  containers and gutters, with an inset header divider.
- Use subtle, interaction-triggered card motion only; no bounce, glow, idle
  movement or extra hero animation. Honor reduced-motion preferences.
- Keep the hero headline and material illustration. Use shorter, larger
  supporting copy, a slightly smaller desktop illustration and tighter spacing.
- Retain tool order, destinations, authentication behavior and the day-default
  preference. No new CTA, tool grouping or model-first reorder was approved.

### Creative North Star: "The Self-Hosted README"

Partsible reads like a well-made open-source project's own homepage, not a printed
catalog and not a SaaS pitch deck. Day uses warm grey-cream paper and ink;
night uses deep charcoal and near-white type. Rounded cards and one signal
color — amber by day, vivid orange by night — identify actions and active
states. Where the previous system ("The Trade Catalog")
proved itself through print density — ruled tables, folio numbers, a die-cut
tab rail — this system proves itself through what the tools produce: the
homepage's hero is one illustration of the materials the tools plan — a
sheet, boards, tiles, and wallpaper laid out with their cuts — rather than
marketing copy.

This system was built by replacing the trade-catalog world outright, then
tuned twice more from direct user feedback: first to strip a "self-hosted
README" draft's own leftover code-block/badge-row habits down to one quiet
trust line, then to fix a mobile launcher that the diagram was crowding off
the first screen, then again through a structured critique that found real
accessibility regressions (two color pairs under WCAG AA) and removed the
last of the old catalog's reference-number vocabulary ("4.12A," "Fig. 4.12,"
"Section 4," the Help contents' "9.01–9.06") wherever it survived under the
new skin.

The day edition (paper) is the default; the night edition (charcoal) re-picks
its own ink, accent, and rule values rather than
inverting the day ones — `useDarkMode` starts at `false`. Every semantic role
is a CSS custom property in `frontend/src/index.css`, so both editions come
from one stylesheet.

**Key Characteristics:**

- Warm paper ground, ink type, rounded cards — nothing prints flat-square
  anymore; radius is a real part of the form language (4–20px, full for
  pills and the radio dot)
- One accent color, amber-orange, spent only on the CTA, the one meaningful
  figure, focus/active states, and `::selection` — never decorative
- Proof over claims: a real, fixed solver output stands in for marketing copy
- Workshop first: measurements, units, material quantities, and their physical
  consequences must be clear before decorative detail
- Accessibility baseline: meet WCAG 2.2 AA for contrast, keyboard access,
  focus visibility, and target sizing
- One top nav on every page — no secondary index, no trim-edge tab rail
- Catalog reference numbers (folio codes, section numbers) are gone; a
  numbered list is now just a plain index (`01`, `02`…), never a fake
  document citation

## Design and UX Principles

These principles guide changes across every page, not just the homepage or one
planner. Product context lives in `PRODUCT.md`.

**Measurement policy (2026-11-27):** New measurement inputs use whole millimetres,
including kerf, joints, gaps, opening positions, stock profiles, and allowances.
Reject fractional, malformed, and out-of-range input rather than truncating it
or accepting a numeric prefix. Keep the existing supported bounds; the smallest
positive whole-mm kerf is 1 mm. Prices, percentages, ratios, and angles are not
millimetre measurements and retain their own contracts.

The model flow explicitly explains that measured geometry is rounded to the
nearest millimetre before grouping and planning. This supersedes the earlier
proposal to preserve fractional model inputs. Computed geometry is not rounded
internally: doing that could change placement and fit. Existing saved records,
stored diagrams, and backups are not migrated or silently rounded. Their
historical fractional instructions remain accurately readable; modifying them
requires correcting unsupported inputs before recalculation or a new save.

- **Consistency across pages:** Reuse the same visual and interaction language
  for equivalent tasks: navigation, actions, fields, validation, loading,
  dialogs, and result summaries. Consistency does not require identical layouts
  for different tasks. Approved Board components are the baseline for equivalent
  Sheet and Tile tasks, not inspiration to reinterpret independently. Reuse their
  shared implementation by default; a task-specific difference needs a documented
  reason. Page-by-page review does not waive these already-approved shared rules.
- **Task-first UX:** Make the next action, current state, and error recovery
  clear. Prioritize laptop and desktop workflows, followed by tablets. Mobile
  must look good and work, but must not dictate the main workflow.
- **Keep it simple (KISS):** Remove unnecessary controls, repeated information,
  and decoration. Do not remove measurements, constraints, or guidance needed
  to prevent mistakes merely to make a screen look cleaner.
- **Reuse before inventing:** Use existing tokens and shared components when
  the pattern matches. Fix shared behavior centrally instead of copying it
  into each page. Do not create speculative abstractions for one-off needs.
- **Explicit exceptions:** A page-specific departure needs a task-based reason
  documented here. Distinguish intentional differences from unfinished
  migrations; neither an implementation accident nor a scanner finding alone
  establishes a design rule.

## Colors

A warm, restrained press: cream-to-white neutrals, ink type, one amber accent,
one red for correction.

### Primary

- **Signal Amber / Orange** (`{colors.accent}` `#a34f18`, night `#ff7a18`):
  The one
  color that means "this is the action or the figure that matters." Fills
  primary and order buttons, the "Build" emphasis in the homepage headline,
  the blade that reveals the hero illustration, icon chips on the homepage
  cards,
  focus rings, `::selection`, and the current nav link's underline. Darkened
  from an earlier, brighter `#c1631f` after a contrast audit found white
  button text failed WCAG AA (4.1:1) against it; `#a34f18` clears 4.5:1+ with
  white text in the day edition. Night uses dark `--accent-ink` on orange,
  not white text.
- **Press Ink** (`{colors.ink}` `#16150f`, night `#f8fafc`): All type, all
  rules. In the night edition ink becomes the near-white type color and the
  ground becomes near-black.

### Secondary

- **Revision Red** (`{colors.revision}` `#cc2200`, night `#ff6b45`): Kerf
  marks in every cut diagram, over-limit and delete affordances, the caret
  color on inputs, error borders and backgrounds. Deliberately a different
  hue register from the accent (red vs. amber) so the two are never
  confused at a glance — the two colors were picked closer together
  originally and were pulled apart during review.

### Neutral

- **Paper** (`{colors.ground}` `#fafaf7`): The page.
- **Plate Paper** (`{colors.ground-2}` `#f2efe6`): Input fill, plate fill,
  disabled surfaces.
- **Grey Board** (`{colors.ground-3}` `#e9e6da`): Disabled controls, the
  off state of the day/night switch.
- **Card** (`{colors.card}` `#ffffff`, night `#1b2028`): The raised-surface
  color for cards, sheets, and plates — one step brighter than the page in
  both editions, so a card visibly separates from the ground behind it.
- **Secondary Ink** (`{colors.ink-2}` `#5c594c`): Running prose, captions.
- **Caption Ink** (`{colors.ink-3}` `#6f6a55`, night `#afb9c8`): Uppercase
  labels, muted captions, table headers. Darkened from `#8b8776` after the
  same contrast audit found it fell to 3.4–3.6:1 on paper and card — it now
  clears 4.5:1+ on both.
- **Hairline** (`{colors.rule-hair}` `#e9e6da`, night `#303845`): Decorative
  card/table separators. Functional control boundaries use `--field-line`;
  active, focus and error boundaries use their semantic state tokens.
- **Interactive boundary** (`--interactive-line`, day `--field-line`, night
  `#626d7e`): Homepage card boundaries and the inset header/footer dividers.
  Do not strengthen every decorative hairline to make interactive cards clearer.
- **Icon tile** (`--icon-bg`, day `--accent-bg`, night `#2b323d`): Neutral
  dark icon backgrounds, not the brown `--accent-bg` reserved for orange tints.
- **Header** (`--header`, day `--ground`, night `#111419`): Full-width
  navigation surface. Links use `--ink`, never muted `--ink-2`; the approved
  dark pairing measures approximately 17.6:1.

### Color Rules

**The Accent Has Meaning Rule.** Amber identifies the primary next action,
active location/selection, keyboard focus, a consequential figure, or the
explicitly approved header wordmark. Those
roles may coexist; do not suppress focus or selected state to meet an arbitrary
one-element quota. Decorative accents and equally prominent competing primary
actions are not allowed. Revision red signals errors; existing green `--done`
and catalogue provenance colors are semantic exceptions, not extra brand colors.

**The Redder Than Amber Rule.** Revision red must read as unambiguously red
next to the accent's amber. If a proposed error color and the accent color
could be confused in a small icon or border, the error color is wrong, not
the rule.

## Typography

**Display / Body / Label Font:** Archivo, self-hosted via `@fontsource`
(weights 400–800), one family for everything sentence-case; **Archivo
Narrow** (600–700) for labels and supporting captions.

Delivery retains those exact self-hosted WOFF2 faces, weights, and Unicode
ranges. The build removes only their redundant legacy WOFF sources; no glyph
subset or visual font substitution is used to meet Lite's delivery budget.
`fontDelivery.test.js` compares every retained declaration with Fontsource.

**Character:** A plain grotesque doing all the work — no second personality
for headings, no mono for data. The narrow cut exists only to make a small
uppercase label read as a label, not as a second brand voice.

### Hierarchy

- **Display** (`{typography.display}`): Reserved for result surfaces that
  explicitly use an answer figure. The approved Board result instead gives
  boards-to-buy modest emphasis within its shared facts. Not used on the homepage;
  its proof is the diagram itself, not a pulled-out statistic.
- **Headline** (`{typography.headline}`): The homepage's single H1
  (`.hp-h1`), 40px, dropping to 29px at 900px and below.
- **Title** (`{typography.title}`): Section titles (`.section-title`) and
  homepage card titles (`.hp-card h2` at 19px/700) — both sit directly under
  the page's one H1, so card titles are real `<h2>`s, never a skipped level.
- **Body** (`{typography.body}`): Base 14px at 1.45 line-height.
  Homepage card descriptions use 14px/1.55; its short hero lede uses 17px/1.6
  (16px at 900px and below), capped at 43ch.
- **Data** (`{typography.data}`): Table figures, right-aligned, tabular.
- **Label** (`{typography.label}`): Archivo Narrow, uppercase, 11px,
  `.1em` tracking — job-block terms, form labels, table headers.

### Typography Rules

**The Legible Floor Rule.** No functional or caption text renders below
11px, and running-prose-style captions (`.synthetic`, `.folio`) sit at 12px.
An earlier pass at 10–10.5px (inherited from the previous system's
density-as-trust-signal philosophy) failed a runtime accessibility scan and
was raised across the board; this floor is now load-bearing, not a
suggestion.

**The Narrow-Means-Support Rule.** Archivo Narrow is for tracked micro-labels
and the existing sentence-case `.folio`/`.synthetic` supporting captions.
Running prose and editable values use Archivo. Do not force captions uppercase.
The structured typography values are role defaults, not an exhaustive size
catalogue: the established step heading is 26px (22px below 768px), the lede
14.5px, and functional table fields 32px tall. These intentional density
exceptions must remain readable; do not introduce arbitrary new sizes.

## Layout

A single centered column, `--content-max: 1080px`, replacing the old two-column
catalog-plus-trim-edge frame entirely. Header and body share `--page-gutter`:
24px above 767px and 16px at 767px and below. The logo, hero, card edges and
footer align at the left; the last header control, cards and footer align at
the right. Keep the header background full-width but inset its bottom divider
to these content edges. Do not add visible grid guides to production.

The homepage's lead spread (`.hp-top`) is a named CSS Grid whose areas
**reorder by breakpoint**, not just reflow: desktop pairs the hero text with
the hero illustration side by side and puts the tool cards below both;
under 900px the areas become `text` → `cards` → `visual`, so the launcher
lands right after a short headline instead of being pushed off-screen by the
diagram. This reorder was added specifically because the first version buried
the cards below the fold on a phone.

Desktop hero columns share the cards' 16px gap. The illustration uses 92% of
its column, aligned right and vertically centered against the text block;
below 900px it is centered at up to 480px, still after the cards. Desktop
row gaps are 24px, narrow-layout gaps 20px. Keep the existing headline;
descriptions on the cards carry the detailed capability list, not the hero.

Lite adds **Use with AI** after the five tools, beside 3D model on desktop.
Keep the same card treatment and order. The AI page pairs instructions for
the user's own assistant with local draft import. Stack them in that order on
phones. Project ideas append editable text to the optional prompt. Copy only
the instructions and that prompt; keep the JSON field and saved work separate.
Keep installation commands and the example supplier profile in a disclosure.
Keep backup export separate from draft import. Offer the worked example only
while the input is empty. Show available stock per board or sheet plan on
review and flag missing sizes for entry in the planner.
Opening a draft never calculates or saves. A plan opens
in its existing editor with a link back to the original draft. Missing board
and sheet stock, profile and blade measurements stay blank; a draft needs
explicit permission for rotation. Manual planner defaults are unchanged.

Planners are **stepped**: enter requirements, read the result, save it. The
`.plan-steps` rail shows the sequence with one active workspace below it.
All five planners and saved documents use `.workbench` (`src/workbench.css`).
Use open sections, 28px spacing and fine rules, with six measurement columns
and 20px gutters across the 1032px inner width. Pair four columns of entry
with two columns of supporting artwork where useful. On narrow screens the
preview follows the controls. Use the same heading and action hierarchy on
review, cutlist, plan and save steps. Keep measurements and steps usable
without animation; honour reduced motion when changing a preview.
**The Full-Width Planning Workspace Rule.** Planner input workspaces use the
full shared content width, aligned with the header/body grid. This applies to
Board, Sheet, Tile and the Model upload/Cutlists steps; a narrow stack is not
an intentional Tile or Model exception.
Keep individual measurements compact and related fields grouped, rather than
stretching controls to fill a card. Arrange sections for the task: full-width
stacked sections or meaningful columns, not identical topology for every planner.
Save forms retain a 620px measure. Diagrams use the shared content container.

Settings uses the same full-width workspace. In Defaults, keep each material's
stock and kerf together. Use individual stock-length and width × height rows,
with add/remove actions, rather than asking users to type a list. Follow
these groups with purchasing and regional preferences as three underlined
view controls. Keep one draft and one save action across views. Reveal the
first invalid field before native validation. Show proportional length bars,
the board kerf, the focused sheet size and a labelled six-board reserve example.
The shared catalogue editor follows personal defaults for users who can edit
it, with a shortcut beside Settings. Size comparisons use a dismissible dialog
and preserve any open editor.

Sheet entry uses the approved full-width, stacked material-and-sizes layout,
not Board's one-dimensional workbench. One optional material identity and actual
thickness apply to every offered sheet size. Its optional species, grade and
finish disclosure contains labelled fields, not explanatory or source prose.
Width × height rows lead; thickness, kerf and consequential grain/rotation
guidance stay visible below them. Add standard size sits beside Add sheet size
below the rows, disables duplicates, and is absent without catalogue formats.
Prices and optimisation share a disclosure. Lowest cost stays selectable when
prices are incomplete, with recovery to the first missing positive price.
Material/specification changes retire results, retain sizes and the chosen goal,
and clear inherited prices. Unspecified material must never become plywood.
Sheet part names receive a full labelled row on mobile. Draw part copies to
one relative scale and keep each part colour consistent with the plan. Preview
the first sheet size initially and whenever the previewed size is removed.
Follow the last size whose width or height received focus, updating the drawing
as the user types. Turn the grain arrow with rotation. Sheet results show
actual per-sheet sizes, grouped purchases and only complete purchase totals.
Saved summaries, print and shopping retain those distinctions. The shared
planning-readiness component keeps incomplete attempts actionable and focuses
the first correction.
Tile Surface/input uses full-width stacked sections, disclosures and planning
readiness, not Board's parts/stock columns. Group each width/height pair in a
compact two-column grid; surface, tile and joint/perimeter measurements remain
paired on phones.
New Tile surface and tile width/height fields start empty. The Surface step
summary prompts for input until complete; never format missing measurements as
a string of dashes, units or partial geometry. Sample geometry is never an
implicit default or placeholder: the quiet **Try an example** action
explicitly fills a 2400 × 1200 mm surface and 300 × 600 mm tiles. A floor
fills a 4200 × 3100 mm floor and 1200 × 190 mm planks; a ceiling fills a
3600 × 2400 mm ceiling and 1200 × 600 mm panels. Its associated
information tip explains the sample and that openings, material, prices and
other settings stay unchanged. Loading the example retires completed/pending
layouts like any geometry edit; it does not calculate or save. Retain editable
setup defaults (including 10 mm thickness, joint and perimeter gap), required
cues, and the existing saved-input load behavior.
**Bond pattern gallery.** The bond pattern is chosen from a gallery of cards,
not a dropdown: a `radiogroup` (`#tile-bond`) in Grid / Herringbone / Weave
order. Each radio has a 3:2 swatch, short name and one-line description, plus a
separate 44px magnifier button that opens a large preview in the shared
`Modal`. The swatches are drawn from the entered tile width, height and joint
(the single source of truth; the gallery has no tile inputs of its own), and
fall back to a 300 × 600 mm plank before a tile is entered. The selected card
uses an accent outline around the swatch and a tick. A pattern that does
not suit the tile (herringbone family on a near-square tile) keeps its card and
gains a short note; it is never hidden, because the gallery is also for
inspiration. The preview browses all patterns with arrows or the left/right
keys, repeats the Row offset field for Running (kept in sync with the form
field), and ends in **Use this pattern**; looking never changes the choice.
Swatches are two columns on phones.
The Surface section starts with a **Wall / Floor / Ceiling** segmented radio
group using the `WallPicker` styling and arrow-key behaviour; Wall is the
default and plans saved without a kind load as Wall. The surface measurements
are **Length** and **Width** for every kind. The kind adapts only wording
(opening position label, measuring and gap hints, joint and perimeter labels),
the offered materials and opening types, the example
and the material/joint/perimeter defaults; the calculation is the same for all
kinds. Switching kind moves only fields still at the previous kind's default,
plus a material the new kind does not offer; typed values and custom materials
stay. The saved plan and its print show the surface kind.
Pair material with thickness on phones. Keep physical
gaps, bond, conditional running-row offset and rotation permission visible, with
directional-face guidance beside rotation. Section titles use the shared 20px
hierarchy (18px on phones) and inline status text. Group optional
tile price in its own disclosure with currency/VAT context; preserve prices when
closed.

Keep the bond swatch visible on phones without narrowing the pattern selector.
Number openings in editing order. Adding one focuses its type; removing one
focuses a remaining opening, or Add opening when none remain.
The existing edge-width/breakage/candidate/reuse disclosure stays tile-specific;
its controls use shared required/optional labels, units and field-linked errors.
Use shared `PlanningReadiness` for an operable Calculate layout action (disabled
only while calculating). Validate current inputs without debounce; incomplete
attempts reveal errors, open the necessary disclosure and focus the first
correction without calling the solver. Pristine missing fields remain neutral.
Calculation failures retain the draft and focus the error heading for retry.
For matched tile drawings let readers highlight full tiles or cuts without
changing the selected layout. Keep the recommended label beside its name.
Board entry uses a full-width material strip, then required parts beside a
stock column with a 24px gap. Scale stock bars to the longest valid length.
This uses the shared 1032px inner grid, not results alongside unfinished inputs.
Below 981px the columns stack in DOM/focus order: material, parts, stock,
pricing, submit. The introduction explains that each plan has one board type,
thickness and width, while lengths can vary. Keep those measurements and kerf
visible. Align product search with the catalogue selector when present.
The timber drawing follows the board proportions and uses the selected species
to tint the grain. Highlight the focused label and its dimension guide together.
In the end view, distinguish the finished outline from the stock guides. Show
the saw cut while editing kerf. Keep values immediate as the drawing resizes.
Briefly highlight dimensions filled by the catalogue. Adding a part or stock
length focuses its length field; removal focuses the next length or the previous
one at the end. With reduced motion, keep focus and highlights instantaneous
and skip transitions, row movement and completion animations.
**Start from a larger board** is off by default. When checked, label the
original dimensions as finished and show separate stock inputs. Product
choices fill only stock. Suggest the smallest fitting rectangular timber by
area, respecting the chosen type, and keep manual entry available. Show a
proportional end view with the removed area hatched and total reductions
by dimension. Keep both sizes in the plan and print, use stock for prices
and purchases, and identify waste and efficiency as length-based.
At 640px and below, each part's optional name has its own labelled row.
Start with one blank editable part and retain the example shortcut.
All board prices and the optimisation strategy share one disclosure; stock
lengths and kerf never collapse. Do not use independent scrolling input panes.
Board readiness uses the approved **B — Actionable planning bar**: a non-sticky
footer groups missing-input links with the consistently named planning action.
The action stays operable except while calculating; an incomplete attempt shows
inline errors and focuses the first required correction in form order, without
calling the solver. Do not add a second progress wizard or confirmation steps.
Missing sections have readable amber labels; completed profile/parts use green
filled-in labels. Stock has a neutral count, not a check implying verification.
Lowest-cost strategy remains selectable before prices are complete. When selected,
show one concise missing-price message and action that opens/focuses pricing.
Require positive finite prices for every valid stock length before a cost run;
keep the chosen strategy when stock/prices change, with no silent fallback.
Keep “Limits and help” out of the Board form. Its reference information belongs
in Help and the board-cutting guide, not another disclosure or replacement card.
Model batch settings are a separate comparison task: `.model-settings-grid`
uses two columns of independent cutlists at 1000px and above, within the
full shared content width. Model upload uses that same width. Below that
breakpoint the same DOM returns to one column. Inputs stay compact, not stretched
to fill space.
Optional board pricing/strategy uses `Disclosure`; stock and kerf never collapse.

**Model batch flow — 2026-11-29:** use **Model → Cutlists → Plans →
Save**. Cutlists owns selection, material, stock, kerf, disclosed optional prices
and visible sheet rotation/grain guidance. The preview starts open. Allow
assembled and separated views of STL solids without resetting the camera,
cube or pan mode. Link the group key to original geometry only when all
dimensions and counts match. Otherwise, including STEP, show the measured
lineup. Highlighting a group does not change inclusion.
Calculate without persistence; Plans reviews one selected result at a time through
the shared Board/Sheet inspection, purchase, pricing and export patterns.
Source-reference tables retain names, CAD IDs and assembly paths alongside
dimensions and quantities. Fresh model artwork includes a source key; never
invent a specific source identity for ambiguous equal-length board cuts.
Do not regenerate historical saved artwork.

Save follows the shared form, loading/retry, focus and completion patterns.
Create new plans by default, even when size matches. Replacing requires an
explicit target for each plan and confirmation naming the existing work.
Changing project clears those choices. A failed historical-plan lookup blocks
saving until retry succeeds. While saving, lock batch navigation and inputs;
after a partial save retain successful IDs and the created project, lock
successful rows, and retry only failed writes without recalculation. Source
edits retire calculated/saved status; late extraction, calculation, lookup or
save completions must not revive an obsolete view. Plan-alone handoff retains
source metadata, stock, kerf and sheet rotation.
On completion, each saved plan name links directly to its document.

The global menu is always sticky at the viewport top. The step rail starts in
normal document flow and sticks beneath the menu only when scrolling reaches
it. Its offset follows the menu's measured height, including expanded mobile
navigation and locale changes; never pin both surfaces at `top: 0`. Focus and
anchor destinations account for both sticky surfaces so headings remain visible.

Sloped-wall controls are HTML `FormField`s outside the drawing's SVG transform.
They flank the outline in roomy containers and reflow below it at 560px and
below. The same five controls follow row-major DOM/focus order in both layouts.
Never shrink a measurement control with a diagram.

Shared headers and summary values must wrap supported long names. Two-dimensional
strip/placement/shopping tables scroll in labelled, keyboard-focusable local
regions; they must not expand the page or hide costs. Test 1440/1024/768/390/320px,
long unbroken names, large part sets, all locales and both themes. Print has its
own paginated layout; screen scrolling is not a print layout.

### Layout Rules

**The One Step Rule.** An optimizer page draws the step in hand and nothing
else. Anything a step needs but most users never touch (prices, packing
strategy, the working limits) goes in a `.fold` disclosure whose one line says
what is inside and, when it is set, what it is set to. A second step's controls
appearing beside the current one is the pattern this system replaced.

**The Check-It-Before-You-Cut Rule.** A field the user has to *verify* against
the physical world is never folded away, however rarely they change it. Stock
lengths, sheet dimensions and kerf all stay in plain sight on the parts step:
what a yard actually sells changes between jobs, and a plan against lengths
nobody stocks is wrong at the till, not just suboptimal. Folds are for
optional work (pricing, strategy), not for load-bearing physical facts. Stock
lengths were folded on the first pass and pulled back out for exactly this
reason.

**The Plan Belongs To Its Inputs Rule.** Editing anything the solver consumed
retires the plan and re-locks the steps after it, rather than leaving a diagram
on screen that no longer matches the parts. A plan the user can read but not
trust is worse than no plan.

Tile calculations follow the board/sheet revision-guard pattern: editing inputs
retires both completed and in-flight layouts and permits a fresh calculation.
Only the current request may publish a result or error, advance to Layout/Keep,
or end the current loading state. An obsolete response must not unlock Keep or
pair old candidate geometry with newly entered measurements when saving.

Wallpaper uses the same revision rule for both Create plan and alternative-start
calculations. Editing wall, roll, pattern, corner, or allowance inputs retires
completed and pending plans and locks Plan/Review/Save until recalculated.
Review/Save also stay locked while an alternative start is pending. A failed
current alternative leaves the last valid plan available for retry; an obsolete
response cannot publish a result/error or end a newer request's loading state.

**The One Global Nav Rule.** `CatalogPage` owns one `.app-nav` on every route.
Do not duplicate global tool links in a second sidebar or rail. Contextual
navigation is intentional: step progress, Help contents, wall/item selectors,
dashboard back links and recovery links serve different tasks and remain.

## Elevation & Depth

Mostly flat. Depth comes from the `--card` / `--ground` two-step brightness
difference and 1–1.5px hairline borders, not from strong shadows. The named shadow
and focus treatments below are deliberately quiet:

### Shadow Vocabulary

- **Card rest** (`box-shadow: 0 1px 2px rgba(22,21,15,.05)`): Every `.card`,
  except `.hp-card`, which has no added shadow — just enough to read as "paper
  lifted a hair off the page."
- **Homepage hover:** A crisp boundary and surface change, not a shadow or glow.
  Motion details are in Cards / Containers below.
- **Recessed field** (`box-shadow: inset 0 2px 3px rgba(0,0,0,.07)`): every
  `.form-input` and `.form-select`. The one inward shadow: it makes a field read
  as something to fill in rather than something to press.
- **Focus ring** (`box-shadow: 0 0 0 3px var(--accent-bg)`): a focused field,
  beside its amber border.
- **Inserted sheet** (`box-shadow: 0 24px 48px -24px rgba(22,21,15,.35)`):
  `.cat-sheet` — the one real lift in the system, for a modal floating over
  a dimmed scrim.

### Elevation Rules

**The Quiet Lift Rule.** Shadow exists only to separate a raised surface from
the page behind it or to answer a hover/focus state. It never simulates
glass, glow, or a gradient wash.

## Shapes

Rounded is the real form language now: `4px` (checkboxes) → `6px` (plate
bars, `.cell-in-plan`) → `8–10px` (buttons, inputs) → `12px` (`.job-block`,
`.btn-order`, cut-diagram frame) → `16px` (cards, `.answer-field`, the
inserted sheet) → `9999px` (radio dots). The header theme control uses an 8px
radius, not an accent-filled pill. This is a full reversal of the previous system's
zero-radius rule; Tailwind's `borderRadius` scale now resolves to real
values rather than clamping every step to 0.

### Shape Rules

**The Radius Ladder Rule.** A new surface picks a step off this ladder by the
size and weight of the thing it's drawing (small control → 4–8px, card-scale
surface → 16px), rather than inventing an in-between value.

## Components

### Buttons

- **Shape:** Rounded (10px default, 12px for `.btn-order`), 1.5px hairline
  border, 38px minimum height (50px for the order button).
- **Default (`.btn`):** Card background, ink text, ink border; hover fills
  `--ground-2`.
- **Primary (`.btn-primary`):** Ink fill, paper text; hover swaps to the
  amber accent.
- **Accent (`.btn-accent`):** Amber fill from the start — used sparingly,
  for the one action a surface leads to.
- **Order (`.btn-order`):** Full-width amber slab, 50px tall, no border —
  the page's primary action ("Plan the cuts"). Hover goes to ink, not a
  darker amber, so the "in progress" and "at rest" states read as distinct
  colors rather than a tint shift.
- **Destructive (`.btn-danger`, `.btn-outline-danger`):** Revision-red
  outline, filling to solid red with white text on hover.
- **Minor action (`.btn-text`):** Underlined ink text, never a box: "Add
  opening", "Try an example", "Load a saved plan". `.btn-text.is-quiet` is the
  destructive variant inside a card ("Remove wall"), ink-2 turning red on hover.

**The Solid Secondary Rule.** Chosen from four mocked button styles (pill,
offset-shadow block, solid ink, tinted): a step has one amber `.btn-order`,
its secondary actions are solid ink (`.btn-primary`), and anything lesser is a
`.btn-text` link. A solid button can never be mistaken for a field, which is
hollow and recessed. Every step of every planner follows this rule. The
back button at the foot of a step is a `.btn-text` link with an arrow, so the
amber primary is the only strong thing in the foot. The save step is a "Plan
details" `SectionCard` (`SavePlanCard`): plan name and project
use shared `FormField`s with no placeholder. Plan name and project choice are
required. New-project name is optional: its associated visible hint names the
blank/whitespace fallback (plan/model name, otherwise localized "My plans").
The section's completion status must agree with those semantics. Existing
project choices do not create a new group.

**Approved Board save — 2026-11-28:** retain the left-aligned 620px form and
deliberate whitespace. Use the explicit **Plan name** label, short required-field
legend, 17px section title and 13px readiness status. Readiness means **Ready to
save**, not persisted; empty names get actionable amber guidance and attempted
invalid names get field-linked red feedback/focus. Keep the shared field grammar
and optional new-project fallback. Explain create-on-save once beside that field;
the first-project default remains localized **My plans**.

Use the stable **Save plan** primary, or **Update plan** with the existing
overwrite confirmation. Loading/unavailable projects are not a known-empty
library: disable destination-dependent saving and offer an adjacent retry,
returning focus to the recovered selector. Pending Board saves lock save fields
and step navigation, guard duplicate submissions including Enter, and announce
progress outside the busy fieldset. Leaving retires completion handling and
prevents an unsent plan write after project creation; already-sent writes cannot
be cancelled. Failures retain entered values and any created project, show
recovery near Save and focus its error heading.

Completion focuses/announces the success heading, shows the saved name and
project without another panel, and leads with **Open plan** using the returned ID.
Projects and start-another remain quiet secondary links. Do not offer **Move to
another project** here; moving remains in project management. On phones the
full-width primary precedes the back link; no sticky footer, repeated result
summary or extra completion dialog. **Approved Sheet save parity — 2026-11-29:**
the same save layout, readiness, pending/error recovery and completion rules
apply to Sheet's live planner. Its back link says **Back to the plan**, matching
the middle step. Preserve actual sheet formats, material details, per-format
prices and existing save/load semantics; this does not redesign saved documents
or change stored diagrams. Shared components retain other planners' existing
presentation. **Approved Tile save parity — 2026-11-29:** the same form,
readiness, project loading/retry, pending safeguards, focused error recovery and
completion rules also apply to Tile. Its back link remains **Back to the layout**.
Preserve the selected candidate, physical inputs, pricing and stored diagram
bytes; saved-document presentation and solver behaviour are unchanged.

Equivalent persistence actions use **Save** for the step, **Name and save** for
entering the save form, **Save this plan** for its heading, and **Save plan**,
**Save to [project]** or **Update plan** for the actual operation. "Keep" is
ordinary explanatory prose, not a competing action name. Model batch planning
uses **Calculate plans** separately from **Name and save** and **Save plans**.
Help uses the same action vocabulary.

### Cards / Containers

`.card`, `.card-modern`, and `.glass-card` are now genuinely one thing: a
card surface (`--card` background, 1px hairline, 16px radius, the quiet
rest shadow) — no longer flattened shims. The approved `.hp-card` exception
uses a 12px radius, `--interactive-line` border, no added shadow, 24px padding
and 18px internal gaps (20px/14px at 640px and below). Its icon tile is
44px square with a 10px radius, `--icon-bg` fill and `--accent` symbol.

**Card motion:** Fine pointers with hover support get a 3px lift, a 4px forward
arrow movement, an orange boundary and a subtle `--card-hover` surface.
Entry is 220ms, return 160ms, using `cubic-bezier(.16,1,.3,1)` for transforms.
Press feedback is `scale(.995)` with no lift, 90ms. Never move layout, bounce,
glow, or add idle motion. Keyboard focus uses a 3px orange outline with 4px
offset; it does not require hover. Reduced motion disables transitions and
transforms, retaining instantaneous state colors and focus indicators.

### Inputs / Fields

The planner workbench uses 44px controls, 6px corners and a solid 1px edge.
Day fill/edge: `#eae7dc` / `#807965`; night: `#282f39` / `#8996a8`.
The following base measurements apply outside the workbench.

- **Style:** `--field` fill (a hair off the card in day, darker than the card
  at night, so a field reads as sunk in), a solid 1.5px `--field-line` edge,
  8px radius, 40px minimum height, the recessed inset shadow. The edge clears
  3:1 against the card in both editions: the earlier
  hairline edge was too faint to tell a field from text in the night edition.
- **Dropdown (`.form-select`):** The same field with a divided chevron block on
  the right, so it reads as "choose" rather than "type". Things you fill in
  (text and dropdowns) share one family; things you press are buttons.
  Compact dropdowns (the header language, the print paper size) shrink the
  chevron block with them, and their right padding always clears it. Never
  override `.form-select` padding inline: the value then runs under the
  chevron in longer languages.
- **Focus:** Border turns amber with a 3px `--accent-bg` ring; the fill stays.
- **Error:** Border and fill shift to revision red / `--revision-bg`. Red means
  wrong or "you pressed Continue too early", never "not filled in yet": an
  empty required field stays neutral until then.
- **Placeholders:** An example must never pass for an entered value. Do not put
  example values ("e.g. 3200") in measurement or name fields; an empty field
  stays empty and the section status names it. Search fields may keep an
  example, rendered italic. Entered values are weight 600.
- **Units inside the field (`FormField`):** A label translated as
  "Wall width (mm)" renders as "Wall width" with "mm" inside the field; the unit
  stays in the accessible name. Pass `unit` for a unit that is not in the label
  (a currency).
- **In-table (`.cell-input`):** Right-aligned and tabular, boxed like any
  other field (see below).
- **Bounded numbers (`.dimension-input`):** A measurement, rate, percentage,
  or price does not need free-text width and should use a compact 112px control;
  tightly scoped controls such as kerf may use 78px. Names, product search,
  project names, and comma-separated lists remain full-width.
- **Tile dimensions on phones:** Surface width / height, tile width / height,
  and joint / perimeter gap remain paired in two columns, including on narrow
  screens. Keep labels, units, and error states readable within each column;
  related measurements should not consume two rows merely because the screen
  is a phone.
- **Tile thickness:** New tile plans start at an editable 10 mm. This is a
  convenient common starting point, not a universal tile specification;
  thickness is saved but does not currently affect the calculation. The field
  stays visible and required, and clearing it blocks calculation.
- **Sheet thickness:** New sheet plans also start at an editable 10 mm, not a
  claim about the stock. A catalogue product's thickness replaces the default;
  an explicitly cleared thickness still blocks planning. Thickness is saved
  but does not currently change the sheet placement calculation.
- **Sheet stock actions:** Separate the add actions from the size rows with
  whitespace. Align the manual add action with Width and the catalogue picker
  with Height; stack them on phones. Once all catalogue sizes are added, show
  a text status in place of the picker. Removing a standard size restores it.
- **Sheet part quantities:** Accept complete whole-number values from 1 to 1000
  per row. Never truncate fractional or partially numeric input. Invalid counts
  block planning and serialization for both calculation and saving; totals count
  only valid rows while the existing row status explains what needs correction.
- **Board part quantities:** Apply the same complete-value rule with the existing
  1–10,000 per-row limit. Counts, length demand, and calculation/save payloads
  must agree; valid whole counts in exponent notation retain their full value.
  Invalid counts block submission and serialization rather than being truncated
  or silently omitted.
- **Required and optional fields:** Every required label carries an ink `*`
  (`.req-mark`, hidden from screen readers, with `aria-required` on the
  control), and the form opens with one "* Required" legend. An optional field
  says "(optional)" in its label (`.opt-mark`). A field with a default is still
  required. An optional field also looks different (`.is-optional`, added by
  `FormField optional` and used on optional table cells): the same
  `--field-line` edge but dashed, on the card colour instead of the recessed
  fill, turning solid on focus. An earlier version drew the dash in `--ink-4`
  and was rejected for low contrast; the edge colour is load-bearing. Use
  `FormField` rather than hand-building the label.
- **Conditional setup code:** Registration's setup code is not unconditionally
  required or optional. Its visible, associated hint states the local/network
  condition; do not infer the server's configured secret or mark this field
  universally optional. Other auth fields and editable Defaults use the shared
  required cues; catalogue creation requires kind/type/dimensions while its
  stock lists, provenance and detail overrides are optional.
- **Fields in tables (`.cell-input`):** the same recessed box and 3:1+ edge as
  any other field, only tighter (32px). An empty required cell stays neutral
  (no amber), like every other empty required field.
- **Checkbox / Radio:** 16px, 1.5px `--field-line` border (the `--ink-4`
  edge was under 3:1), 4px radius (full for radio), filling amber when
  checked.

### Section Cards

`.sec-card` — planner forms use open sections with an unfilled
heading (`.sec-card-head`) and a status on the right (`SectionStatus`):
"2 required fields empty: Name, Manufacturer", "Check the measurements" in
red for a real problem, or "✓ Complete" in `--done` (the built-in green, not a
new colour). The status names what is missing instead of only counting it.
Cards do not clip their content, so an ⓘ near the top can open over the edge.
The disabled primary at the foot of the step repeats the first blocker and
links to it ("Fill in Wall width on Wall D to create the plan. Go to Wall D").

**Shared planner-input statuses.** Board, Sheet, Wallpaper, Model and Tile
input forms use `planner-input` and shared `SectionStatus`; do not replace them
with route-specific text or badge styling. Use inline Archivo 600,
13px/1.45 type without a container:
amber missing-input guidance, green completion, neutral
counts without a checkmark, and revision-red errors. Counts describe available
stock, not verification or completion. `SectionStatus neutral` renders both
Board's lengths count and Sheet's entered-size count. Sheet says **1 sheet size
entered** / **2 sheet sizes entered**, not "available": it counts entered rows,
not supplier availability or the quantity to buy. Labels remain localized
and task-specific; long labels wrap on phones with no clipped text.
The shared amber attention tokens are `--planner-attention`, `-bg` and `-line`:
day `#755015` / `#fff4d9` / `#a5813d`, night
`#f4c36c` / `#332a1b` / `#806535`. These preserve the approved Board palette.
This input-only presentation does not restyle Save or saved-document statuses.

Optional work uses a disclosure with a current-setting summary (board cutting's
"Prices & cost optimisation · No prices · Least waste"), or an optional card
where the task needs persistent context. A card's title is the section's
heading, so the step's `h1` names the tool ("Board cutting"), not the first
card. In a table, required columns carry the `*` and optional ones
"(optional)" in the header; cells never use "Optional" as a placeholder.

Board, Sheet and Model show a catalogue selector only when a regional catalogue
is active. Name the resolved country even for automatic selection. Otherwise,
offer regional standard sizes only inside the open product search, after the
results. Keep the query and focus when a country is chosen; choosing a country
alone never applies dimensions. Model shows one active catalogue selector above
the cutlists (`CatalogueChoice`, with `showCatalogue={false}` on each picker).

**Approved Wallpaper flow — 2026-11-29.** Keep the five-step workflow and use
the full shared workspace for Wallpaper, Room, Plan and Review. Save retains
the shared 620px form, readiness, project-load retry, pending guards, overwrite
confirmation and Open plan completion. Start new walls with empty dimensions;
offer the four-wall example explicitly without changing roll settings or saving.
Returning from Sloped to Rectangle normalizes hidden heights and lower edges;
loading historical records does not. Validate complete numeric prices and reserve
percentages, and keep incomplete Create plan actionable with field-linked focus.
The room editor precedes its context overview in reading and keyboard order.
On phones the five-step rail scrolls locally and reveals the selected step.

Plan leads with purchase facts, a visible Hanging strategy section, then the
selected wall. Show Recommended, Balanced ends, Full-width left and Full-width
right as named choices, with the selected layout's rolls, narrowest strip and
lengthwise cuts. Recalculation keeps the selected wall and comparison state,
locks conflicting actions and commits the strategy only with a successful result.
Failure retains the previous strategy and result. Custom first widths are not
misrepresented as a named strategy.

Room overview, advanced first-strip-width comparison and calculation details
are optional disclosures. Advanced rows explain roll/cut differences relative to
the selected layout in sentence case, show all calculated candidates, and flag
widths below the recommended minimum even when technically feasible. Unsafe
alternatives say Use with warning; do not disguise them as equivalent safe choices.
One purchase table
retains cents and currency. Live Plan and Review offer Enlarge and PNG from the
original wall geometry; inspection IDs are unique and exports retain the current
theme and font. Review keeps the shared document facts and piece drawings, while
its live-only controls do not change saved documents or stored diagrams.

Room overviews fit their SVG canvas to the room's proportions rather than
letterboxing a square room inside a wide thumbnail. Keep the saved-plan overview
up to 400px wide and the printable overview 140mm wide, with readable wall names
and dimensions. Display scaling must not change room measurements or stored data.

On screen, tint strips that need width trimming. Explain the finished width
and any extra overlap at the corner beside the drawing. Distinguish matching
colours that link a single strip across walls from a strip cut to width.
Wall elevations always retain a short ID for every strip. Keep IDs within strips
when they fit; narrow strips get individual leader labels, never a global removal
of labels. Pack dense callouts into separate rows above the width dimension.
The key is an ordered, column-labelled reference of finished widths and heights
or constituent pieces, without repeating an identical strip ID in its own row.
Screen selection, hover and keyboard focus link the strip and key row; print and
PNG retain all IDs and leaders without relying on those interactions. Numbering
describes left-to-right position, not a prescribed hanging start. On phones the
drawing scrolls locally at a readable scale, with a visible scroll hint; the key
fits the viewport. Shared rendering may improve existing saved plans, but their
stored geometry, IDs and original diagrams are never rewritten.

Place strip and piece IDs only in clear paper areas, checking the wall outline,
openings and available height as well as width. Thin bands and crowded regions
use packed leader labels above or below the drawing. Do not overlay explanatory
paragraphs or piece-height captions on the wall. Openings use compact O1/O2
references; names, dimensions and explicit-mm offsets sit in a wrapped detail
key below the drawing. Include that key in the SVG so PNG and print retain it.
Clearances apply to both themes, sloped walls and long user-entered names; never
solve a collision by shrinking critical labels or changing physical geometry.

Recommended wallpaper starts remain the default: full-width first when suitable,
with explanations for narrower alternatives. Explicit full-width-left/right
choices apply to connected runs, as viewed facing the walls; the rightmost full
strip includes any corner overlap. Explain balanced cut strips in plain language.
Retain explicit choices and show narrow-edge/corner warnings rather than silently
substituting a balanced start. Comparisons may override a chosen style, and saved
plans retain their recorded choice.

**Repeated cards (wallpaper walls).** A list of like things — the walls of a
room — is one card each, with a letter badge, the name, a one-line summary
("2400 × 2400 mm · 1 opening") and the status. Only one is open at a time;
opening or adding one closes the others, and a closed card offers "Change".
The open card gets the amber outline as the active state. A relation between
two neighbours (a corner) sits between their cards as a one-line
`.corner-link` that opens on "Change", and opens itself when it needs a
decision. Settings that belong to the whole list (closed room, corner overlap)
get a disclosure after the list. On wide screens a `.room-nav` panel beside
the cards lists every card's status and jumps to it; on a phone it is not
shown, because the closed cards are already the overview.

### The Plan Document

Every plan document is read-only: a summary, an overview and selector when the
module has multiple physical items, its details, and module-specific extras.
Where the workflow has a document Review step (wallpaper), Review and saved pages
share the document formatter. Other planners may use task-specific live result
controls rather than pretend to be identical saved documents. Shared facts must
keep the same meaning. Print follows the document's information order. Editing
is an explicit route back to the planner, never an inline saved-result mutation.

Board profiles are labelled **Board thickness × width**; tile dimensions are
**Tile size**, never Sheet size. Wallpaper summaries include actual repeat and
matching values, and costs retain cents and known currency. Live Review, Print
and Save pass the same pricing context. Historical missing currency is stated
as unrecorded, never inferred from today's Defaults.

Saved board/sheet diagrams expose **View the full diagram** through shared
`DiagramInspection` and `Modal`: original SVG/PNG bytes, intrinsic-size image
and a bounded, keyboard-scrollable region. Inspecting never enters Modify or
regenerates an image; Escape returns to its trigger. Tables remain accessible
outside the overlay. Live sheet **Download all sheets** always exports the
combined returned asset, independently of the selected on-screen sheet.

Model board grouping keeps length totals for comparison and separate named
source rows for handoff. `boardPartsForGroup` feeds both standalone and batch
paths. Equal lengths from distinct named components retain their own names and
counts; missing names remain blank. Never assign the first component's name to
unrelated rows. Legacy unnamed length maps still load.

Saved board, sheet, tile, and wallpaper routes expose only the current route's
document, title, Print, and Modify actions. Changing the plan ID retires the
previous document immediately and shows the existing loading state; missing
state is reset for the new request. Obsolete success/failure responses cannot
replace the current document or its loading/missing state, including A→B→A
navigation. This guards response eligibility, not network cancellation.

A board plan's document and printout include **Parts to cut** (name, length,
and quantity) before the cutting diagram. This is distinct from the project
shopping list: the former is the job's cut specification, while the latter
aggregates raw stock to buy.

For boards prepared from larger stock, show one preparation section after
the summary in the live plan, saved document and printout. Pair the end view
with the board count and finished targets. Only show operations for dimensions
that change. Label reductions as totals across the faces or edges; leave the
order, number of passes and distribution to the woodworker.

Board diagram cells prioritise the cut length, with a part name only when it
also fits. A cut schedule is included in the image only when a piece is too
narrow to label. The live diagram downloads as PNG. The live "What to buy"
table uses the available width; material and profile are identified once above
the result, not repeated on every purchase row.

**Approved Board result — 2026-11-28:** five solver facts → cutting diagram →
one purchase/cost section → existing save navigation. Keep the summary's shared
label/value language; boards to buy gets modest emphasis (26px versus 20px),
not a giant hero metric. Phone facts use aligned label/value rows at 24px/16px;
result section titles use 17px, supporting fact labels 13px and table headers
12px. These are intentional result-specific roles, not a new global type ramp.
The diagram
has one toolbar with matching solid-secondary enlarge and PNG actions, and one
factual caption instead of repeated scale/click instructions. The complete
diagram fits the phone width; do not crop or force panning in the default view.
Intrinsic-size panning belongs in enlargement.

Prices add columns and one currency-qualified total to the same purchase table.
Add/change prices returns to the existing input-pricing disclosure and focuses
the correction there. Optional cost details retain offcut value, cost per useful
metre, strategy and before/now comparison; never add another shopping table or
repeat the total as another dashboard. Keep prices/currency readable at 320px.

The optional **Show cuts as text** disclosure contains board-by-board lengths
in order and full named source rows where present. Names never replace lengths,
shrink to fit or overflow cells. The solver returns lengths, not source-row IDs:
ambiguous equal-length source names stay in the text list rather than being
assigned arbitrarily to diagram pieces. A name below a length uses regular
Archivo; the length stays bold. New diagrams use tighter outer margins, grouped
numbers, lowercase mm, measured offcuts above each board's right end, and red
kerf-centre hairline annotations. Separate the offcut label for very short stock
when the headers cannot share a line. These annotations do not change physical
kerf or placement. Preserve the same scale, muted part colours and offcut hatch.
Tiny unlabelled cuts retain a wrapped standalone SVG schedule. Live, enlarged
and PNG images share localized semantic labels and embedded self-hosted Archivo
400/700 faces; user names are never translated. Existing saved image bytes and
saved-document/save-form layouts are not migrated or redesigned.

**Approved Tile result — 2026-11-29:** use the Board/Sheet full-width alignment,
palette, Archivo, restrained facts, 17px section hierarchy and paired
solid-secondary Enlarge/PNG toolbar. No giant orange purchase figure. Tile's
five facts are tiles to buy, full pieces, all cut pieces (cut plus notched),
reused offcuts and **Surface covered**. The solver's efficiency is covered area
divided by net surface area, not utilization of purchased tiles.

Keep previous/select/next candidate navigation visible. **Compare layouts**
starts closed on every viewport and exposes ranked rows with thumbnails,
purchase-with-allowance, narrowest cut, coverage, distinct sizes, slivers and
opposite-edge differences. Selection does not close comparison. Explicit
**Recommended** belongs to the solver's recommended index, independently of the
selected candidate; keep alternative numbers distinct. Diagonal symmetry is
**Not evaluated**: its scoring zeros must not imply perfect symmetry.

Selected sliver warnings stay visible before the complete, fitted diagram;
routine notch guidance is neutral. Preserve unfamiliar solver warnings.
The cut list follows in ordinary page flow, with letters/colours, two-way
highlighting, original cut templates and Show in cut list focus. No independently
scrolling diagram/list split or default phone panning. Enlargement inspects the
original returned asset. PNG exports that same selected original asset locally.
Notched pieces retain their cut letters wherever a complete label fits on kept
material outside openings, including in fresh enlarged/exported diagrams.
Decorative notch hatching must not intercept diagram hover, focus or cut actions.
Tiny retained areas still use the cut list/templates rather than overlapping text.

Edge details retain separate axis widths or diagonal span, symmetry, sliver and
opening counts. Disclosed calculation details preserve needed-before-allowance,
cut/notch breakdown, offsets, rotation, reuse and guard settings. A single
purchase section shows quantity and the rounded allowance; optional price columns
add one currency-qualified total and VAT basis. Add/change prices returns to the
existing Surface pricing disclosure and focuses its field without recalculating.
Comparison values and purchase quantities serve different tasks; do not add a
second dashboard. Preserve solver ranking, geometry, save payloads and stored
diagrams. Live-only cut-list and legend refinements do not restyle saved documents;
Surface/input and Save remain outside this result redesign.

Do not repeat a comparison/answer metric as a second dashboard.
The sheet answer pairs its count with **Sheets to buy**
and shows utilization once in its facts. Repeating a quantity in a stock total
or physical sheet selector serves a different task and is intentional, not
another hero.

**The Measurement Comes First Rule.** A part description must never replace
its actual cut length. Show the length first, preserve decimal precision, and
add a description only if it fits without obscuring the measurement. If a
piece is too small for its length, a standalone diagram must retain a readable
fallback schedule: removing redundant text must never remove a required cut.

Live sheet results, saved sheet documents, and generated sheet Print instructions
preserve decimal dimensions and coordinates through the shared measurement
formatter, following the existing board-results number format. Saved summaries
also retain stock thickness and dimensions; diagram descriptions retain the
returned sheet dimensions. A semicolon separates x and y so decimal commas
cannot be mistaken for coordinate separators. Existing stored diagram images
are not regenerated by these presentation fixes.

Saved board documents and generated board Print instructions use that same
formatter for stock profiles, stock lengths, required-part lengths, and cut
schedules. Board selection must not change measurement precision. Named rows
and legacy length-to-quantity records follow the same display rule; stored
measurements and diagram images are left untouched.

`components/plan/PlanPageShell` owns the saved-plan loading states, back link,
title, and Print / Modify actions. `PlanSummary` renders the common labelled
summary list. On phones, its facts form one bordered list with labels on the
left, values on the right, and hairline row dividers; print keeps its own
layout. Do not force a common selector: the wallpaper wall picker is
synchronised to the room drawing while the sheet selector is an image overview.

**Approved Sheet live plan — 2026-11-29:** follow Board's restrained facts →
diagram → one purchase/cost section → save handoff. Identify material, actual
thickness and supplied details beneath the title, once rather than on every
purchase row. Show sheets to buy, purchased area, unused area and utilization;
do not invent a reusable-offcut or kerf-loss breakdown. Calculation details
retain the applied objective, packing algorithm, kerf and rotation permission,
and explain that unused area includes kerf loss.

The diagram toolbar pairs Enlarge with All sheets · PNG. Select physical sheets
by their actual dimensions and utilization, retaining their part count. Fit the
complete drawing on phones; intrinsic-size inspection is inside the shared
dialog. Use warm paper, ink outlines, stable muted part colours, hatched unused
area and red kerf-centre annotations. Print dimensions before names; rotate a
label when needed without rotating the physical sheet, and keep tiny pieces in
a wrapped, standalone dimension/name schedule. Exact placement text retains
source names, dimensions, coordinates and 90° state before the purchase section.

Live Sheet artwork is generated from returned geometry only, not another solve.
Live and saved inline drawings show the long edge horizontally with a
colour-matched key. Hover or select a part to find all its copies. The
enlarged view retains the original axes. Generated exports embed the
self-hosted Archivo 400/700 faces as Board. The combined export uses one scale,
includes every sheet regardless of selection, and retains the material identity,
details and actual dimensions. Add/change prices returns to the existing input
disclosure and focuses a price. Per-format prices remain attached to the actual
purchased sizes; incomplete purchase prices never produce a total. This bounded
live-result design preserves backend diagrams, saved-image bytes, print
layouts and persistence behavior.

### Tile Diagrams and Cut Lists

The full-width diagram precedes the cut list. The list uses proportional,
colour-matched shape swatches, intact measurements, quantities and a quiet
**View cut** action. Avoid repeating a cut type or edge measurements in the
row when the template already gives the details. Older plans without a
template retain a description instead. On phones, rows stack their facts
without breaking a measurement across lines.

Cut templates keep the piece colour from the layout. Use opaque grey hatching
for waste, orange for the saw path and thin neutral guides with ink measurements
in millimetres. Keep the drawing on white in both themes for consistent print
and screen contrast. Pair it with a localized keep, waste and cut-line key.
On small screens, offer full-size inspection of the original template.

Hovering or focusing a row subtly highlights it and its matching pieces;
hovering a piece highlights the matching row without moving the page. A
pointer-adjacent preview shows the cut's size and quantity even if its row is
off-screen. Selecting a cut opens its template, which can navigate to the
matching row and keep it highlighted. A full tile explains that no cut is
needed and has no cut action. When an older diagram cannot be matched safely
to its tiles, leave the cut-list actions available rather than guessing.

**Rejected experiment:** A side-by-side diagram and independently scrolling
cut list kept both in view, but made the diagram too small, broke measurements
across lines, and introduced nested scrolling. Do not reintroduce that layout
to solve an off-screen hover state. The current interaction does not promise
that both the hovered piece and its highlighted row are simultaneously visible.

Tile diagrams show centred cut letters only when they fit inside the piece.
They omit repeated dimensions and labels on notched pieces; the cut list and
templates carry those details. Dense or diagonal diagrams must not let labels
overlap or cross tile edges.

A perimeter gap above 0 mm is uncovered surface, never plain margin: hatch
only the sides that have a gap, give each of those a dashed inner edge, label
each side with its width ("Perimeter gap 190 mm", using the surface kind's
label; left and right read vertically) when the band is tall enough, or once
on top when all four are equal, add a legend entry, and repeat it beside the
joint in the header line. No gap, no marking.

The gap starts as one width for every side. Once it is above 0 mm, side
tick boxes (top, right, bottom, left, as drawn) appear under it; **Different
width per side** swaps the single field for four required width fields and
**Same width on every side** returns, carrying the current values across both
ways.

The live tile diagram puts the surface dimensions and matching secondary
enlarge / PNG actions above the drawing, with a legible HTML legend below it.
Its on-screen SVG is cropped to the surface; the downloadable image retains
its own caption and legend. The exported image uses a title (the saved plan
name when available) and a separate surface-size line, not a run-on ranking
summary. Saved diagrams are stored images: changes to diagram generation do
not retroactively redraw existing plans.

Fresh tile calculations localize semantic candidate names and recognized generated
SVG annotations through `tileLocalization`; switching locale re-renders from the
original response. The same localized current image feeds live, enlarged, PNG
export and new saves. Template measurements/letters are locale-neutral and their
HTML instructions translate normally. User plan/opening names and geometry are
never translated. Saved images remain immutable language snapshots, including
older English legends; the surrounding saved-page controls follow the current
locale without claiming the stored image was regenerated.
New saves include a `layout_result.diagram_labels` snapshot so the shared
backend/Lite saved-SVG redraw uses the same translated annotations. API callers
that omit it keep the English rendering default.

### Wall Picker

`WallPicker` is a segmented radio group for the walls in a wallpaper plan. Its
selected tab has an amber fill and a letter badge, and it stays synchronized
with the selected amber wall in `RoomOverview`; either control may change the
selection. It is not a substitute for view tabs: project views remain
`.project-view-tab` controls.

### Projects and saved plans

Use the shared 1032px content measure, open rows and fine rules. Each project
shows up to two saved drawings from different planners in a 198px strip,
its name, tools, plan count and date. A separate disclosure reveals direct
links to the plans and shopping list. Keep unfiled plans directly accessible.
On phones stack the preview and name, keeping the disclosure in reach.

Project views use the same underlined controls as Settings. Preserve a direct
URL for Shopping list and Cut diagrams. Show saved illustrations at reading
size in Cut diagrams and reuse the planners' inspection dialog.

A plan row has one primary action, **Open plan**, then **Print**. Modify,
download, move, and delete actions live under `⋯` so the row stays scannable.
Multi-select controls appear only when a project contains more than one plan.
Keep the plan list directly reachable on phones. Group paper size and bulk
actions under **Print / export**, and keep deletion in project management.
Text-only schedules are printable; an image is optional. Cut tables must wrap
long names and keep the dimensions and quantities visible on paper.

### Project Shopping List

Show the full shopping list below the plans on Overview and on its own view.
Use one ruled material sheet with a paper heading band, strong stock names and a
quietly tinted **To buy** column that makes the actionable purchase quantity
the visual anchor. Pair each stock sketch with a disclosure listing the source
plans and their contributions before reserve. Link by plan ID, never by name.
Stack labelled cells on phones. It remains a semantic table so
stock, size, quantity, optional unit price, and cost stay easy to scan and
export. **Needed** is secondary context in that cell, not another competing
purchase column. The visible explanation states the configured board/sheet
reserve, rounded up per combined size; tile/wallpaper retain their saved
allowance without adding it twice. Print/CSV expose the same two counts plus
source-plan provenance. Unpriced rows are deliberately quiet;
the subtotal and note explain
when the visible cost is incomplete.

Tile purchase aggregation includes known thickness as well as material, width,
and height; use stored measurements, never rounded labels, as identity. Unknown
thickness must not inherit a known thickness by merging. Identical tile rows
still aggregate under the existing pricing rules and retain the planner's
purchase quantity without applying the project spare allowance a second time.
The screen, CSV, and generated shopping Print use the same purchase rows.
Retain fractional measurements from existing plans across the shopping list,
CSV, printed schedules, and wallpaper cutting instructions.

Wallpaper purchases include each known product code in structured identity,
alongside the existing name, manufacturer, and roll dimensions. Shopping labels
show the name, manufacturer, and code when present so distinct purchases remain
identifiable on screen, in CSV, and in generated Print. Missing codes must not
inherit known ones; identical coded products retain existing pricing and
reserve behavior. Codes are preserved as stored, not inferred or case-folded.
Known repeat, match, roll offset, and batch reference also participate in purchase
identity and are visible in the shared screen/CSV/Print label. Missing metadata
does not inherit known values by merging. Identical metadata still aggregates
without a second reserve allowance.

### The Step Rail

`.plan-steps` is a compact sticky sequence of natural-width labels separated
by chevrons. Use a check for previous steps, a number for current and later
steps, and amber for the current label. Expose summaries and locked-step
guidance in accessible names and tooltips. Keep the active step in view
when the rail scrolls horizontally. Reachable steps are buttons; locked
steps stay disabled.

### Blocked Actions and Recovery

Language, day/night edition, and Lite-notice dismissal are optional browser
preferences. Denied storage getters, reads, or writes must not blank the app.
Language falls back to a supported browser language, then English; switching
still updates the active language and document language. Only a saved boolean
`true` enables the night edition; malformed values use the day edition. When
storage is unreadable, keep the current document's theme across navigation.
Lite-notice dismissal still works in the current view if it cannot be remembered.
These fallbacks do not imply that saved work is available, persistent, or
backed up.

Self-hosted sign-in storage is not an optional preference: an unreadable token
must not be treated as a missing token or trigger token deletion. Finish loading
with an explicit storage-specific alert and a reload recovery action; do not
offer sign-in/setup or expose protected routes while identity is unknown.
This alert has its own translated heading, not the generated "Note" prefix.
Public content and language/theme controls remain available. A failed logout
must not claim success if token removal failed. This does not change credential
storage policy, IndexedDB behavior, or introduce an ephemeral work-store fallback.

A temporary identity-check failure keeps the session token and offers retry.
Board, Sheet, and Wallpaper Modify wait for the requested job and distinguish
a missing plan from a failed read. Board and Sheet Load only report an empty
library after a successful read. Board preferences initialize untouched drafts;
saved quotes keep their currency, and Save uses the stock and kerf calculated.
Lite opens the launcher without starting the calculation engine.

Optional catalogue/release caches and last-project preferences must not turn a
successful fetch, save, or move into an apparent failure when their write fails.
Model handoff is different: a failed transfer write keeps the source model and
offers an explicit retry instruction without navigating. A failed destination
read leaves a visible recovery message rather than crashing the planner.

Saved-plan failures distinguish confirmed not-found from inaccessible or
temporarily unavailable data and offer an in-place retry. Unknown collections
must not render a known-empty library. Failed renames/settings edits retain the
draft, block duplicate pending commits, and permit retry or cancellation.
Unknown routes and failed route rendering retain navigation and honest
reload/home recovery; reloading may discard unsaved input.
Recovery resets on navigation after a failure without remounting healthy pages:
consuming an edit/import query or following a fragment must preserve loaded work.
Wallpaper saves announce their pending state and lock the save fields and step
navigation until completion. Failures retain the draft for retry. Leaving the
planner retires completion handling and prevents an unsent plan write after
project creation; it cannot cancel a write already sent. A secondary wallpaper-
library failure must not imply that the completed plan save failed.
Skipped model geometry retains its part name and a localized explanation for
known reasons, with a safe correction hint for unrecognized reasons. Show them
as one collapsed `Disclosure` line ("N parts were left out"), below the parts
lineup once cutlists are found, never as an alert box above the content. Keep
these diagnostics available even when no usable cutlists remain; replacing or
removing the source file clears them. A geometry warning alone does not prove
that an assembly container was intended as a physical part.

Registration and password reset explain the server's actual policy: at least
eight Unicode characters, ASCII uppercase/lowercase, a digit and a special
character, with a maximum of 72 UTF-8 bytes. Reset uses a password field with
retry/cancel, never a plain-text browser prompt. Login is not subjected to
new-password validation.

Lite backup import reports success only after all imported record writes commit
in one transaction across the affected stores. A failed or aborted import must
leave both existing records and unrelated work unchanged; successful individual
write requests are not evidence of a committed restore. This atomic-write rule
does not replace record validation or explicit conflict/replacement confirmation.
Before writing, imports reject unsupported formats, duplicate IDs within a store,
invalid saved-record shapes, and missing project-group references in the merged
library. Validation preserves the original supported metadata rather than
normalizing it or re-solving plans. Rejection leaves storage unchanged and tells
the user to keep the original file and try another backup.

Choosing an import file prepares a read-only inline review in the existing backup
panel; it never writes immediately. Show additions/replacements for each affected
record type, with expandable record names, IDs, and current replacement names.
Matching IDs count as replacements even when their contents are identical,
including Defaults and catalogue entries. Require an unchecked-by-default explicit
replacement approval before enabling the destructive restore action.

Changing the file, cancelling, leaving the panel, or a failed/stale restore
retires the current UI approval. Pending obsolete file reads/previews cannot
restore eligibility or feedback. A restore is single-use and locks its actions
until commit/rollback; cancellation is available before, not during, that write.
Reread the selected file before handing off the write; changed or unreadable
contents cannot be restored using the previous preview.
Empty backups remain read-only. Move keyboard focus to the ready review heading
and back to Import after cancellation or a completed restore attempt.

Preview owns an immutable copy of the validated file and a consistent snapshot
of affected IDs plus referenced retained groups. The write transaction rechecks
those records before enqueueing any writes, including absent IDs that might have
become replacements. A relevant mismatch aborts without writes and requires a
fresh preview and new approval. Unrelated record changes do not invalidate it.
Backup maintenance stays below the dashboard's project content behind a
collapsed-by-default **Backup** button disclosure, not a competing full-width
card. Export history, transfer controls, storage details, and persistence requests
are disclosed inline. Backup reminders, unprotected/unknown storage warnings,
persistence refusals, and action feedback stay visible even while collapsed.
The native button exposes expanded state and its controlled content; hidden
controls are not keyboard stops. Collapsing cancels an uncommitted review and
retires its approval, with focus on Backup. Disable collapse during a restore
write; normal cancellation/completion still returns focus to Import.
After a successful restore commit, invalidate catalogue caches and notify mounted
project/Defaults/catalogue views to reload their stored data. Failure/rollback
does not emit a success notification. Keep the backup disclosure mounted so its
feedback and focus recovery survive. This is same-document refresh, not a promise
of automatic cross-tab synchronization or crash durability.

**Settings page (`/settings`).** The dashboard is projects only; there is no
My projects / Defaults tab row. The rarely changed things live on Settings: the
Defaults form first, then the product catalogue editor for whoever may edit it
(Lite's user, a single-user owner, or an instance admin). Other users pick only
the catalogue country, inside Defaults. Accounts reach Settings from the account
menu; Lite and single-user mode use a gear icon beside Help, which replaces the
old catalogue book icon. `/admin` is user management on a multi-user instance
only; single-user `/admin` and Lite `/catalogue` redirect to Settings. The Lite
Backup panel stays on the dashboard with the projects it protects.

Defaults are editable and saveable only after a successful read for the current
user. A pending read shows the existing loader; a failed read shows the load error
and a localized Retry action, not an editable fallback form. Retry never writes
preferences. Failed saves retain the loaded draft for correction or retry.
Changing user retires the previous draft/actions; obsolete load/save completions
cannot change current eligibility, feedback, language, or catalogue choice.
Save also rejects direct submissions while settings are unknown or a save is
pending. This protects response eligibility, not already-sent request cancellation;
there is no implicit reset-to-defaults behavior.

The admin catalogue's resolved country owns its rows, vocabulary, edit/add drafts,
suggestion panels, and delete/revert confirmations. Changing that country retires
those together and shows the existing loader, while keeping the country selector
available. Search and filter choices persist. Rows and mutations become available
only after the matching list and vocabulary load. Requests and mutations capture
their country; obsolete load/mutation successes and failures cannot replace
current data, close a new country's form, or end its pending state. Already-sent
mutations may finish in their original country; this is not network cancellation.

**Approved Administration refinement — 2026-11-29:** keep administration a small
full-width task workspace, not an analytics dashboard. One Administration heading
and short instance-scoped introduction precede user management.
Single-user instances retain catalogue management without account controls.
Users has an unboxed, compact user/active/admin summary, not a metric-card grid.
Keep one **Manage access** action per user; the inline panel owns role, activation,
password reset and confirmed deletion. Mark the current account **You** and
explain its protected actions in text. Successful changes announce the affected
account. Refresh and mutations retain loaded rows and focus rather than replacing
the workspace with a spinner; pending actions cannot overlap.

Catalogue uses an aligned country/search/filter toolbar, resolved-country text,
and one primary **Add product** action. Keep Edit visible; Hide/Restore,
Delete/Revert and Suggest are secondary **More actions** disclosures using ordinary
buttons, Escape and outside-focus dismissal. Editors are titled inline sections,
with compact measurement controls, grouped stock fields and disclosed Sources
and notes. Focus the editor/correction and return to its trigger on cancellation.
Retain country ownership, original payloads, validation and destructive
confirmations. Lite copy must say changes stay in this browser, not an instance.

Below 800px, admin tables become stacked, labelled rows with visible actions,
not horizontally clipped tables. User plan counts and creation date remain
available inside Manage access on small screens. Preserve all supported themes
and locales; avoid charts, decorative statistics and an additional sidebar.

A disabled primary action must state the requirement that blocks it at the point
of action and provide a direct route to fix it. In board cutting, no required
parts shows a status beside the Required parts heading and a “Go to required
parts” link beside the disabled plan action; the link scrolls to and focuses the
heading. Do not rely on off-screen validation or a vague “fix highlighted rows”
message.

Correction links in board, sheet, tile, and model batch settings focus the first
invalid field in DOM order, then an empty required field, never an unrelated
empty optional field. Their scroll respects reduced motion. Edited invalid tile
openings expose field-specific feedback before a calculation attempt; untouched
empty openings stay neutral. Shared field feedback associates only the faulty
control with its error and clears that association after correction.
Committed Lite restores also refresh mounted product-picker suggestions without
rewriting selected product snapshots or current planner inputs.

### Folds

`.fold` — an advanced option, closed by default, opened by one full-width row:
a rotating chevron, the title, and a hint that states the current setting rather
than restating the title. Used for cost analysis, packing strategy, exact
placements, and the working-limits reference — never for a physical fact the
user should be checking (see The Check-It-Before-You-Cut Rule).

### Info Tips

`InfoTip` / `.info-tip` — a 24px control beside a label that reveals a compact
explanation on hover, keyboard focus, **and** tap/click. It opens downward,
because these sit near the top of a step where an upward bubble would cover the
heading it is explaining. It is progressive disclosure: optional explanation
lives here, while units, constraints, validation, and other error-preventing
guidance stay inline.

### Navigation

**Accessible interaction contract (2026-11-27).** `CatalogPage` owns exactly one
`main#main-content` and a visible-on-focus skip link; saved-plan shells must not
nest another main. Projects, Settings and administration retain meaningful h1
headings, including project rename mode. Route titles are localized and identify
the current tool or supplied saved/loading/error state, never an obsolete plan.

Genuine pathname transitions focus the destination heading (or main while no
heading is available) without scrolling it into view. New routes scroll
immediately to the page top, keeping the global menu and step rail in their
initial positions rather than moving them under the next pointer activation.
Non-interactive destination headings do not draw a focus box; keyboard focus
indicators remain on links, buttons and fields. POP navigation does not force
scroll. Query consumption
must preserve working context. Help hashes focus their section heading and expose
`aria-current="location"`. `PlanSteps` reveals/focuses the new heading only when
the step changes, not during same-step repricing. Destination scrolling respects
reduced motion.

`Modal` owns focus entry, forward/backward containment, Escape/backdrop dismissal,
background isolation and trigger recovery for confirmation, authentication,
saved-plan loading and diagram/template overlays. Existing sheet styling and
bounded internal scrolling remain. First-run setup can be cancelled to return to
the page; cancellation never bypasses protected-route setup requirements.
An explicit destination such as Show in cut list takes precedence over trigger
recovery after the overlay has released background isolation.

Board/admin selectors use ordinary selected buttons (`aria-pressed`), not tab
roles. Plan actions and nested Move destinations are disclosures with normal
Tab/Enter buttons, expanded/control associations and nearest-trigger Escape
recovery, not application menus. Keep working sheet buttons and wall radios.
Model file-input keyboard focus is reflected on its visible label. Meaningful
warnings use theme-aware semantic colors; enabled catalogue rows are never faded
through ancestor opacity. Field errors describe only affected controls; related
opening fields may share one explanation without repeating live alerts.

- **Style:** `.app-nav` — one sticky full-width surface, wordmark left,
  16px/600 near-white links in the charcoal edition, account/language and a
  neutral theme button right. Only the five tools are text links: 20px
  apart and 24px clear of the wordmark. The controls read left to right as
  language, then one unbroken run of 44px square buttons 12px apart: utility
  destinations (Help, Admin, Catalogue), projects/account, theme. Never put
  the language select between square buttons. Utility buttons keep their
  text label as the accessible name and a `title`; the current one gets an
  accent border instead of the underline. The wordmark is 22px with a 30px
  symbol. Tool labels should be one word where the language allows
  (Norwegian Bordkapping/Platekapping, Swedish Brädkapning/Skivkapning).
  The wordmark text uses `--accent` (night orange `#ff7a18`, day amber
  `#a34f18`) to distinguish the brand from menu labels; retain the symbol's
  existing artwork. This user-approved brand use does not license orange prose.
  The current route's link gets a 2px accent underline. Keep its divider
  inset to the shared page grid, not full viewport width.
- **Approved single-row refinement (2026-11-27):** The user selected
  **A — Single row** after rejecting the sparse, forced two-row signed-in
  implementation. Above 1100px, keep tool links (including Admin) on the
  branding/control row, at the existing 80px header height. Do not shrink
  typography or widen the shared container to fit an email address.
- **Tool-link hover:** Fine pointers reveal a 2px orange underline from left to
  right and lift only the text 1px. Enter over 180ms and return over 120ms using
  `cubic-bezier(.16,1,.3,1)`; do not move the hit target, underline or neighboring
  links. The current-page underline/text remain stationary. Keyboard focus
  retains its outline and reveals the line without requiring hover. Reduced
  motion keeps instant underline/focus feedback with no lift or transition.
  No bounce, glow, idle motion or animation dependency.
- **Wordmark hover:** The home link's symbol tilts -6° and rises 1px, using
  the same 180ms entry / 120ms return and easing as tool links. The orange
  text stays stationary: the user explicitly rejected its rightward movement.
  Transform only the symbol; the link, alignment grid and neighboring controls
  never move. Fine-pointer hover only; reduced motion
  disables all transforms/transitions. Keyboard focus has a 3px accent outline.
- **Labels match content 1:1.** Each nav link names exactly the tool its
  matching homepage card names. The model route accepts STL and STEP;
  do not invent separate upload destinations.
- **Narrow screens:** At 1100px and below, a labelled 44px menu button
  discloses tool links in two columns, then language left and the utility and
  projects/account buttons right.
  Keep logo, theme and menu controls visible when collapsed. The disclosure
  uses `aria-expanded` and `aria-controls`, not application-menu roles;
  closed content is removed from keyboard navigation. Escape closes and
  restores trigger focus. Following a route closes it; crossing the desktop
  breakpoint resets it and recovers focus if a desktop link becomes hidden.
  The panel is in document flow, not a modal or floating overlay.
- **Account:** A 44px account-icon button opens an ordinary disclosure containing
  the full wrapping email, **My projects** and **Settings** links and a
  **Sign out** button. Its
  localized accessible name/title includes the email. Closed actions are absent
  from the tab order; Enter/Space opens it, Tab follows normal link/button order,
  Escape closes it and returns focus to its trigger. Outside clicks, focus leaving,
  navigation and crossing the compact breakpoint dismiss it. Escape closes this
  nearest disclosure before the expanded mobile navigation. Opening/closing the
  mobile menu also dismisses account actions. The dropdown opens inward from the
  right, on desktop and in the mobile menu; long emails must not widen it. A
  current dashboard uses the account button's orange boundary.
  Lite and single-user mode retain a direct, localized **My projects** folder-icon
  link instead of inventing account actions, and a gear-icon **Settings** link
  beside Help. Only explicit recovery-status text
  may move tools to a second desktop row to keep the explanation readable.
- **Modal header (`.masthead`):** A quieter, separate pattern reused only
  for the Load sheet — plate-paper background, plain title,
  an underlined text "Close" instead of a colored chip.

### Tables

`.cat-table` is a plain hairline-row table: 11px uppercase headers, 1px row
dividers, first column left-aligned as the row key, other columns
right-aligned and tabular. `.is-sum` promotes a row to a 1.5px ink top rule
and weight 800. `.cell-in-plan` fills a used cell with `--accent-bg` and
amber text — no more "bleeding ink" box-shadow trick, just a flat fill.

### The Answer

`.plan-answer` opens the plan step. Sheet and tile plans use an amber
display-scale answer with supporting facts beside it; the board plan instead
uses one consistent row of label-over-value pairs for its board count and
supporting figures (`material bought`, `offcut`, `blade takes`, `efficiency`,
`cost`). Neither treatment uses a grid of separate stat cards.
Only figures the API actually returns are printed, each conditional on its
value being present; the UI derives no number of its own.

`.answer-field` (the bordered figure card) is the older form of the same idea
and is no longer used by either optimizer.

When a diagram already labels the cut sequence, do not repeat it in a separate
text cut-order panel. Keep complementary information, such as the stock to buy,
but make the diagram the single source for the sequence.

### The Homepage Illustration

`.hp-visual` — one animated isometric illustration
(`src/assets/partsible-hero-animated.svg`, transparent, cropped to the
drawing at 895×490) of the
materials the tools plan: a plywood sheet, oak boards with a hatched
offcut, a tile grid with its amber start tile, wallpaper strips off a roll,
and the cutting plan between them. No card, border, or caption; its slightly
smaller desktop composition is right-aligned in the right-hand grid column.
It is
decorative (`aria-hidden`); the headline and tool cards carry the meaning.

**Intentional exception:** the hero and planner drawings use material
colours (oak, birch, tile cream, sage) and drawn amber marks.
These belong to the picture, so they do
not count against the One Accent Rule or the colour palette. Keep any
replacement illustration honest about what the tools do: organic materials
are fine, but cuts are straight and parts rectangular.

The SVG carries its own one-time animation: an amber blade sweeps left to
right, hiding the uncut stock and leaving each material cut into its plan
(about 2.5s). It is inlined, not loaded as an `<img>`, because an SVG image
does not see the page's `prefers-reduced-motion`; inlined, its own rule shows
the finished plans at once. The page only mounts it when it first scrolls
into view, so the sweep is seen on a phone too, where the illustration sits
below the cards; the box keeps its aspect ratio until then, so nothing
shifts.

### The Logo

The mark is a 3 by 3 grid of rounded parts in dark green-grey (`#4c5951`),
with the last two pieces in burnt orange (`#d87328`): the offcuts. In the
interface use the flat symbol (`public/partsible-symbol-flat.svg`) on the
light theme and the dark symbol (`public/partsible-symbol-dark.svg`, parts
`#e9e6da`) on the dark theme, switched with the same `isDark` check as the
rest of the theme. The wordmark is lower case ("partsible") in the lockups
and "Partsible" in prose. Keep clear space of at least one part around the
mark. Do not recolour the orange pieces, add gradients to the interface
versions, or redraw the grid. The gradient master and the lockups live in
`docs/assets/brand/` for the README and the docs.

### Footer and Support Link

The self-hosted homepage keeps a plain "Buy me a coffee" footer link.
Lite shows a cup and the same label in the accent colour. At 1200 × 540px
and above, the footer link becomes a fixed right-side tab outside the planner.
On smaller screens the label stays in the footer. When the navigation is
compact and the footer scrolls away, repeat the link beside the theme control.
Below 500px use just the cup there with a localised accessible name.
Hide Lite support links in print. Keep support out of forms, result actions
and popups. Open `https://ko-fi.com/nordstad` in a new tab with
`rel="noopener noreferrer"`. No analytics event, widget or external asset:
Ko-fi receives a request only when the user follows the link.

The Lite shell places its footer at the bottom on short pages. Only the footer
may stick, and only on roomy viewports (at least 700px wide and 720px high);
the quiet dismissible notice stays in normal flow. Narrow/short screens and
print keep both in flow so chrome does not take over the workspace. Focused
content must remain reachable above sticky chrome; test browser zoom as well
as CSS viewport sizes. Homepage footer destinations wrap rather than overflow.

### Notices

- **Errata (`.alert-danger`):** Revision-tint field, revision border, an
  "Note" label instead of the previous "Errata" — plainer register.
- **Note (`.alert-note`):** Amber-tint field, hairline border — an aside,
  not an alarm.
- **Inserted sheet (`.cat-overlay` / `.cat-sheet`):** A 50%-ink scrim behind
  a rounded, card-colored sheet — this system's modal.

### Day / Night Control

A neutral 44×44px button, 8px radius, `--header-control` background and
`--field-line` border. A drawn sun in night mode offers the day edition;
a drawn moon in day mode offers the night edition. Its localized accessible
name/title names that action, and `aria-pressed` reflects whether night is on.
Keep the existing stored preference and day default. Do not restore the
solid orange switch: it competed with the navigation and primary actions.

## Do's and Don'ts

### Do

- **Do** reserve amber for the primary action, active state, focus and a
  consequential figure; do not let decorative accents compete.
- **Do** keep every card, input, and control on the radius ladder (4 → 6 →
  8–10 → 12 → 16 → full) rather than inventing an in-between value.
- **Do** hold every label and caption to an 11px floor (12px for
  sentence-case captions like `.synthetic`/`.folio`).
- **Do** give card titles real, sequential heading levels — never skip from
  `h1` straight to `h3` because a card "feels" like a small heading.
- **Do** name a nav link after exactly the tool its matching card names; a
  combined label that hides two different destinations is a bug.
- **Do** print only real, fixed, or API-returned figures as proof. A
  homepage demo is labeled as a fixed example, never presented as live or
  inflated into a round number.
- **Do** reference roles through the CSS custom properties (`var(--ink-3)`,
  `var(--accent)`) so both editions stay one system.

### Don't

- **Don't** introduce a fifth color, or let revision red and the accent
  amber sit close enough in hue to be confused in a small mark.
- **Don't** duplicate global navigation alongside `.app-nav`; keep purposeful
  local wayfinding and recovery.
- **Don't** reintroduce a catalog reference number (folio code, "Section N,"
  "Fig. N.NN") anywhere in copy; a plain sequential index (`01`, `02`…) is
  fine, a fake document citation is not.
- **Don't** put a second step's controls on screen beside the current one, or
  return an optimizer page to a single spread of every input at once. That is
  the specific thing the step flow replaced.
- **Don't** add a shadow, gradient, or glass effect outside the named
  quiet-lift uses; depth comes from the ground/card brightness step and
  hairline borders first.
- **Don't** let a color pair ship without checking contrast — this system
  has already had to darken both the accent and `--ink-3` once after an
  audit caught sub-4.5:1 pairs that looked fine by eye.

## Notes on incompleteness

Recorded so future work does not mistake these for system rules:

### Verification inventory

| Contract | Automated evidence |
| --- | --- |
| Complete mm/count values; historical precision | Measurement/parts tests |
| Modal entry/trap/recovery/isolation | `Modal.test.jsx`; interaction E2E |
| Main/skip, destinations, field errors | `AccessibleInteraction` tests |
| Document facts and export scope | Document/result component tests |
| Original-image inspection and focus return | `DiagramInspection.test.jsx` |
| Source-named model board handoffs | `modelGroups.test.js`; model flow tests |
| Tile locale adapter; unchanged geometry/names | `tileLocalization.test.js` |
| Optional project-name fallback | `ProjectPicker` / `useProjectChoice` tests |
| Needed/To buy; reserve; purchase identity | Shopping/material-list tests |
| Scrolling, long names, viewports | `documents-layout` browser E2E |
| Build separation and delivery budgets | Both builds; Lite/self-hosted guards |

Browser checks must include actual SVG/PNG rendering and keyboard interaction,
not jsdom sizing assertions. Native Print/PDF dialogs, assistive technology,
physical touch, zoom/history breadth and quota/crash durability still require
explicit manual evidence; green automation is not certification. Parent review
findings remain open where that evidence or consumer breadth is incomplete.
Authentication, Defaults and catalogue required/optional cues must follow the
shared rule above; remaining migrations are not intentional exceptions merely
because their current markup differs.

- **The flat type scale on `/cutting`** (an 8-step, 1.4:1 ratio topping out at
  15.5px) was the previous pass's disclosed defect. The step rebuild fixed it:
  each step now opens with a real `.step-h1` at 26px over a 14.5px lede, above
  15px section titles, 14px body, and the 11px label floor — with the answer
  figure at display scale. Roles are distinguishable at a glance rather than
  by 1px increments.

- **Two figures the API returns are still worth watching.** `cost_per_board_type`
  is keyed by `str(float)` (`"5100.0"`) while every plan-side count keys off a
  JSON number (`"5100"`); `CostAnalysisPanel` matches them by numeric value
  because matching the strings printed `0.00` on every cost line beside a
  correct total. The same function returns a *line* total, not a unit price, so
  "each" is derived by division. Both are frontend compensations for API shapes,
  not conventions to copy.
- **The design document is not mechanically enforced.** Component tests protect
  behaviour, but every user-visible frontend change must still review this file
  and update it when the design system, interaction rules, or current
  intentional exceptions change.
