# Use with AI in Partsible Lite

Turn notes from a workshop or a chat into editable plans for boards, sheets,
tiles and wallpaper. You use your own assistant and its tokens. Partsible
needs no AI key or subscription. Your assistant sees what you share with it;
Lite reads the draft and calculates in your browser.

## Try it in a chat

1. Open [Use with AI](https://partsible.com/#/ai) on the Lite homepage.
   Write in **Your prompt** or add an idea such as **Shelves**. Each idea
   adds editable text after your own notes. Replace sample sizes with yours.
2. Select **Copy prompt and instructions** and paste into your usual chat.
   Leave the prompt empty to copy just the instructions. For example, try:

    > I need four pine legs 75 cm long, cut from 45 × 95 mm timber sold in
    > 2.4 m lengths. My blade removes 3 mm. Prepare a Partsible draft.

3. Answer any questions. Copy just the JSON block back into **Project JSON**
   and select **Review draft**. If the assistant wrote a `.partsible` or
   `.json` file, select **Open project file** instead.
4. Open a plan. Check each measurement, quantity, material, blade width and
   rotation permission against your design and the stock you can buy. Fill
   in missing fields and set prices or other options in the planner.
5. Calculate, check the diagram and select **Name and save**. The project
   name is suggested; a matching existing project is selected if available.
   Use **Back to imported draft** for the next plan. Saving related plans
   together gives you one [shopping list](projects-and-accounts.md#shopping-list).

The draft is temporary. Opening a plan again starts with the original inputs.
Save edits before leaving a planner. Reloading clears the draft.

## Check what your local supplier sells

The lengths you can buy may vary by branch, grade and board size. Give your
assistant the available sizes for each product. For example:

> My local yard sells 45 × 95 mm C24 pine in 3, 3.6 and 4.8 m lengths.
> The 45 × 145 mm C24 pine only comes in 3.6 and 5.4 m. I haven't checked
> the 18 mm birch plywood yet.

The assistant should ask only about the plywood. You can type the sizes
or share the relevant rows of a price list, a cropped screenshot or a
product link if your assistant can open it. Check the branch, units and
availability. Country catalogues and planner defaults are suggestions.
If you have prices, specify the unit, currency and whether VAT is included.
Enter prices separately in the planner.

Choose **Review draft** to check the stock for each plan. Unknown sizes
stay blank for you to enter later. Check the quantities you can buy too:
the planner can use an offered size as many times as it needs.

## Install the reusable skill

For Claude Code, Codex, OpenCode or Gemini CLI, run this from your project
with Node.js installed and choose your assistant if prompted:

```bash
npx skills add nordstad/partsible --skill partsible
```

Add `-g` for all your projects. For manual installation, expand **Advanced**
in Lite and download `SKILL.md`. Put it in `~/.claude/skills/partsible/`
for Claude Code or `~/.agents/skills/partsible/` for Codex, OpenCode and
Gemini CLI. The copy button and download use the same instructions.

Try asking “Use Partsible to help me compare board lengths and prepare a
draft” or “How do I avoid narrow edge tiles?” The skill explains the settings
and can prepare inputs. Review the actual results in Lite. For direct calls
to a self-hosted optimiser see [MCP server](mcp-server.md).

### Remember a supplier for next time

With the skill installed, ask a file-capable assistant:

> Save the two confirmed pine sizes and their available lengths as my
> North Yard supplier profile. Show me what you'll save first.

The skill uses one local YAML file per branch, for example
`~/.partsible/suppliers/north.yaml`. For a starting file, expand **Advanced**
on the AI page and choose **Download example supplier profile (YAML)**.
Replace the fictional products with your own. Use whole millimetres and
include grade and treatment in the material name. Store the file outside
your project repository. Without file access, ask for the YAML and keep it
yourself.

Next time, ask “Use North Yard for my bench. Show me the matching lengths
before you prepare the draft.” Confirm any changes. To save a change for
future jobs, explicitly ask the assistant to update that product.

Lite has no live inventory connection. The profile belongs to your assistant
and stays outside the Lite backup. Only the confirmed products and sizes
belong in the project draft. Keep a separate copy of the profile if needed.

## Example draft

You can paste this example directly into Lite without using an AI assistant:

```json
{
  "version": 1,
  "name": "Workshop",
  "plans": [
    {
      "type": "board",
      "name": "Legs",
      "material": "Pine",
      "thickness": 45,
      "width": 95,
      "stockLengths": [2400],
      "kerf": 3,
      "parts": [{"name": "Leg", "length": 750, "quantity": 4}]
    }
  ]
}
```

## Advanced example: a utility room

Open [Use with AI](https://partsible.com/#/ai) and choose **Try a utility
room example** with the input empty. You can open any of the four plans
or choose **Edit JSON** to see how the measurements fit together. Nothing
is saved until you choose to save a calculated plan.

To try the same job with your assistant, give it this brief:

> I'm fitting out a utility room. Make one Partsible project with four plans.
> All dimensions are finished sizes in mm. My saw removes 3 mm per cut.
>
> - **Bench frame:** 45 × 95 pine. Four 750 legs, four 1710 long rails and
>   six 510 cross rails. The yard sells 2.4, 3.6 and 4.8 m lengths.
> - **Worktop and shelves:** 18 mm birch plywood. One 600 × 1800 worktop,
>   one 500 × 1700 lower shelf and three 280 × 900 wall shelves. Grain runs
>   along the second dimension. Sheets are 1220 × 2440 or 1525 × 3050,
>   with grain along the long edge. Keep rotation off.
> - **Splashback:** 2400 × 600 on the south wall. Lay 300 × 75 × 8 sage
>   ceramic tiles in herringbone with 2 mm joints and a 3 mm perimeter gap.
>   Keep the layout orientation fixed.
> - **Wallpaper:** Paper the north wall (3500 wide), then the east wall
>   (2400 wide). Both are 2400 high and meet at an inside corner.
>   Use Willow by Example, 53 cm × 10.05 m rolls, 64 cm half-drop repeat.
>
> The two sheet sizes cost 690 and 1590 SEK respectively, including VAT.
> There's an 85 × 85 socket opening in the splashback, 450 from the left
> and 180 from the top. Give me the draft and a separate checklist for
> settings I need to enter myself.

### What to check in Lite

1. **Bench frame:** Check that the list contains 14 pieces and the three
   stock lengths are in millimetres. The planner accounts for the saw cut.
2. **Worktop and shelves:** Enter each per-sheet price under **Prices &
   optimisation**. Compare **Least waste** and **Lowest cost** with grain
   fixed. Save only the option you intend to buy.
3. **Splashback:** Add the socket opening from the top left. Set a minimum
   edge width of 25 mm and use **Compare layouts** to look for narrow cuts.
   Open **View cut** for the pieces around the socket.
4. **Corner walls:** Check the 640 mm repeat and half-drop match. Leave the
   two-wall run open. Compare **Recommended** with **Balanced ends** and
   check the narrowest strip and roll count before choosing a start.

### Compare the two sheet plans

With the sample prices, automatic packing and rotation off, the same five
panels give two different shopping decisions. These figures exclude spares.

| Goal | Sheets | Unused area | Cost including VAT |
| --- | --- | ---: | ---: |
| Least waste | 1 × 1525 × 3050 mm | 1.965 m² | 1590 SEK |
| Lowest cost | 2 × 1220 × 2440 mm | 3.268 m² | 1380 SEK |

Two smaller sheets save **210 SEK**. One larger sheet leaves **1.303 m²**
less unused plywood. Check whether you can transport the larger sheet and
whether you could use the offcuts for another job.

Save each plan under **Utility room**. Check **Shopping list** for the
combined purchase quantities and spare allowances, then export a backup.

## Draft format

Version 1 accepts a UTF-8 JSON object up to 1 MiB with a name and 1–50 plans.
Use whole millimetres and positive integer quantities. Names and other text
must be nonblank and at most 100 characters. Only the listed fields are
accepted. See the [skill and complete example](https://github.com/nordstad/partsible/blob/main/skills/partsible/SKILL.md#version-1)
for exact field names and limits.

- **Board**: lengths and quantities. Add the finished profile, stock lengths
  and kerf when known. Use one plan per material and profile.
- **Sheet**: rectangle dimensions and quantities. Include available sheet
  sizes, thickness and kerf. Set `allowRotation` to `true` only if grain
  and face pattern permit it. Rotation starts off for imported drafts.
- **Tile**: surface kind and dimensions, tile dimensions, optional joint,
  gap, pattern, thickness, material and rotation. Review the surface defaults.
- **Wallpaper**: rectangular walls in order, paper name, manufacturer and
  roll size. For patterned paper include both repeat and match. Review corner
  treatments and whether the room closes.

Add prices, openings, slopes and other advanced settings in the planner.
For CAD files, open [3D model](model-cutlist.md) directly. If a draft is
rejected, use the field path in the message to correct it or ask your
assistant to revise it. Array positions start at zero.

## Keep a backup

After saving, choose **Export backup** on the AI page in the same browser
profile. Check Downloads for `partsible-backup-YYYY-MM-DD.json`. It includes
all saved Lite projects in that browser. Keep it private and outside browser
storage. The skill can guide you, but has no automatic access to saved work.
See [Backup and restore](backup-and-restore.md#partsible-lite).
