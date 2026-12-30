# TINY WALK-UP — Custom Sprite Asset Guide

**Current Registry Count:** **116 total slots** in `src/sprites/manifest.ts`
- `pets/` — **18** slots
- `room/` — **17** slots
- `exterior/` — **9** slots
- `rooftop/` — **2** slots
- `weather/` — **14** slots
- `audio/` — **4** slots
- `ui/` — **25** slots
- `stamps/` — **10** slots
- `walls/` — **5** slots (`public/sprites/room/walls/`)
- `gifts/` — **12** slots (`public/sprites/gifts/`)
- **Enabled status:** `85` enabled (`enabled: true`) / `31` disabled (`enabled: false`). Disabled slots safely render procedural SVG/CSS/Lucide fallbacks with zero network requests until flipped to `enabled: true`.

---

## How to Swap + Aseprite Export Checklist

1. **Draw at native `1×` pixel size** on a transparent RGBA canvas (do **not** scale up on export).
2. **For `2`-frame animated sprites:** export as a **Horizontal Strip** PNG (`width × 2` by `height`, e.g., `32×16` for two `16×16` frames side by side):
   - **Padding:** `0` (border, shape, and inner padding all `0`)
   - **Merge Duplicates:** **OFF** (otherwise Aseprite collapses identical frames and shifts frame 2 out of alignment)
   - **Trim Cels / Trim Sprite:** **OFF** (so the bottom row and frame spacing stay exact)
3. **Anchor bottom-flush:** keep paws, pots, bowls, and bases touching the bottom pixel row (`y = height - 1`) so interior windowsill companions sit cleanly on the `#1C1917` contact shadow.
4. **Keep dark-wall contrast readable:** custom PNGs preserve their exact authored colors — **no CSS hue/recolor filters are applied**. Add bright eyes, collars, warm highlights, or crisp rim pixels so sprites pop against dark tenant walls (`Midnight Indigo`, `Rainy Slate`, etc.).
5. **Save & flip on:** place the PNG at the exact path under `public/sprites/`, then set `enabled: true` for that ID in `src/sprites/manifest.ts`.
6. **Verify on `?sprites=1`:** open **`?sprites=1`** in your browser to compare live PNGs against procedural fallbacks side by side. Hard refresh (`Ctrl+Shift+R` / `Cmd+Shift+R`) if the browser caches an old file.
   - **Live PWA note:** after republishing, the service worker (`public/sw.js`, cache `tiny-walkup-v1`) uses network-first for HTML/JS/CSS, while cached app assets or icons may briefly appear on the first reopen until refreshed.
7. **Fail-safe behavior:** `<SpriteSlot />` renders with `image-rendering: pixelated`, clamps 2-frame interval timing to `Math.max(200, Math.round(1000 / Math.max(0.4, fps ?? 1.5)))`, and automatically falls back to the built-in SVG/CSS graphic (logging one console warning) if an enabled PNG is missing or unreadable.

---

## Live Wiring Legend

- **`Wired (live)`** — actively rendered via `<SpriteSlot />` inside live app views (replaces the procedural fallback when enabled).
- **`Overlay`** — layered over dynamic DOM/CSS elements with `fallback={null}`; listed areas must stay transparent so live colors, sky, text, or badges remain visible.
- **`Preview only`** — registered in `manifest.ts` / `?sprites=1` only, not yet rendered in live app views. *(Currently **0** slots are `Preview only`; all 53 slots are referenced in live components.)*

---

## Pets / Companions (`pets/`, 18 slots)

> **Filename mismatch note:** Most PNG filenames in `PET_TO_SPRITE_ID` differ from the internal `PetType` key stored in Firestore. Only `black_cat`, `dog`, `capybara`, `mitski`, `yuri`, `ginger`, and `lava_lamp` match verbatim (e.g., `cat` → manifest key `calico` / file `orange_tabby.png`, `mug` → `steaming_mug.png`, `bonsai` → `pixel_bonsai.png`).

