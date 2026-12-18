# Refreshing app screens in the demo videos (Dec 2026)

The original video build (7 Dec) wasn't kept, so this swaps changed app screens into the existing
videos, keeping the intro, Lobey animations, captions, music and end cards exactly as they were.

How it works
- `cap.py`, `cap2.py`, `cap3.py`: film the new screens from the in-app demo (`/demo/?view=…`), served from `hub/` on port 8766,
  fonts from `tools/press-shots/fonts` (desktop 1280×720 ×1.5, class grid 1280×1000 ×1.5, phone 390×844 ×2.77;
  demo bar, Things to try and DEV badge hidden). `cap2`/`cap3` record the hub scrolling to Today's plan, frame by frame.
- `lobey.py`, `lobey45.py`: draw Lobey's corner poses (family, wave, map) frame by frame from the mascot SVGs, with transparent backgrounds,
  at the size and place the videos use.
- `compose.py <scene.json>`: decodes the old video, and for each listed scene replaces the screen inside the card
  (1080p card 1440×810 at 240,46, radius 20; vertical 670×1444 at 205,268; 4:5 1000×780 at 40,270),
  erases the old Lobey outside the card with clean background from a frame without him, draws Lobey back,
  and crossfades in and out over the original transition windows. Audio is copied unchanged.
  Scene windows (frame numbers) are in the JSON files; `trans.py` finds them from the caption changes.
- `poster.py`: puts the new parent home and class grid into the tilted frame on the parent and teacher posters, inpaints the old Lobey, redraws him.
- 720p copies: `ffmpeg -i X.mp4 -vf scale=1280:720 -c:v libx264 -preset veryfast -crf 23 -c:a copy X-720.mp4`.

Scenes replaced on 11 Dec 2026 (new looks and pages)
- students-web: Today's plan (frames 719–870); students-social-vertical: Today's plan (458–560).
- parents-web: Today's plan (542–692), parent home (818–980), Send a nudge (968–1094); parents-social-4x5: parent home (320–428).
- teachers-web: a student's Today plan (758–896), class topic grid (1017–1190); teachers-social-4x5: class grid (320–440).
- Teacher home scenes were left as they were (hardly changed).

Fixes on 11 Dec 2026 (later)
- Tagline now reads "From SATs to GCSEs to A levels, and beyond." in parents-web, teachers-web and both 4:5 cuts.
  `tagline.py <tg_*.json>` mattes out the old line (Plus Jakarta Sans 600, fonts converted from @fontsource),
  tracks its fade and slide frame by frame, and draws the new line in the same colour, size and motion.
- Teacher home scene (teachers-web 884–1029, teachers-social-4x5 429–530) re-captured from the demo (`capth.py`)
  and given the graduation-cap Lobey (`lobeygrad.py`; `th.json`, `th45.json`). The hearts Lobey is for parent scenes only.

New "Knowledge that sticks" scene (14 Dec 2026, `sticks/`)
- Why: the old scene had a young-looking student with Lobey stuck on his head. Cary went with older-looking, varied students
  and Lobey gripping things with his foot (never perched). Design canvas "Student cast and Lobey options"; project doc `claude/student-cast-lobey.md`.
- `build.py`: the cast (Mia, Sam, Aisha, Jess, Kofi) and Lobey drawings (also builds the design canvas files; run as a module only).
- `scene.py`: the scene as an SVG page driven by `draw(t)`. A = one student holding a phone, Lobey drops onto the phone and grips,
  facts are pulled into it and fly to the student's head, then the student shakes the phone and Lobey stays put.
  B = two students, Lobey drops onto a rock between them. Lobey lands at t = 1.3s (frame 39), the same moment as the old scene's thwop.
- `composite.py <video names>`: renders the scene at each video's size and splices it over the old one
  (old landing frame − 39 = scene start; crossfade in from the last frame of the previous scene; on the way out
  new = old + w·(new − old sticks frame), with w read from the old caption's fade, so the end card's entrance is kept). Audio copied unchanged.
  Videos: students web + vertical (A, Kofi), teachers web + 4:5 (A, Aisha), parents web + 4:5 (B, Mia and Sam).
- `pressloop.py`: the 5.2s press loop (A, Kofi). `poster.py`: the students poster, now hands holding a phone with Lobey gripping it (no face).
- Paths in the scripts point at the build workspace (/home/claude/vid); fonts: @fontsource/plus-jakarta-sans 700.

Refresh on 17 Dec 2026 (Home's five tabs, kind labels, parent Home with Boost)
- Re-filmed with cap.py, cap2.py, cap3.py (What's what pop-up hidden in HIDE), then compose.py with s.json, v.json, p.json, p45.json and t2.json
  (teachers-web: the student's Today plan only; class grid and teacher home unchanged). Parent poster remade with poster.py. 720p copies remade.

Refresh on 18 Dec 2026 (new menu, Today without the fun chips, friends league, marked test and Boost)
- Why: the parent menu was regrouped, the Challenge and Christmas quiz chips left Today, and Cary wanted the friends league
  (racing on time revised), marked tests and Boost pushed harder.
- Filmed from the in-app demo with `cap-dec18.py desk phone parent` (uses `capx.py`): Today scrolls (scroll/, pscroll/), the friends league
  (All subjects, then Most time), the Tests tab (latest marked test, then Boost) and parent home and nudge. The demo's Sam now has three
  friends (demo/demo-data.js) so the league has rows.
- `compose.py` gained two kinds: `friends` (All subjects → Most time) and `tests` (marked test → Boost), and the `streak` Lobey
  (`lobey-streak-grad.py`; family, wave and 4:5 family from `lobey-family-wave.py`).
  students-web (`sw.json`, bg frame 1550): Today's plan (719–870); the old badges scene (1139–1291) is now the friends league;
  the marked test scene (1279–1428) now ends on Boost. parents-web (`p.json`), parents-social-4x5 (`p45.json`), teachers-web (`t2.json`)
  and students-social-vertical (`v.json`) re-run with the new screens. Parent poster remade (poster.py, parents part only).
- `caption.py capsw.json` swaps a two-line caption: "Weekly goals, badges and levels / keep you going." became
  "Race your friends on points / and time revised." (Plus Jakarta Sans 800, 52px, fitted to the old line). The old caption's opacity is
  measured where the captions before and after (frames 1100, 1350) have no ink, and during crossfades the line is rebuilt from a clean
  background, the other caption and the new one, so nothing ghosts. Fonts: woff from @fontsource converted to TTF with fontTools.

- 18 Dec 2026 (later): end cards and intro line changed to "From SATs to GCSEs, A levels, and beyond." in parents web and 4:5, teachers web and 4:5, with `tagline-dec18.py tg18_N.json` (same method as tagline.py; teachers web intro box widened to 556–1370 to catch the whole old line).
