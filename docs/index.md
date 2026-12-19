---
title: Partsible
hide:
  - navigation
  - toc
description: Plan the cuts and layouts for boards, sheets, tiles and wallpaper.
---

<!-- markdownlint-disable MD013 MD025 MD026 MD033 -->
<div class="pt-hero" markdown>

# Know what to buy.<br>Know where to <em>cut</em>.

Give Partsible a part list, or a 3D model you already designed. It works out
the fewest boards or sheets to buy, and exactly where every cut goes.

<p class="pt-actions" markdown>
[Try it in your browser](https://partsible.com/){ .md-button .md-button--primary }
[Install with Docker](getting-started.md){ .md-button }
</p>

<p class="pt-trust" markdown>
Free and open source. The browser version is Partsible Lite; see
[Lite or self-hosted](lite-vs-self-hosted.md). If it saves you a trip to the
lumber yard, you can [buy me a coffee](https://ko-fi.com/nordstad).
</p>

</div>
<!-- markdownlint-enable MD013 MD025 MD026 MD033 -->

![Partsible homepage](assets/screenshots/homepage.png#only-light)
![Partsible homepage, night edition](assets/screenshots/homepage-night.png#only-dark)

## Why Partsible

- **Self-hosted and private.** Runs on your own machine or homelab via Docker
  Compose. No cloud account, and the self-hosted app has no analytics or
  tracking (see [Privacy](privacy.md)).
- **Made for Norway and Sweden.** The built-in product catalogue covers Norway
  and Sweden, and the interface is in English, Norwegian and Swedish. Need
  another country or language? [Open an issue](https://github.com/nordstad/partsible/issues/new/choose).
- **Kerf-aware.** Every plan subtracts the material your saw blade actually
  removes, so the numbers hold up at the saw.
- **Five ways in.** Plan board cuts, sheet layouts, tile layouts, or wallpaper
  for a room, or upload an STL or STEP file and let Partsible measure the parts
  for you.
- **Use your own AI assistant.** [Prepare a draft in a chat](guide/use-with-ai.md)
  and calculate in Lite. Self-hosted Partsible also offers a REST API and
  an [MCP server](guide/mcp-server.md).

## Where to start

<!-- markdownlint-disable MD033 -->
<div class="grid cards" markdown>

- :material-rocket-launch:{ .lg .middle } **New here?**

    ---

    Install Partsible with Docker Compose and plan your first cut.

    [:octicons-arrow-right-24: Getting started](getting-started.md)

- :material-ruler:{ .lg .middle } **Cutting boards or lumber?**

    ---

    Turn a part list into a board-by-board cutting plan.

    [:octicons-arrow-right-24: Board cutting](guide/board-cutting.md)

- :material-view-grid:{ .lg .middle } **Cutting sheet goods?**

    ---

    Nest rectangular parts on plywood, MDF, metal or acrylic.

    [:octicons-arrow-right-24: Sheet cutting](guide/sheet-cutting.md)

- :material-grid:{ .lg .middle } **Tiling a floor, wall or roof?**

    ---

    Find a tile or panel grid that avoids ugly slivers around edges and openings.

    [:octicons-arrow-right-24: Tile layout](guide/tile-layout.md)

- :material-wallpaper:{ .lg .middle } **Hanging wallpaper?**

    ---

    Measure the walls and get the roll count, strip order and pattern-matched
    cuts.

    [:octicons-arrow-right-24: Wallpaper planning](guide/wallpaper.md)

- :material-cube-outline:{ .lg .middle } **Already have a 3D model?**

    ---

    Upload an STL or STEP file and skip typing part lists by hand.

    [:octicons-arrow-right-24: 3D model / STEP cutlists](guide/model-cutlist.md)

- :material-message-text-outline:{ .lg .middle } **Starting from notes or a chat?**

    ---

    Copy instructions or install the skill. Bring your draft back to Lite
    to check measurements, plan cuts and back up saved work.

    [:octicons-arrow-right-24: Use with AI](guide/use-with-ai.md)

</div>
<!-- markdownlint-enable MD033 -->

## What every optimizer gives you

| | |
| --- | --- |
| **Cut plan** | A scaled diagram with every cut in order. |
| **Kerf** | Blade width subtracted at every cut, not estimated afterward. |
| **Offcut / waste** | What's left after parts and blade width. |
| **Cost** | Optional: price per stock length, totalled for the plan. |
| **Projects** | Saved on your own instance, under your own account. |
| **Units** | Metric only (millimetres). No imperial; none planned. |

!!! warning "Early development"
    Partsible is in beta. Features, APIs and behaviour may change between
    releases. Found a bug, have an improvement or want to share feedback? Use
    the [issue tracker](https://github.com/nordstad/partsible/issues/new/choose).
    Pull requests for code and documentation improvements are welcome.

## Project links

- Source: [github.com/nordstad/partsible](https://github.com/nordstad/partsible)
- License: [MIT](https://opensource.org/licenses/MIT)
- Bugs, improvements and feedback: use the
  [issue tracker](https://github.com/nordstad/partsible/issues/new/choose).
- Code and documentation improvements: [open a pull request](https://github.com/nordstad/partsible/pulls).