| `PET_TO_SPRITE_ID` Key | Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | `fps` (`~ms/frame`) | Live Wiring | Note |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| `cat` | `calico` | `pets/orange_tabby.png` | `16×16` | 2 | `32×16` | `1.4` (`714 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal (`64×64` preview & `32×32` picker) | Suki (sleeping calico cat). 2-frame strip: tail twitch + zZz drift. |
| `black_cat` | `black_cat` | `pets/black_cat.png` | `16×16` | 2 | `32×16` | `1.4` (`714 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Loki (black cat with collar). 2-frame strip: golden eye blink + tail. |
| `shiba` | `shiba_pup` | `pets/shiba_pup.png` | `16×16` | 2 | `32×16` | `1.8` (`556 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Shiba puppy. 2-frame strip: tail wag, ear twitch, tongue bob. |
| `dog` | `dog` | `pets/dog.png` | `16×16` | 2 | `32×16` | `1.5` (`667 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Cozy dog companion. 2-frame strip: gentle idle animation (bottom-flush). |
| `bunny` | `lop_bunny` | `pets/lop_bunny.png` | `16×16` | 2 | `32×16` | `1.4` (`714 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Lop-eared bunny. 2-frame strip: ear twitch + cotton tail. |
| `frog` | `sleepy_frog` | `pets/sleepy_frog.png` | `16×16` | 2 | `32×16` | `1.2` (`833 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Sleepy frog. 2-frame strip: eyelid blink + sleepy bubble. |
| `capybara` | `capybara` | `pets/capybara.png` | `16×16` | 2 | `32×16` | `1.2` (`833 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Capybara with yuzu citrus. 2-frame strip: citrus bob + zZz. |
| `goldfish` | `goldfish_bowl` | `pets/goldfish_bowl.png` | `16×16` | 2 | `32×16` | `1.6` (`625 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Glass bowl with goldfish. 2-frame strip: swim + rising bubble. |
| `bird` | `tiny_bird` | `pets/tiny_bird.png` | `16×16` | 2 | `32×16` | `2` (`500 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Small perched bird. 2-frame strip: quick hop + head bob. |
| `bat` | `night_bat` | `pets/night_bat.png` | `16×16` | 2 | `32×16` | `2.2` (`455 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Cozy night bat. 2-frame strip: soft wing flutter. |
| `mitski` | `mitski` | `pets/mitski.png` | `16×16` | 2 | `32×16` | `2` (`500 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Mitski companion. 2-frame strip: gentle idle animation (bottom-flush). |
| `yuri` | `yuri` | `pets/yuri.png` | `16×16` | 2 | `32×16` | `2` (`500 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Yuri companion. 2-frame strip: gentle idle animation (bottom-flush). |
| `ginger` | `ginger` | `pets/ginger.png` | `16×16` | 2 | `32×16` | `2` (`500 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Ginger companion. 2-frame strip: gentle idle animation (bottom-flush). |
| `monstera` | `monstera_plant` | `pets/monstera_plant.png` | `16×16` | 2 | `32×16` | `1` (`1000 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Potted monstera desk buddy. 2-frame strip: gentle leaf sway. |
| `cactus` | `flowering_cactus` | `pets/flowering_cactus.png` | `16×16` | 2 | `32×16` | `1` (`1000 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Terracotta cactus. 2-frame strip: tiny flower bob. |
| `bonsai` | `pixel_bonsai` | `pets/pixel_bonsai.png` | `16×16` | 2 | `32×16` | `1` (`1000 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Mini bonsai in ceramic tray. 2-frame strip: canopy sway. |
| `mug` | `steaming_mug` | `pets/steaming_mug.png` | `16×16` | 2 | `32×16` | `1.4` (`714 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Warm tea mug. 2-frame strip: curling pixel steam. |
| `lava_lamp` | `lava_lamp` | `pets/lava_lamp.png` | `16×16` | 2 | `32×16` | `1` (`1000 ms`) | `Wired (live)` — Interior sill (`64×64`), Exterior window (`32×32`), Windowsill modal | Mini lava lamp. 2-frame strip: slow rising warm blob. |

---

## Room Interior Props (`room/`, 17 slots)

> **Shelf decor naming convention:** Drop additional pre-colored right-side shelf sprites in `public/sprites/room/decor/` as **`room_decor_N.png`** (target **`28×22`** static = `56×44` at `2×`, or **`56×22`** 2-frame horizontal strip), bottom-flush (`bottomPad: 0`). Register each in `manifest.ts` and add a short display label in `SHELF_DECOR_OPTIONS` (`src/lib/types.ts`).

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | `fps` (`~ms/frame`) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| `pc_desk` | `room/pc_desk.png` | `166×16` | 1 | `166×16` | — | `Wired (live)` — `RoomInteriorView.tsx` (`332×32` at `2×`, `?v=1`, flush beneath `pc_monitor.png`, aligned to `window_frame.png`). No overlaid badge/button so handle, sticky notes, and moss stay visible. | Wood desk strip (`y=0` top rim; brass handle `x=14..33`, sticky notes `x=68..86`, moss `x=109..159` reserved for future treats; `0` partial alpha). |
| `pc_monitor` | `room/pc_monitor.png` | `96×56` | 1 | `96×56` | — | `Wired (live)` — `RoomInteriorView.tsx` (`192×112` at `2×`, `?v=1`, left-offset `ml-[10px]` inside `332px`). Live screen masked strictly behind inner bezel cutout (`x=19..75, y=4..36` = `57×33` native / `114×66` at `2×`). | Retro beige PC monitor + baked-in keyboard (`y=41..55`, flush bottom `y=55`, `0` partial alpha). |
| `bookshelf_frame` | `room/bookshelf_frame.png` | `144×16` | 1 | `144×16` | — | `Wired (live)` — `RoomInteriorView.tsx` (`288×32` at `2×`; plank top `y=0`, brackets `y=9..15`). Replaces flat CSS plank + brackets. | Colored wood shelf plank + brackets (enabled). |
| `book_1` | `room/book_1.png` | `11×17` | 1 | `11×17` | — | `Wired (live)` — Cached 3-tone tinted spine (`22×34` at `2×`) on left side of shelf via `ShelfBookSprite`. | 3-tone borderless grayscale (`#666666/#B3B3B3/#FFFFFF`), 12 vintage swatches. |
| `book_2` | `room/book_2.png` | `11×20` | 1 | `11×20` | — | `Wired (live)` — Cached 3-tone tinted spine (`22×40` at `2×`) on left side of shelf via `ShelfBookSprite`. | Tall 3-tone borderless grayscale spine, 12 vintage swatches. |
| `book_3` | `room/book_3.png` | `13×16` | 1 | `13×16` | — | `Wired (live)` — Cached 3-tone tinted spine (`26×32` at `2×`) on left side of shelf via `ShelfBookSprite`. | Wide 3-tone borderless grayscale spine, 12 vintage swatches. |
| `book_4` | `room/book_4.png` | `10×19` | 1 | `10×19` | — | `Wired (live)` — Cached 3-tone tinted spine (`20×38` at `2×`) on left side of shelf via `ShelfBookSprite`. | Slim 3-tone borderless grayscale spine, 12 vintage swatches. |
| `room_decor_1` | `room/decor/room_decor_1.png` | `28×22` | 1 | `28×22` | — | `Wired (live)` — Right-side shelf decor slot (`56×44` at `2×`, up to 2 picked via Shelf `DECOR` tab). | Pre-colored decor sprite (`bottomPad: 0`, enabled). |
| `room_decor_2` | `room/decor/room_decor_2.png` | `28×22` | 1 | `28×22` | — | `Wired (live)` — Right-side shelf decor slot (`56×44` at `2×`, up to 2 picked via Shelf `DECOR` tab). | Pre-colored decor sprite (`bottomPad: 0`, enabled). |
| `window_frame` | `room/window_frame.png` | `166×92` | 1 | `166×92` | — | `Wired (live)` — `RoomInteriorView.tsx` (`332×184` at `2×`, `?v=1`, weather brightness/saturation filter). Inner panes (`x=18..79`, `x=86..144`, `y=12..84`) stay transparent. | Full window frame, curtains, center mullion, and bottom wood rail (enabled). |
| `skyline_base` | `room/skyline_base.png` | `127×44` | 1 | `127×44` | — | `Wired (live)` — `SkyBackdrop` (`useCustomSkyline` in `RoomInteriorView.tsx` only), bottom-flush inside `window_frame.png` glass opening (`254×88` at `2×`, `?v=1`). | Base city silhouette (`#547083`/`#718A98`/`#B9C5CB`, opaque binary alpha; weather brightness/saturation dial). |
| `skyline_lights` | `room/skyline_lights.png` | `127×44` | 1 | `127×44` | — | `Wired (live)` — `SkyBackdrop` (`useCustomSkyline` in `RoomInteriorView.tsx` only), stacked identically over `skyline_base` (`254×88` at `2×`, `?v=1`). | Lit windows (`#FB980E`/`#FFE49A`), beacons (`#D9534F`/`#E8A849`), and semi-transparent building tint; opacity `0`/`0.55`/`0.80`/`1`. |
| `mail_slot` | `room/mail_slot.png` | `24×16` | 1 | `24×16` | — | `Wired (live)` — `RoomInteriorView.tsx` (`20×14`) inside owner Mail Slot bar (fallback: `<PixelEnvelope />`). | Small brass/wood mail slot icon inside the floor Mail bar. |
| `lofi_cassette` | `room/lofi_cassette.png` | `20×14` | 2 | `40×14` | `2` (`500 ms`) | `Wired (live)` — `RoomInteriorView.tsx` (`20×14`) in bottom Lo-Fi player strip (fallback: 3-bar CSS equalizer). | Mini cassette/reel graphic for the bottom Lo-Fi player strip. |
| `desk_lamp` | `room/desk_lamp.png` | `24×14` | 1 | `24×14` | — | `Unwired` (slot kept disabled; superseded by `ceiling_lamp` in `RoomInteriorView.tsx`). | Optional hanging ceiling lamp shade sprite overlay. |
| `ceiling_lamp` | `room/ceiling_lamp.png` | `31×20` | 2 | `62×20` | — (static) | `Wired (live)` — `RoomInteriorView.tsx` (`62×40` at `2×`, flush to `<header>`, `topPad: 0`). Frame 0 = `DAY` (unlit), Frame 1 = darker modes (lit). | Borderless 2-frame ON/OFF ceiling lamp strip (enabled, no loop). |
| `room_backdrop` | `room/room_backdrop.png` | `128×160` | 1 | `128×160` | — | `Overlay` — `RoomInteriorView.tsx` (`440×660`, `object-cover opacity-35`, `fallback={null}`). Keep transparent background so tenant wall swatch colors show through. | Optional subtle transparent wall grain/molding overlay (preserves swatches). |

---

## Exterior Facade (`exterior/`, 9 slots)

> All `exterior/` slots ship at `enabled: false` (except enabled sprites in `src/sprites/manifest.ts`) until you drop in matching PNGs. All integer scales below render crisply with `image-rendering: pixelated` and zero horizontal scrollbars on `390×844` mobile and `≥416px` desktop.

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | `fps` (`~ms/frame`) | Rendered Size (Scale) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `window_closed` | `exterior/window_closed.png` | `18×16` | 1 | `18×16` | — | `36×32px` (`2×`) | `Overlay` — `TowerExteriorView.tsx` (borderless `36×32px` `content-box`, `inset-[2px]` glow fill). | Keep panes transparent/translucent so sky & lamp glow show through. |
| `window_snow` | `exterior/window_snow.png` | `18×16` | 1 | `18×16` | — | `36×32px` (`2×`) | `Overlay` — `TowerExteriorView.tsx` (`SNOW` mode only, flush `inset-0` directly above `window_closed`; requires `window_closed.enabled` + `window_snow.enabled`, currently `enabled: false`, `onError` → `null`). | Optional SNOW-only snow overlay matching `window_closed`; keep panes transparent for glow underneath. |
| `mailbox_flag` | `exterior/mailbox_flag.png` | `12×12` | 2 | `24×12` | `2` (`500 ms`) | `12×12px` (`1×`) | `Overlay` — `TowerExteriorView.tsx` (`fallback={null}`) beside unread envelope pill on tenant's own unit. | Tiny mailbox flag accent next to unread badges. |
| `envelope_badge` | `exterior/envelope_badge.png` | `14×10` | 1 | `14×10` | — | `14×10px` (`1×`) | `Wired (live)` — `<PixelEnvelope size={14} />` in `TowerExteriorView.tsx` unread pill (also fallback in `RoomInteriorView.tsx` & `SheetsAndModals.tsx`). | Unread private-mail pixel envelope badge. |
| `knock_bubble` | `exterior/knock_bubble.png` | `16×14` | 1 | `16×14` | — | `16×14px` (`1×`) | `Overlay` — `TowerExteriorView.tsx` (`fallback={null}`, inside `max-w-[126px]` alert pill). | Optional knock bubble emblem next to owner knock alert. |
| `parapet_cornice` | `exterior/parapet_cornice.png` | `20×4` | 1 | `20×4` | — | `10×` tiles of `40×8px` (`2×`) | `Tiled Overlay` — `TowerExteriorView.tsx` (`axis="x"`, clipped across `376px` inner cornice inside the `380px` outer facade; fallback keeps CSS striped cornice). | Seamless horizontal repeating parapet cornice strip. |
| `parapet_snow` | `exterior/parapet_snow.png` | `94×6` | 1 | `94×6` | — | `2×` tiles of `188×12px` (`2×`, `376px` inner width) | `Tiled Overlay` — `TowerExteriorView.tsx` (`SNOW` mode only, `left-0 right-0 top-0 h-3 z-[15]`, above `parapet_cornice` and behind `string_lights` / header text; currently `enabled: false`, `fallback={null}`). | Optional SNOW-only roof cap overlay; rows `y=0..3` cover the `8px` cornice and rows `y=4..5` drape `4px` over the top tan rim. |
| `unit_wall_tile` | `exterior/unit_wall_tile.png` | `16×16` | 1 | `16×16` | — | `32×32px` repeat (`2×`) | `Tiled Overlay` — `TowerExteriorView.tsx` (`axis="both"`, `inset-x-0 top-2.5 bottom-3 z-0` behind trim/window/pet). | Seamless transparent wall grain / subtle brick overlay over tenant swatches. |
| `side_trim_tile` | `exterior/side_trim_tile.png` | `4×16` | 1 | `4×16` | — | `13×` tiles of `8×32px` (`2×`) | `Tiled Overlay` — `TowerExteriorView.tsx` outer left/right edges (`-left-[10px]` / `-right-[10px] flipX`, `hidden min-[400px]:flex`). | Seamless vertical masonry/quoin edge trim; right edge auto-mirrors horizontally. |

> **Tips for `unit_wall_tile` (preserves tenant swatches):** draw on a **transparent** `16×16` canvas using only subtle dark/light pixel strokes (e.g., `#1C1917` or `#FFFFFF` at `10%–22%` opacity for faint brick/stucco mortar lines). Avoid opaque solid fills so each unit's chosen cream, sage, terracotta, or midnight swatch color stays crisp and legible.

---

## Rooftop (`rooftop/`, 2 slots)

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | `fps` (`~ms/frame`) | Rendered Size (Scale) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `rooftop_plant` | `rooftop/rooftop_plant.png` | `16×16` | 1 | `16×16` | — | `32×32px` (`2×`) | `Wired (live)` — `TowerExteriorView.tsx` on Rooftop terrace header. | Terrace potted plant on the exterior Rooftop header. |
| `string_lights` | `rooftop/string_lights.png` | `64×12` | 2 | `128×12` | `1.2` (`833 ms`) | `3×` tiles of `128×24px` (`2×`, `-2px` overlap) | `Wired (live)` — `<StringLightsStrip />` in `TowerExteriorView.tsx` & `RooftopView.tsx` (flush across `380px` outer width, clipped, frames synced). | 3× 128×24px tiles overlapped -2px (380px total, uniform 2px posts, synced 2-frame strip). |

---

## Weather Particles & Sky (`weather/`, 14 slots)

> Rendered via `<WeatherParticlesCanvas />`, the tinted cloud layer, `1×` (`24×24px`) `<CelestialSprite />`, and ambient sky `<SpriteSlot />` fallbacks inside `SkyBackdrop` (`TowerExteriorView`, `RooftopView`, `RoomInteriorView`, and the Windowsill preview), plus `2×` rotating `<CelestialSprite kind="sun" />` on `LandingView`.
>
> **Ambient Sky Swap-In:** To replace any parked coded fallback below, drop the horizontal-strip PNG into `public/sprites/weather/` at the exact strip size and orientation listed, then flip `enabled: true` in `src/sprites/manifest.ts` (zero code changes needed; `storm` and `rain` automatically hide all three).

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `snow_particles` | `weather/snow_particles.png` | `8×8` | 4 | `32×8` | `Wired (live)` — `<WeatherParticlesCanvas />` in `SkyBackdrop` (`SNOW` mode, CSS fallback on error/disabled). | Frames 0–1 soft bg (`1×`), Frame 2 (`1×` only), Frame 3 crystal flake (`1×`/`2×`). |
| `rain_particles` | `weather/rain_particles.png` | `8×8` | 3 | `24×8` | `Wired (live)` — `<WeatherParticlesCanvas />` in `SkyBackdrop` (`RAIN` & `STORM` modes, CSS fallback on error/disabled). | Layered down-left slant (`vx = -0.5 * vy` rain, steeper storm; alphas `0.35`/`0.55`/`0.75`). |
| `rain_splash` | `weather/rain_splash.png` | `8×8` | 3 | `24×8` | `Wired (live)` — `<WeatherParticlesCanvas />` bottom edge/sill splashes in `RAIN` & `STORM` modes. | Brief 3-frame splash (`6–10` max active, `1×`/`2×`, alpha `0.45–0.65`). |
| `firework_gold` | `weather/firework_gold.png` | `32×32` | 7 | `224×32` | `Wired (live)` — `<WeatherParticlesCanvas />` seasonal `SNOW`-only burst behind snow (`CHRISTMAS_FIREWORKS_ENABLED`). | Warm gold (`#FFFDF0` / `#FFD166` / `#E08E26`), `1×`/`2×`, `~850ms` burst. |
| `firework_coral` | `weather/firework_coral.png` | `32×32` | 7 | `224×32` | `Wired (live)` — `<WeatherParticlesCanvas />` seasonal `SNOW`-only burst behind snow (`CHRISTMAS_FIREWORKS_ENABLED`). | Coral red (`#FFF5F0` / `#FF6B6B` / `#C93B4B`), `1×`/`2×`, `~850ms` burst. |
| `firework_rose` | `weather/firework_rose.png` | `32×32` | 7 | `224×32` | `Wired (live)` — `<WeatherParticlesCanvas />` seasonal `SNOW`-only burst behind snow (`CHRISTMAS_FIREWORKS_ENABLED`). | Rose pink (`#FFF5FA` / `#F472B6` / `#9D3670`), `1×`/`2×`, `~850ms` burst. |
| `firework_mint` | `weather/firework_mint.png` | `32×32` | 7 | `224×32` | `Wired (live)` — `<WeatherParticlesCanvas />` seasonal `SNOW`-only burst behind snow (`CHRISTMAS_FIREWORKS_ENABLED`). | Mint green (`#F4FFF8` / `#6EE7B7` / `#227A5A`), biased to upper darker sky band. |
| `cloud_small` | `weather/cloud_small.png` | `24×12` | 1 | `24×12` | `Wired (live)` — Cached palette-tinted cloud layer in `SkyBackdrop` (behind weather particles/fireworks, SVG fallback). | 4-tone neutral sprite remapped per `AtmosphereMode` (`DAY`/`DUSK`/`NIGHT`/`RAIN`/`SNOW`/`STORM`). |
| `cloud_large` | `weather/cloud_large.png` | `48×20` | 1 | `48×20` | `Wired (live)` — Cached palette-tinted cloud layer in `SkyBackdrop` (behind weather particles/fireworks, SVG fallback). | 4-tone neutral sprite remapped per `AtmosphereMode`, seamless LTR parallax drift. |
| `sky_sun` | `weather/sun.png` | `24×24` | 1 | `24×24` | `Wired (live)` — `2×` (`48×48px`) rotating on `LandingView`; static `1×` (`24×24px`) inside `SkyBackdrop` (`morning`/`dusk`). | Pre-colored hand-drawn pixel sun (`enabled: true`, no tinting). |
| `sky_moon` | `weather/moon.png` | `24×24` | 1 | `24×24` | `Wired (live)` — Static `1×` (`24×24px`) inside `SkyBackdrop` (`night`). | Pre-colored hand-drawn pixel moon (`enabled: true`, no tinting). |
| `sky_paper_airplane` | `weather/paper_airplane.png` | `24×16` | 2 | `48×16` | `Parked` (`enabled: false`, coded CSS pixel fallback) — Full-height `SkyBackdrop` (`morning`/`dusk`, `clear`/`snow`; skipped in small window). | `2 fps`, pre-colored borderless, facing **right (`→`)**. Drop PNG & flip `enabled: true`. |
| `sky_birds` | `weather/sky_birds.png` | `24×16` | 4 | `96×16` | `Parked` (`enabled: false`, coded CSS pixel fallback) — `SkyBackdrop` (`morning`, `clear` only; exterior, rooftop & subtle in window). | `4 fps`, pre-colored borderless, facing **right (`→`)**. Drop PNG & flip `enabled: true`. |
| `sky_shooting_star` | `weather/shooting_star.png` | `24×24` | 2 | `48×24` | `Parked` (`enabled: false`, coded CSS pixel fallback) — `SkyBackdrop` (`night`, `clear`/`snow`; exterior, rooftop & subtle in window). | `4 fps`, pre-angled **`45°` down-right** (head bottom-right, tail top-left). Drop PNG & flip `enabled: true`. |

---

## Audio UI (`audio/`, 4 slots)

> Wired via `AudioIcon`, `DeckPlayerSprite`, and `.pixel-slider` inside `src/components/SoundSystem.tsx` and `src/index.css` with inline Lucide/CSS fallbacks on load error.

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | Rendered Size (Scale) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| `deck_player` | `audio/deck_player.png` | `16×16` | 4 | `64×16` | `32×32px` (`2×`) | `Wired (live)` — Dark espresso display in collapsed bar & Mixer drawer. | Frame 0 idle/paused/reduced-motion; Frames 1–3 playing loop (`~220ms`/frame). |
| `audio_controls` | `audio/audio_controls.png` | `16×16` | 7 | `112×16` | `16×16px` (`1×`) | `Wired (live)` — `AudioIcon` transport & header buttons. | `0` Play, `1` Pause, `2` Next (mirrored for Prev), `3` Shuffle, `4` Speaker On, `5` Speaker Muted, `6` Mixer. |
| `ambience_icons` | `audio/ambience_icons.png` | `16×16` | 4 | `64×16` | `16×16px` (`1×`) | `Wired (live)` — `AudioIcon` 4-row `ROOM SOUNDS` Mixer buttons. | `0` Rain, `1` Storm, `2` Wind, `3` Crackle (dimmed when inactive/muted). |
| `slider_knob` | `audio/slider_knob.png` | `8×12` | 1 | `8×12` | `16×24px` (`2×`) | `Wired (live)` — `.pixel-slider` Music + 4 Ambience range thumbs. | Crisp `image-rendering: pixelated` thumb centered vertically across WebKit & Firefox. |

---

## UI Icons (`ui/`, 25 slots)

> **Weather Mapping (`WEATHER_TO_SPRITE_ID`):** `DAY` → `icon_weather_day`, `DUSK` → `icon_weather_dusk`, `NIGHT` → `icon_weather_night`, `RAIN` → `icon_weather_rain`, `SNOW` → `icon_weather_snow`, `STORM` → `icon_weather_storm`.
> **Top-right Atmosphere Cycle Strip:** `atmosphere_icons` (`ui/atmosphere_icons.png`, `96×16` = 6× `16×16` frames) wired via `<AtmosphereIcon />` in `TowerExteriorView.tsx` & `RoomInteriorView.tsx` (`0` DAY, `1` DUSK, `2` NIGHT, `3` RAIN, `4` SNOW, `5` STORM).

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Strip PNG Size | `WEATHER_TO_SPRITE_ID` | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| `atmosphere_icons` | `ui/atmosphere_icons.png` | `16×16` | 6 | `96×16` | all 6 | `Wired (live)` — `<AtmosphereIcon />` on top-right weather button in `TowerExteriorView.tsx` & `RoomInteriorView.tsx` (`16×16px`, `1×`, Lucide fallback). | Combined horizontal strip: `0` DAY, `1` DUSK, `2` NIGHT, `3` RAIN, `4` SNOW, `5` STORM. |
| `credits_icon` | `ui/credits_icon.png` | `16×16` | 4 | `64×16` | — | `Wired (live)` — Floating Credits trigger on `ROOFTOP` banner in `TowerExteriorView.tsx` (`32×32px` at `2×` inside `44×44px` tap target, `800ms`/frame, pauses Frame 0 on reduced motion, pixel `i` fallback). | Animated portrait icon strip (`enabled: true`). |
| `icon_heart` | `ui/icon_heart.png` | `12×12` | 1 | `12×12` | — | `Wired (live)` — `RooftopView.tsx` reaction button (`15×15`). *(Mismatch: floating Tap-to-Pet heart particle in `RoomInteriorView.tsx` is still an inline SVG.)* | Rooftop reaction + floating pet heart particle. |
| `icon_sparkle` | `ui/icon_sparkle.png` | `12×12` | 1 | `12×12` | — | `Wired (live)` — `RooftopView.tsx` reaction button (`15×15`). *(Mismatch: floating Tap-to-Pet sparkle particle in `RoomInteriorView.tsx` is still an inline SVG.)* | Rooftop sparkle reaction + desk buddy pet sparkle. |
| `icon_laugh` | `ui/icon_laugh.png` | `12×12` | 1 | `12×12` | — | `Wired (live)` — `RooftopView.tsx` reaction button (`15×15`). | Rooftop laugh reaction icon. |
| `icon_mail` | `ui/icon_mail.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` visitor `SLIP NOTE` button (`16×16`). | Private mail / Slip Note button icon. |
| `icon_knock` | `ui/icon_knock.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` visitor `KNOCK` button (`16×16`). | Door Knock button icon. |
| `icon_star_filled` | `ui/icon_star_filled.png` | `10×10` | 1 | `10×10` | — | `Wired (live)` — `SheetsAndModals.tsx` Bookshelf rating (`17px` / `20px`). | Filled rating star in Bookshelf modal. |
| `icon_star_empty` | `ui/icon_star_empty.png` | `10×10` | 1 | `10×10` | — | `Wired (live)` — `SheetsAndModals.tsx` Bookshelf rating (`17px` / `20px`). | Empty rating star in Bookshelf modal. |
| `icon_weather_day` | `ui/icon_weather_day.png` | `16×16` | 1 | `16×16` | `DAY` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: DAY. |
| `icon_weather_dusk` | `ui/icon_weather_dusk.png` | `16×16` | 1 | `16×16` | `DUSK` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: DUSK. |
| `icon_weather_night` | `ui/icon_weather_night.png` | `16×16` | 1 | `16×16` | `NIGHT` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: NIGHT. |
| `icon_weather_rain` | `ui/icon_weather_rain.png` | `16×16` | 1 | `16×16` | `RAIN` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: RAIN. |
| `icon_weather_snow` | `ui/icon_weather_snow.png` | `16×16` | 1 | `16×16` | `SNOW` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: SNOW. |
| `icon_weather_storm` | `ui/icon_weather_storm.png` | `16×16` | 1 | `16×16` | `STORM` | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header weather toggle icon: STORM. |
| `icon_sound_on` | `ui/icon_sound_on.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header audio toggle icon when unmuted. |
| `icon_sound_off` | `ui/icon_sound_off.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `TowerExteriorView.tsx` & `RoomInteriorView.tsx` header (`16×16`). | Header audio toggle icon when muted. |
| `icon_palette` | `ui/icon_palette.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` owner header button (`16×16`). | Room palette customize button icon. |
| `icon_music` | `ui/icon_music.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` bottom Lo-Fi bar `CHANGE`/`VIBE` button (`14×14`). | Lo-Fi vibe picker button icon. |
| `icon_elevator_up` | `ui/icon_elevator_up.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` header (`16×16`). | Room elevator UP arrow button icon. |
| `icon_elevator_down` | `ui/icon_elevator_down.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `RoomInteriorView.tsx` header (`16×16`). | Room elevator DOWN arrow button icon. |
| `loading_icon` | `ui/loading_icon.png` | `16×16` | 4 | `64×16` | — | `Wired (live)` — `<LoadingSprite />` in `App.tsx` startup loader (`3×` = `48×48px`, `steps(4)` at `0.8s`/loop = `200ms`/frame, holds Frame 0 under `prefers-reduced-motion`, fallback: pulsing yellow square). | Animated startup loading spinner (`enabled: true`). |
| `tip_jar` | `ui/tip_jar.png` | `16×16` | 4 | `64×16` | — | `Wired (live)` — `<TipJarSprite />` in `CreditsModal.tsx` `SUPPORT` tab (`4×` = `64×64px`, `steps(4)` at `3.0s`/loop = `750ms`/frame, holds last frame under `prefers-reduced-motion`). | Marji looking shocked at a coin (`enabled: true`). |
| `drop_gift_plus` | `ui/drop_gift_plus.png` | `16×16` | 1 | `16×16` | — | `Wired (live)` — `<DropGiftPlusIcon />` on visitor desk green cloth in `RoomInteriorView.tsx` (`enabled: true`, `32×32px` at `2×` beside waiting gift with zero CSS border/bg). | Golden 3D pixel `+` icon (`16×16` transparent RGBA, `0` partial alpha, bbox `x=1..15, y=1..15`, `?v=1`). |
| `drop_gift_button` | `ui/drop_gift_button.png` | `48×18` | 1 | `48×18` | — | `Wired (live)` — Empty-cloth visitor `DROP GIFT` button in `RoomInteriorView.tsx` (`enabled: true`, `96×36px` at `2×`, `?v=1`, CSS border/bg/shadow removed). | Blank bevelled slate button (`48×18` transparent RGBA, `0` partial alpha; no baked `+`). Live `#F8F4EC` `DROP GIFT` text centered in flat `#454A4F` face zone (`x=3..44, y=3..14` native = `84×24px` at `2×`). |

---

## Door Stamps / Tarot (`stamps/`, 10 slots; 7 active)

> Pre-registered `18×28` RGBA transparent PNG slots (`public/sprites/stamps/stamp_1.png`..`stamp_10.png`). **`stamp_1`–`stamp_7`** are live (`enabled: true`) as the 7-card Tarot Fortune deck, rendered at exact integer scale (`2×` float, `3×` `54×84px` in Inbox `TAROT` tab, `4×` `72×112px` / `5×` `90×140px` in `TarotRevealModal`). **`stamp_8`–`stamp_10`** remain parked (`enabled: false`, zero network requests).

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Rendered Size (Scale) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `stamp_1` | `stamps/stamp_1.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot I · The Watcher |
| `stamp_2` | `stamps/stamp_2.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot II · The Spire |
| `stamp_3` | `stamps/stamp_3.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot III · The Ember |
| `stamp_4` | `stamps/stamp_4.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot IV · The Hermit |
| `stamp_5` | `stamps/stamp_5.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot V · The Blade |
| `stamp_6` | `stamps/stamp_6.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot VI · The Candle |
| `stamp_7` | `stamps/stamp_7.png` | `18×28` | 1 | `54×84px` (`3×`) / `90×140px` (`5×`) | `Wired (live)` — **enabled** | Tarot VII · The Oracle |
| `stamp_8` | `stamps/stamp_8.png` | `18×28` | 1 | `36×56px` (`2×`) | Parked (`enabled: false`) | Future tarot slot #8 |
| `stamp_9` | `stamps/stamp_9.png` | `18×28` | 1 | `36×56px` (`2×`) | Parked (`enabled: false`) | Future tarot slot #9 |
| `stamp_10` | `stamps/stamp_10.png` | `18×28` | 1 | `36×56px` (`2×`) | Parked (`enabled: false`) | Future tarot slot #10 |

---

## Wall Tiles (`room/walls/`, 5 slots)

> Seamless **opaque** `32×32` PNG tiles (`public/sprites/room/walls/wall_*.png`), repeated at exact `2×` integer scale (`background-size: 64px 64px`, `background-repeat: repeat`, `image-rendering: pixelated`) behind `weatherTint` and the ceiling lamp glow in `RoomInteriorView.tsx`, and previewed live in `CustomizeSheet.tsx` → `STYLE`. Keep colors muted and cozy so books, shelves, window frames, and text stay crisp and readable. While `enabled: false`, each slot renders its built-in pixel SVG fallback pattern with zero network requests.

| Sprite ID | Path (`public/sprites/…`) | Frame Size | Frames | Tiled Render Size (`2×`) | Live Wiring | Note |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `wall_1` | `room/walls/wall_1.png` | `32×32` | 1 | `64×64px` repeat | `Wired (live)` — **enabled** (`?v=1` in CSS URL) | Warm greige vertical wood-panel (`#ABA69B`/`#A39E94`/`#A19C91`, opaque RGBA) |
| `wall_2` | `room/walls/wall_2.png` | `32×32` | 1 | `64×64px` repeat | `Wired (live)` — CSS pixel fallback until enabled | Future wall tile slot #2 (dusty terracotta brick fallback) |
| `wall_3` | `room/walls/wall_3.png` | `32×32` | 1 | `64×64px` repeat | `Wired (live)` — CSS pixel fallback until enabled | Future wall tile slot #3 (soft pale honey planks fallback) |
| `wall_4` | `room/walls/wall_4.png` | `32×32` | 1 | `64×64px` repeat | `Wired (live)` — CSS pixel fallback until enabled | Future wall tile slot #4 (muted slate stone fallback) |
| `wall_5` | `room/walls/wall_5.png` | `32×32` | 1 | `64×64px` repeat | `Wired (live)` — CSS pixel fallback until enabled | Future wall tile slot #5 (soft sage paneling fallback) |

---

## Desk Gifts & Treats (`gifts/`, 12 slots)

> Transparent **`16×16` RGBA** static PNG sprites (`public/sprites/gifts/gift_*.png`), rendered bottom-flush on the right-side green snack cloth of `pc_desk.png` (`x=109..159` native / `218..320px` at `2×`, top rim `y=0`) at exact **`2×` integer scale (`32×32px`)**, in the `DROP GIFT` `3×4` picker (`32×32px`), and in the owner `EAT IT` / `CONFISCATE IT` modal (`4×` = `64×64px`). Keep the base resting on row `y = 15` (bottom-flush) with zero padding/margin scaling.
>
> **Swap-in steps:** Export each `16×16` transparent RGBA PNG to `public/sprites/gifts/<id>.png`, then flip `enabled: true` for that ID in `src/sprites/manifest.ts` (loaded with `?v=1`). While `enabled: false`, each slot renders its built-in `16×16` crisp pixel SVG fallback with zero network requests.

| Sprite ID | Path (`public/sprites/…`) | Label | Kind | Action | Frame Size | Render Scale (`desk` / `modal`) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `gift_juice` | `gifts/gift_juice.png` | Citrus Juice | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_coffee` | `gifts/gift_coffee.png` | Cold Coffee | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_soju` | `gifts/gift_soju.png` | Soju Bottle | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_fries` | `gifts/gift_fries.png` | French Fries | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_pizza` | `gifts/gift_pizza.png` | Pizza Slice | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_sushi` | `gifts/gift_sushi.png` | Sushi Roll | `food` | `EAT IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_bomb` | `gifts/gift_bomb.png` | Tiny Bomb | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_shroom` | `gifts/gift_shroom.png` | Red Shroom | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_sock` | `gifts/gift_sock.png` | Lone Sock | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_cash` | `gifts/gift_cash.png` | Cash Stack | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_cone` | `gifts/gift_cone.png` | Tiny Cone | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |
| `gift_box` | `gifts/gift_box.png` | Gift Box | `gift` | `CONFISCATE IT` | `16×16` | `32×32` / `64×64` (`enabled: true`) |

---

## PWA App Icons (`public/icons/`)

Verified binary RGBA PNG files referenced by `public/manifest.webmanifest` and `index.html`:

| File | Verified Dimensions | File Size | Purpose / Role |
| :--- | :---: | :---: | :--- |
| `public/icons/icon-192.png` | `192×192` | `873 B` | Manifest icon (`purpose: "any"`) — Android/Chrome install & launcher |
| `public/icons/icon-512.png` | `512×512` | `4765 B` | Manifest icon (`purpose: "any"`) — high-res splash / store card |
| `public/icons/icon-512-maskable.png` | `512×512` | `3903 B` | Manifest icon (`purpose: "maskable"`) — adaptive OS masks (keep key art inside the inner **~80%** safe zone; current art uses ~72%) |
| `public/icons/apple-touch-icon-180.png` | `180×180` | `782 B` | `index.html` `<link rel="apple-touch-icon" sizes="180x180">` — iOS Home Screen icon |

- **Republish reminder:** replacing files in `public/icons/` takes effect on devices after **Republishing** the app (and re-installing or waiting for OS icon cache refresh).

---

## Inline / Unregistered Visuals (Not in `manifest.ts` Yet)

These visuals are currently drawn inline in SVG, CSS, or `lucide-react` and require a future code hook (`<SpriteSlot />` + `manifest.ts` entry) before PNG swaps will work:

- **Home screen masthead:** `PixelTowerLogo` (inline pixel SVG in `LandingView.tsx` / `PixelArt.tsx`)
- **Action & header icons (`lucide-react`):**
  - `INSTALL` (`Download` in `LandingView.tsx` and `TowerExteriorView.tsx`)
  - `INVITE` (`Copy` in `TowerExteriorView.tsx` and `RooftopView.tsx`)
  - `•••` Host menu (`MoreHorizontal` in `TowerExteriorView.tsx`)
  - `TOWER` back arrows (`ArrowLeft` in `RoomInteriorView.tsx` and `RooftopView.tsx`)
  - `COLLECT RENT` receipt icon (`Receipt` in `SheetsAndModals.tsx`)
  - Lo-Fi `Play` / `Pause` buttons and volume header icon (`Play`, `Pause`, `Volume2` in `RoomInteriorView.tsx` and `SheetsAndModals.tsx`)
  - Delete trash icons (`Trash2` in `RooftopView.tsx` and `SheetsAndModals.tsx`)
  - Modal close `×` (`X`), edit pencil (`Pencil`), add plus (`Plus`), swap prompt (`RefreshCw`), sent check (`Check`) in `LandingView.tsx`, `CustomizeSheet.tsx`, `SheetsAndModals.tsx`, and `InstallModal.tsx`
- **Status badges, plaques & stamps (HTML/CSS):**
  - `HOST` verified badge, `FOR RENT` vacant plaque, `MY ROOM (unit)` / `CLAIM OPEN` bottom-bar buttons
  - `RENT DUE`, `DUE`, `PAID ✓`, `Already due`, `YOU`, `RECEIPT`, and `STATUS · EDIT` / `STATUS` pills
- **Room & desk props (CSS/HTML):**
  - Hanging lamp cord, side curtains, window mullions & sill, PC monitor screen/stand/speaker, keyboard/cup, desk slab, and 3-bar Lo-Fi equalizer fallback
- **Particles & mood cues (inline SVG / CSS):**
  - Floating Tap-to-Pet particles inside `RoomInteriorView.tsx` (`heart`, `leaf`, `bubble`, `sparkle`) — note `icon_heart` and `icon_sparkle` are only wired on `RooftopView.tsx` right now
  - Mood cues: `zZz` floating badge, green Open-for-Chat pulsing dot, PC flicker overlay, studying amber glint
- **Procedural weather & sky (`SkyBackdrop` in `PixelArt.tsx`):**
  - Stars, clouds, snow eaves/parapet layers, rain streaks, snowflakes, lightning bolts, and storm flash overlays (`sun` & `moon` now use `sky_sun` and `sky_moon`)
