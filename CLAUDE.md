# CLAUDE.md

@AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Язык общения

**Строгое правило:** всегда общайся с пользователем, объясняй свои действия и задавай вопросы исключительно на русском языке.

## Project

Doska is an offline-first PWA: a zoomable board of whole years with notes, colored groups of days and time blocks per day. Vanilla JS/CSS, no dependencies, no backend; data stays on the device. `dev/README.md` (in Russian) is the original developer doc.

## Commands

```
node dev/build.mjs            # src/ -> index.html
node dev/build.mjs --check    # fails if index.html is out of date
```

There is no linter. Tests are standalone Playwright scripts, each run on its own; they serve a folder themselves (the repo root by default) and test the **built** `index.html`, so build first.

```
pip install playwright pillow numpy
python -m playwright install chromium

python dev/test/board_check.py      # taps, selection, labels, day view, theme, rotation
python dev/test/block_check.py      # block sheet: buttons in sight, colors, taps that must not fall through; add webkit to use WebKit
python dev/test/pinch_check.py      # one pinch from the board to a day, back and to another day; add webkit to use WebKit
python dev/test/reminder_check.py   # reminders: the .ics file, sending again, copies without them; add webkit to use WebKit
python dev/test/gear_check.py       # gestures instead of buttons (experiment): the lever, sideways on a block, the card that saves by itself; add webkit to use WebKit
python dev/test/several_check.py    # several blocks at once: pick, shift, move to another day, copy, delete; add webkit to use WebKit
python dev/test/undo_check.py       # undo after deleting, feedback letter, glow of the "now" line
python dev/test/glow_check.py       # breathing light around today
python dev/test/effects_check.py    # chalk strokes and dust in the day view; add webkit to use WebKit
python dev/test/gfx_check.py        # graphics modes and the automatic switch to lite
python dev/test/font_check.py       # board fonts when the browser does not tell that they arrived (as Safari); add webkit to use WebKit
python dev/test/offline_check.py    # service worker caching, opening offline
python dev/test/video_check.py      # "My year" video: real clips, frames, privacy, cancel, fallback
python dev/test/visual_compare.py <old_dir> <new_dir>              # screenshot diff of two builds
python dev/test/perf_zoom.py [dir] [--cpu 6] [--years 3] [--gfx lite]   # frame times on a heavy board
python dev/test/zoom_frames.py [dir] [--gpu]                       # looks for months vanishing mid-pinch
```

For `visual_compare`, extract an old build into an existing folder with `git archive <commit> | tar -x -C <dir>`. Screenshots go to `dev/test/out/` (gitignored).

**Line endings:** `build.mjs` matches `@@include` lines ending in LF only; with CRLF it fails with `unresolved include`. `.gitattributes` forces LF on every platform, so keep new files LF too.

## Build and release

- Never edit the root `index.html`; it is generated. Edit `src/`, build, and commit both.
- A new CSS or JS file must be added as an `@@include` line in `src/index.html`; the build does not glob.
- Add every release to `CHANGELOG.md` (in Russian, for users, in plain words). It is public: nothing from `TRACKER.md` goes there.
- Bump `VERSION` in `sw.js` on every release, then build: the build copies it into the feedback letter (`@@version@@`). A new font, icon or other static file also goes in its `ASSETS` list.

## Architecture

**One shared scope.** All `src/js/` files are concatenated into a single `<script>` inside one IIFE: no modules, nothing is reachable from `window` (so tests drive the UI and read localStorage), every top-level name is visible everywhere and must be unique. The number prefixes mirror the include order, which matters for code that runs at load time. `24-boot.js` starts the app.

**State and storage.** `S` (`06-state.js`) holds the user's data: `notes` and `days` (time blocks) keyed by `YYYY-MM-DD`, plus `groups`, `templates` and `cfg`. After changing it, call `persist()`, which debounces a full snapshot to both IndexedDB and localStorage. Everything loaded passes through `cleanData()` and its `clean*` helpers, plus `sanitizeCfg()` in `09-settings.js`; a new field that is not added there (and to `snapshot()` if top-level) is silently dropped. Storage keys use both `yearboard-*` (the older name) and `doska-*` prefixes; renaming them loses users' data.

**Deleting.** After deleting user data, call `toast(msg, undo)` (`17-export.js`): it shows an “Undo” button for 5 seconds. `undo` must put back only the deleted item, not a whole snapshot, because the user may have changed other things meanwhile.

**The board exists twice.** `11b-paint.js` draws the whole board on `<canvas id="paint">` every frame it changes. The DOM board `#board` lies on top, fully transparent: it receives taps, serves screen readers, and is where the painter gets fonts, colors and text positions (`readTheme()` measures sample elements). Consequences:

