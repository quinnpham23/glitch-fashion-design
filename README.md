# GLITCH Magazine — Order for Print

One page in the GLITCH visual style: **ORDER FOR PRINT**, with two tabs, **Fashion Design** and **Photography**.

## Pages and addresses

| Address | Shows |
|---|---|
| `/fashion` (also `/`) | Fashion Design gallery: three artwork cards + VIEW MY SELECTIONS |
| `/fashion/artwork-1`, `-2`, `-3` | That artwork's own page: large image, controls, decision, ratings, BACK TO GALLERY |
| `/fashion/selections` | My selections |
| `/photography` | Photography gallery (Ney's slider, when added: `/photography/<id>`) |

Navigation uses the browser's history, so refresh, the Back/Forward buttons and an embedding iframe work
like ordinary pages (no new tabs). Old `#fashion/artwork-2` links are redirected. Vercel serves these
addresses through the `rewrites` in `vercel.json`; `npm run dev` does the same locally. A visitor's
choices are kept while they move between pages (and on refresh, for the same browser tab).

## Fashion Design

Each artwork card opens the artwork's own page:

| Card | Controls | Images (originals, loaded unchanged from) |
|---|---|---|
| Artwork 01 | Environment / Garment Design / Hairstyle, levels 0–4, 8-view turntable each (drag, ‹ ›, arrow keys) | perception-paradox-exhibition.vercel.app/images |
| Artwork 02 | Print / Hairstyle / Accessories (27 combinations) | perception-paradox-artwork-2.vercel.app/images |
| Artwork 03 | Top / Skirt / Shoes (27 combinations) | perception-paradox-artwork-3.vercel.app/images |

Image frames take each artwork's own width × height (`width`/`height` in `public/config.js`) and show the
image whole (`object-fit: contain`): never cropped, stretched or recoloured.

**Flow:** explore → **SAVE TO PRINT** / **KEEP ORIGINAL** / **SKIP** → (after Save / Keep original only) three
optional 1–5 ratings (Creativity, Authenticity, Visual appeal) → done. **VIEW MY SELECTIONS** lists every
decision with its image(s), status and combination; **Change** reopens an artwork (a new decision is saved as
a new revision; earlier rows are never changed).

The three standalone slider websites are unchanged and keep saving to their own tables.

## Data (Supabase, project `sqnbputenymoqnmoneeo`)

Two new tables, created by `data/print-selection-schema.sql` (additive only):

- `print_selections`: one row per decision: `participant_id` (random per visit), `artwork_id`
  (`fashion-artwork-1/2/3`), `revision` (the highest is the visitor's final decision), `decision`
  (`saved_to_print` / `kept_original` / `skipped`), `control_1..3_level`, `control_1..3_angle` (Artwork 01),
  `image_files`, `explored_levels` (what was on screen when deciding), `study_version`, times.
- `print_selection_ratings`: optional ratings, linked to a decision; `creativity`, `authenticity`, `visual_appeal`
  (1–5 or empty). A decision without a ratings row = the visitor chose "No thanks".

The page uses the public (publishable) key: visitors can only add rows, never read, change or delete them.
The database checks every value and stores each decision / rating only once (retries are recognised).
- `print_reflections`: one row per visitor who presses **FINISH EXPERIENCE** on My selections:
  `participant_id` (same as their decisions/ratings), `influence_text`, `ai_assistance_text` (both optional),
  `selections` (each artwork's decision + revision when finishing). Created by `data/print-reflections-schema.sql`.

Download the data in Supabase → Table Editor → (table) → Export → CSV.

`study_version`: `glitch-print-v2` on the published address (with the Fashion Design introduction and final
reflection; `glitch-print-v1` = rows collected before that); `glitch-print-test` on this computer and
Vercel preview links, so test rows are easy to exclude.

## Changing things

- `public/config.js`: titles, image sizes, rating questions, Supabase settings, Photography entries.
- `public/fashion-data.js`: generated from the Artwork 2 and 3 projects: `node scripts/build-fashion-data.mjs`.

## Photography

Reserved for Ney's existing slider site: add it to `photography: [...]` in `public/config.js`
(`id, number, title, meta, url, cover: { src, width, height }`). It opens unchanged inside the page.

## Testing on this computer

```bash
npm run dev     # http://localhost:5390 (saves as glitch-print-test)
```

## Publishing

Static site, no build step: `npx vercel --prod` from this folder serves `public/`.
