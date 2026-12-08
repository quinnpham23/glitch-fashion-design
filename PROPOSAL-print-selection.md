# Proposal — Print selection for the Fashion Design sliders

Status: **approved on 8 December 2026 and built** (local, not yet deployed). Tables created in Supabase.

---

## 1. Image proportions — done locally

Measured every source image:

| Artwork | Images | Size (px) | Shape |
|---|---|---|---|
| Artwork 01 | 120 (3 categories × 5 levels × 8 angles) | 96 × 1080 × 1920; Environment levels 2–4 (24 images) are 941 × 1672 | all 9:16 (941 × 1672 differs by 0.05 %, under 1 px on screen) |
| Artwork 02 | 27 | 1080 × 1920 | 9:16 |
| Artwork 03 | 21 | 1080 × 1920 | 9:16 |

Changes on the gallery cards:
- The cards were cropping to 3:4 and used smaller JPEG copies with a slight grey filter and zoom-on-hover.
- Now each card frame takes the artwork's own width × height (set per artwork in `config.js`, so artworks
  may differ). The image uses `object-fit: contain`, so it is never cropped or stretched.
- The images are the original PNGs, loaded unchanged from the existing slider sites. There is no filter
  and no zoom.
- The JPEG copies are deleted.

---

## 2. How the sliders would be built (the main decision)

Today the page shows the three existing slider websites inside frames. Those sites have their own
favourite + required-rating flows and save to their own tables, and the page cannot read or change
what happens inside them. To add SAVE TO PRINT / KEEP ORIGINAL / SKIP, optional ratings and a summary, the page
needs to know each visitor's final combination.

**Proposed:** build the three sliders directly into this GLITCH page.
- Same controls as today:
  - Artwork 01: Environment / Garment Design / Hairstyle, levels 0–4, 8-angle turntable (drag, ‹ › buttons, arrow keys)
  - Artwork 02: Print / Hairstyle / Accessories
  - Artwork 03: Top / Skirt / Shoes
- Same images: the original files, loaded from the existing sites. Nothing is copied, edited or re-encoded.
- The three standalone slider sites stay online **unchanged**, with all their data.
- Artwork 01 keeps its level names ("Original (Human-created)", "AI-assisted Variation 1–4"). They are
  never shown as percentages.
- Artworks 02 and 03 stay blind: they are not labelled as AI.

*Alternative (not recommended):* change each of the three slider sites to add the new buttons. That
changes live research instruments and mixes the new data into the old tables.

---

## 3. Visitor flow (same for all three artworks)

1. **Explore:** move the controls freely. Artwork 01 still has its three independent columns and
   turntables.
2. **Decide**, with three buttons under the artwork:
   - **SAVE TO PRINT**: saves the combination currently shown (for Artwork 01, the level and view of
     each of the three columns).
   - **KEEP ORIGINAL**: saves "original design" (all controls at level 0). It is stored distinctly, even
     if the visitor had moved the controls first.
   - **SKIP**: saves "skipped". No ratings are asked.
3. **Optional ratings** (only after SAVE TO PRINT or KEEP ORIGINAL), on one short card. The same three
   questions are used for all three artworks:
   - Creativity 1–5 — "How creative do you find this design?"
   - Authenticity 1–5 — "How authentic does this design feel to you?"
   - Visual appeal 1–5 — "How visually appealing do you find this design?"

   (1 = very low, 5 = very high.) The buttons are **Submit ratings** and **No thanks**; any question may
   be left blank.
4. The card status changes to **Saved / Original / Skipped**.
5. **VIEW MY SELECTIONS** (outlined button under the gallery, as on the reference page) opens a summary.
   For each artwork it shows:
   - the name
   - the selected image (Artwork 01: its three column images) or the original
   - the status
   - the combination, e.g. "Plum Floral · Long Waves · Pearls & Cuff"

   Each row has a **Change** button, which reopens that artwork. A changed decision is saved as a new
   version and never overwrites the earlier one.

