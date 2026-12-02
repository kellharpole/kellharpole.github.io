# kellharpole.com

Static site, no build step. Edit JSON, drop in files, push.

## Preview locally
    python -m http.server 8000      # then open http://localhost:8000

## Pages
- `index.html`: About (hero intro, embedded résumé, with a pixel-art deep-sea scene around and below it, drawn by `js/sea.js`). Content comes from `data/site.json`.
  In `intro`, a blank line starts a new paragraph and `**bold**` highlights a phrase.
- `projects.html`: Projects grouped by `groups` in `data/site.json` (LHR, NRG, Class).
- `personal.html`: Personal projects + idea log.
- `project.html?p=<slug>`: Project detail page: 3D viewer, summary, spec sheet, code, gallery.

## Add a project
1. Make a folder `projects/<slug>/` with `code/`, `cad/`, `media/`.
2. Add an entry to `data/projects.json` (copy an existing one). Fields:
   - `group`: `lhr`, `nrg`, or `class` (which section it shows under on Projects)
   - `category`: `professional` (Projects tab) or `personal` (Personal tab)
   - `status`: `Built`, `In design`, `Research`, `Simulated`, `Planning`, or `Playable` (sets the dot color)
   - `summary` (blank line = new paragraph), `highlights` (bullet tiles), `specs` (`[["MCU","STM32L431"], ...]`)
   - `models`: `[{"name": "Board A", "path": ".../board.glb"}]`. Several entries give the viewer a switcher.
   - `downloads`: raw STEP files etc., `code`: files shown in the code viewer, `media`: `[{"src": "...", "caption": "..."}]`
   - `thumb` (optional): an image for the project card; otherwise a generated trace pattern is shown.

## Long-form build stories
A project can have `hero` (big photo, used when there's no 3D model), `stats` (`[["297","cells","label"], ...]`) and
`story`: a list of chapters `{ id, label, short, title, lede, blocks: [...] }`. Rendered by `js/story.js`, styled in `css/story.css`.
Block types: `text`, `figure`, `split`, `pair`, `stats`, `callout`, `steps`, `timeline`, `cards`, `diagram`
(`architecture` / `stackup` / `ivcurve`), `drawing` (preview + PDF), `details` (collapsible archive), `links`.
In text, `**bold**` and `[link](url)` work. Add `"who": "I"` or `"team"` on steps/timeline items for credit tags.
See the `solar-array` entry in `data/projects.json` for a full example.

## Spinnable 3D boards (KiCad → GLB)
Browsers can't read STEP, so export a full-detail GLB straight from the board file (traces, pads, silkscreen, soldermask, all parts):

    "C:\Program Files\KiCad\10.0\bin\kicad-cli.exe" pcb export glb --force --subst-models --include-tracks --include-pads --include-zones --include-silkscreen --include-soldermask -o board-full.glb "path\to\board.kicad_pcb"
    pip install trimesh
    python tools/merge_glb.py board-full.glb board-hd.glb

Run the export against the .kicad_pcb in its original folder so the 3D model paths resolve.
`merge_glb.py` is required: KiCad emits one object per pad/trace (~20k for a small board), which is too slow
to render in a browser. It merges them into one mesh per material, fixes KiCad's colors, and keeps the soldermask
translucent. Delete `board-full.glb` afterwards and point `models` at `board-hd.glb`. Keep GLBs under ~20 MB.

## KiCad pictures
Schematic: File > Plot > SVG. Set `"schematic"` / `"pcbImage"` on the project.

## Edit personal info
`data/site.json`: name, headline, intro, readout, groups, ideas. Résumé lives at `assets/resume.pdf`; the home page renders its first page with the bundled pdf.js (`js/vendor/`), so replacing the PDF is all it takes.

## Deploy (Cloudflare Pages or GitHub Pages)
    git init && git add . && git commit -m "site"
Push to GitHub, then in Cloudflare Pages: connect repo, no build command, output dir `/`.