- Themes are still plain CSS. Effects with no DOM equivalent use CSS variables such as `--past-fill`, `--sel-tint`, `--today-w`, `--gmix`.
- The painter draws from `MODEL` (filled by `buildYear`), `PC` (one record per day, filled by `decorateCell`) and `CHIPS` (group labels, `layoutChips`), not directly from `S`.
- `drawBoard()` is the screen; `paintBoard(o)` does the drawing on the current `ctx` with any camera and size, and the "My year" video (`16c-year-video.js`) uses it too. Note text must never get into the video, and names must respect its “hide names” switch.
- After any visible change to the board call `requestDraw()`; after a theme or font change call `themeChanged()`.
- `V` is where the camera should be, `C` is where it is shown. `apply()` jumps, `apply(true)` flies.
- The DOM board lags behind during movement. Call `syncDom()` before `getBoundingClientRect` or a hit test on it.
- The light around today is a separate small layer, `#todayGlow`, placed by `placeGlow()` and animated only by CSS opacity. Never run an endless animation on the canvas itself: each frame redraws the whole board.
- Fonts: the canvas does not redraw by itself when a font arrives, and Safari may not fire `loadingdone`. `readTheme()` asks for every font it measured through `awaitFonts()`; a text drawn with a font that is not in `TH` needs the same.
- One pinch goes through the board, the opening day and the hour scale without lifting the fingers (`18f-seamless-pinch.js`): everything on the screen follows from one number, `BR.q`. Two fingers that move together never keep their distance, so `pinchSense()` tells moving from spreading and holds `q` while they move. While a pinch is going on `BR` is set, and `DV.anim` is true while the day is half open. The element where a finger landed keeps its events, so `fingerMove()`/`fingerUp()` in `12-gestures.js` serve both the board and the timeline and decide by the gesture, not by the element.
- Taps on the board and the timeline act on `pointerup`. The browser's own click comes later and would press whatever has opened under the finger, so `12-gestures.js` drops it. A new area that acts on `pointerup` must be added to the selector there.
- Chalk effects in the day view (`18e-chalk-effects.js`): call `renderBlocks(true)` when the user has just added or deleted blocks, plain `renderBlocks()` for any other redraw. Save the data first; nothing may wait for an effect. They are off in lite graphics, with reduced motion and in the Classic theme.
- Several blocks (`15b-several-blocks.js`): `DV.pick` holds the picked ids of the open day, `CUT` the blocks on their way to another day (in memory only; they stay in their day until “Move here”). Read them through `pickList()` and `cutList()`, because blocks may be gone meanwhile. A move keeps the id, so the reminder goes along. The bars under the day all come from `updateDvBars()`.
- Gestures instead of buttons (`18g-gear.js`): an experiment of this device (`doska-gear`), off by default; `GEAR` says whether it is on, and with it off nothing may change. `tG.type==='gear'` is the lever for a new block. The card of a block then has no Save, Delete and Copy: every way the user can close a sheet must go through `leaveSheet()`, which saves the card; `closeSheet()` alone does not.
- Reminders (`17b-calendar.js`) go to the phone's own calendar as an `.ics` file. `b.rem` is the user's wish, `b.cal` is what was sent last; the app never learns what the calendar did with it and cannot delete events, so a message about deleted blocks goes through `calNote()`. Copies and templates carry neither field.
- Do not use canvas `shadowBlur`: it is slow on phones. Shadows are a few flat layers.

**Early head script.** `src/index.html` has a small inline script that sets `data-theme` and `data-gfx` before the first paint. It duplicates the logic in `04-constants.js` / `05b-graphics.js`, so change them together.

**Languages.** Russian source strings are the translation keys. Wrap UI text in `tr('…')` (or `trc(ctx,'…')` for context-dependent meanings) and add the English to `02-i18n-dict-en.js`. Static markup is translated at boot by `i18nStatic()`. Missing keys are logged as `[i18n] missing:` and collected in `window.__i18nMiss`. Week start, 12/24h time and date order vary by region, so use the helpers in `03-i18n-core.js` (`fDM`, `fmtHM`, `colOf`, …) rather than formatting by hand.

## Debugging on a phone

Open the site once with `?debug` for an overlay with zoom, fps, worst frame and graphics mode; `?debug=0` turns it off.

## Второе мнение (Antigravity CLI)

1. Claude Code — главный агент: только он редактирует файлы и делает коммиты.
2. Когда пользователь просит «проверить через agy» или перед крупным релизом, можно вызвать в терминале `agy -p "запрос"` для код-ревью, поиска багов в UI/Canvas или аудита последнего коммита.
3. В запросе к `agy` всегда явно указывать: работать строго в режиме чтения (read-only), не изменять файлы, не вызывать `claude` в ответ, а только вернуть короткий список замечаний на русском.