---

## 4. Database — two NEW tables (existing tables untouched)

Same Supabase project. **No existing table, column or row is changed, reset or deleted.** That covers
`ratings`, `reflections`, `exhibition_responses`, `artwork2_*` and `artwork3_*`.

Saving uses the same setup as the exhibition: the page uses the **public (publishable) key**. Visitors
can **only add** rows (row level security). They cannot read, change or delete anything, and no secret
key is needed on this site.

### `print_selections` — one row per decision
| column | meaning |
|---|---|
| `id` | row number |
| `participant_id` | random anonymous ID for this visit (no name, email, IP or cookie) |
| `artwork_id` | `fashion-artwork-1`, `fashion-artwork-2`, `fashion-artwork-3` |
| `revision` | 1 for the first decision; 2, 3… if the visitor uses **Change** |
| `decision` | `saved_to_print`, `kept_original`, `skipped` |
| `control_1_level`, `control_2_level`, `control_3_level` | the levels that go to print. Artwork 01: Environment / Garment / Hairstyle (0–4). Artwork 02: Print / Hairstyle / Accessories (0–2). Artwork 03: Top / Skirt / Shoes (0–2). All 0 for kept original; empty for skipped. |
| `control_1_angle`, `control_2_angle`, `control_3_angle` | Artwork 01 only: the turntable view (1–8) shown when saved |
| `image_files` | the exact image file(s) of the selection |
| `explored_levels` | what was on screen when the visitor decided, so you can see e.g. "explored Wine Abstract but kept the original" |
| `study_version` | `glitch-print-v1`, which marks this as the new print-selection study |
| `client_time`, `created_at` | visitor's device time and server time |

The database checks every value: levels within each artwork's range, decisions from the list,
levels empty when skipped and all 0 when kept original. **One row per visit + artwork + revision**,
so double-clicks and retries can never create a second row.

### `print_selection_ratings` — optional, one row per rated decision
`participant_id, artwork_id, revision` (linked to the decision above), `creativity`,
`authenticity`, `visual_appeal` (each 1–5 or empty), `created_at`. This table only accepts ratings for a
decision that exists. Skipped decisions are not rated.

Both tables are insert-only for visitors. You read them in Supabase → Table Editor → Export CSV, as
before. A CSV export page like the owner area can be added later if you want it.

---

## 5. How this affects the data you collect

- **Old data:** unchanged and still downloadable exactly as now.
- **The live GLITCH page:** once this is deployed, it stops sending responses to the old tables
  (`exhibition_responses`, `artwork2_*`, `artwork3_*`). New GLITCH visitors go only to the new tables,
  marked `glitch-print-v1`. The standalone slider sites keep saving to the old tables as before.
- **The questions change:**
  - Artworks 02 and 03 used Visual appeal / Creativity / **Originality** (all required). The new set
    has **Authenticity** instead of Originality, and the ratings are optional. Creativity and visual
    appeal can be compared roughly with the old answers; originality and authenticity cannot.
  - Artwork 01 used to rate **each category separately** (9 ratings, all required). Now there is
    **one set for the whole look**.
- **Optional ratings** mean fewer ratings, and the people who do rate may differ from those who don't.
  The table records who skipped the ratings, so you can report the rating rate.
- **"Favourite"** becomes **"saved to print"**, the final combination on screen. KEEP ORIGINAL and SKIP
  are new kinds of information that the old flow didn't have.
- **Every slider move** (the old `slider_events` tables) is **not** logged on this page, only the final
  decision. That keeps it light. I can add move logging to a third new table if you want it.

---

## 6. Still needed from you

1. **Approval** of this design (or changes to it).
2. **Ney's Photography slider address**, so I can match its SAVE TO PRINT / KEEP ORIGINAL / SKIP
   behaviour and wording exactly. I will only look at it, not change it.

Nothing will be deployed until you approve.
