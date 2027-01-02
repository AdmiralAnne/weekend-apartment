# Tiny Apartments

> For friends who can't live close to each other yet..

Most of the internet got a little too loud for me :3 I just wanted a Small Place online that felt warm and fun~

So I made **Tiny Apartments**: a cozy, pixel-art 8-room apartment built as an installable web app (PWA) for a small group of friends. You pick a room, leave nice notes under each other's doors, and listen to lo-fi while u study/work~

Live link: https://tiny-apartment.ai.studio

*(If you're in a rush and just wanna see what's built and what changed, skip straight to the **Changelog**.)*

---

## Why I built it this way

No AI art, no stock, and no bloated asset packs. Every sprite is hand-drawn (by ME!!) in Aseprite as transparent PNGs and rendered with crisp nearest-neighbor integer scaling (`1x`, `2x`, `3x`). The fireworks together are under 3 KB. Weather and particles run on a single `requestAnimationFrame` loop, pause cleanly when the tab is hidden, and respect `prefers-reduced-motion`.

I wanted something that loads fast on an average phone, looks handmade, and runs like butter without throwing a bunch of extra dependencies at it.

---

## Stack & project layout

Built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Web Audio**, and **Firebase / Firestore** (Anonymous Auth + optional Google Sign-In linking, plus a tiny service worker for PWA installs and cache control).

```text
public/
  audio/                       # Lo-fi tracks (track-01..06.mp3) & ambiance/ loops
  icons/                       # Versioned PWA & home-screen icons
  sprites/                     # Hand-drawn PNG strips & ASSET_GUIDE.md
    audio/                     # Radio & player art
    exterior/                  # Tower exterior assets
    gifts/                     # 12 custom Desk Gift sprites & drop button
    pets/                      # 16 companion sprites (incl. Mitski)
    room/                      # Shelf, books, lamp, desk, monitor, window, skyline
      decor/                   # Shelf decor items (room_decor_1, room_decor_2)
      walls/                   # Shared repeating wallpapers (wall_1 to wall_5)
    rooftop/                   # Rooftop props & plants
    ui/                        # Credits portrait, weather icons, loading icon
    weather/                   # Rain, snow, fireworks, parallax clouds, sun, moon; parked: paper_airplane, sky_birds, shooting_star
    # stamps/ not created yet; stamp_1..10 use coded fallbacks
  favicon.ico
  manifest.webmanifest
  manifest-v2.webmanifest      # Cache-busted manifest copy (byte-identical)
  og-preview.png               # 1200x630 pixel-art social link banner
  sw.js                        # Minimal SW (skips /audio/, network-first, caches loading icon)

src/
  audio/                       # Audio engine & track/ambience handling
  components/
    AccountModals.tsx          # Pixel Google G, AccountSyncCard, Switch & SignOut modals
    AtmosphereIcon.tsx         # Weather/time icon component
    CreditsModal.tsx           # Consolidated credits, links & live version readout
    CustomizeSheet.tsx         # ROOM SETTINGS (STYLE & ROOM tabs, account sync)
    ErrorBoundary.tsx          # Runtime error boundary fallback
    InstallModal.tsx           # Browser-aware Android/iOS install guide & desktop tip
    LandingView.tsx            # Create/join tower, CONNECT ACCOUNT & saved towers
    PixelArt.tsx               # SkyBackdrop, cached 3-tone clouds, skyline
    RoomInteriorView.tsx       # Window, shelf, PC, pet, mail slot, hints
    RooftopView.tsx            # Shared rooftop board & QOTD
    SheetsAndModals.tsx        # Editing drawers, DESK & PC, gift, waitlist & host modals
    SoundSystem.tsx            # Mini bar & expandable mixer drawer
    SpriteContactSheet.tsx     # Dev sprite preview sheet
    SpriteSlot.tsx             # Integer-scaled manifest sprite renderer
    TowerExteriorView.tsx      # 8-room tower, string lights, header
    WeatherMenu.tsx            # Decoupled ATMOSPHERE (time of day × weather) menu
    WeatherParticlesCanvas.tsx # Single rAF loop: rain, snow, fireworks
  lib/                         # Auth, Firestore sync, gifts, to-dos, daily prompts & helpers
  sprites/manifest.ts          # Sprite dimensions, frame counts, enable flags
  App.tsx
  index.css                    # Safe areas, touch-action, cloud parallax CSS
  main.tsx
  vite-env.d.ts                # Declares __APP_VERSION__ global type
firestore.rules                # Security rules for towers, gifts, private docs & profiles
package.json                   # Single source of truth for app version
vite.config.ts                 # Injects __APP_VERSION__ from package.json
```

If you're pulling this down to tinker with locally:

```bash
bun install      # or npm install
bun run dev      # or npm run dev
```

You'll want your own Firebase config (`firebase-applet-config.json` / `firestore.rules`) if you plan on hosting a separate tower backend.

---

## Credits & audio

- **Art, UI & code:** MJ ([marjidesigns.super.site](https://marjidesigns.super.site))
- **Music:** Via [Chosic](https://www.chosic.com/free-music/all/), featuring tracks by **Ghostrifter Official** and **Purrple Cat** (royalty-free music for YouTube and social media, free to use even commercially).

---

## Changelog

All notable changes are documented inline here. This project follows [Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/) and [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html). Releases prior to `0.20.0` used two-digit decimal numbering (`0.01` to `0.16`; `0.17` to `0.19` were skipped before adopting SemVer at `0.20.0`) and are preserved below.

### [0.25.32] - 2027-01-02

#### Fixed
- Fixed Voice Note recording randomly freezing mid-clip — added `recorder.onerror` and mic `onended` recovery, `recorder.start(250)` chunk flushing, a resilient `Date.now()` timer, a safe `stop()` watchdog, and platform-aware MIME selection (`audio/mp4` on iOS/Safari, `audio/webm;codecs=opus` on Chromium). Bumped `CACHE_NAME` to `tiny-apartments-v0.25.32` and `package.json` to `0.25.32`.

### [0.25.31] - 2027-01-02

#### Fixed
- Bumped service worker `CACHE_NAME` to `tiny-apartments-v0.25.31` so iPhones evict stale `VoiceNoteModal` chunks; hardened Voice Note data URL normalization, early tiny-clip detection, and `audio/mp4` priority for Android-to-iPhone playback; fixed iOS `MUTE ALL` using `el.muted`; and polished Live Radio `LIVE`/`OFF` status and cleanup. Bumped `package.json` to `0.25.31`.

### [0.25.30] - 2027-01-02

#### Fixed
- Normalized iOS Safari `MediaRecorder` MIME types (`video/mp4` / empty / `application/octet-stream`) to `audio/mp4` before creating the Voice Note blob and data URL, fixing the `"Invalid audio recording format."` send error on iPhone without modifying `firestore.rules`. Bumped `package.json` to `0.25.30`.

### [0.25.29] - 2026-12-31

#### Added
- Added session & onboarding polish — reliable `localStorage` tower/room persistence to prevent duplicate guest accounts, a one-time welcome card explaining the app, a one-time window tap hint for pet/status customization, and a concise iPhone Add to Home Screen tip. Bumped `package.json` to `0.25.29`.

### [0.25.28] - 2026-12-31

#### Changed
- Improved mobile load speed — lazy-loaded secondary views/modals, split `firebase`/`react`/`lucide-react` into separate cached vendor chunks, switched hashed `/assets/` bundles to cache-first in `public/sw.js` (bumped `CACHE_NAME`), made Google Fonts non-render-blocking, removed redundant startup `test/connection` read, parallelized standalone PWA startup fetch, and cleaned unreferenced `public/` leftovers. Bumped `package.json` to `0.25.28`.

### [0.25.27] - 2026-12-31

#### Fixed
- Cleared Voice Note red alert dots, `MAIL SLOT` unread badge, and exterior room notification icon immediately once a voice note is played (`onPlay`). Played notes stay playable inside the `VOICE` tab until their 24-hour expiry or manual deletion. Bumped `package.json` to `0.25.27`.

### [0.25.26] - 2026-12-31

#### Added
- Added Voice Note notification indicators — red alert on the owner's inbox button, live count badge (`1`, `2`, etc.) on the `VOICE` tab, and the existing exterior message notification icon on rooms with active voice notes. Bumped `package.json` to `0.25.26`.

### [0.25.25] - 2026-12-30

#### Added
- Replaced the duplicate `LEAVE TAROT` button with a 24-hour expiring `VOICE NOTE` button (Tarot remains inside `SLIP NOTE`). Added low-bitrate `MediaRecorder` recording (max 20s, WebM/MP4) stored in Firestore with automatic 24-hour expiry filtering. Bumped `package.json` to `0.25.25`.

### [0.25.24] - 2026-12-30

#### Added
- Added Live Radio mode inside the Mixer with 3 preset internet radio streams (`Retro Radio`, `Lofi Radio`, and `Squad Radio`) wired to Play/Pause, Next/Previous, and volume controls alongside existing local tracks. Bumped `package.json` to `0.25.24`.

### [0.25.23] - 2026-12-30

#### Changed
- Pre-launch polish: bumped `public/sw.js` `CACHE_NAME` to `tiny-apartments-v0.25.23`, synced `public/manifest-v2.webmanifest` `theme_color` to `#F6F1E3`, added safe-zone padding to `public/icons/icon-512-maskable.png`, disabled missing `unit_wall_tile` in `src/sprites/manifest.ts`, and added `public/_redirects` for Cloudflare SPA deep-link routing. Bumped `package.json` to `0.25.23`.

### [0.25.22] - 2026-12-30

#### Changed
- Polished mobile and desktop PWA metadata in `index.html` and the web manifest with matching cream `theme_color`/`background_color`, `viewport-fit=cover`, Apple/mobile web app tags, and verified root-relative icon paths. Bumped `package.json` to `0.25.22`.

### [0.25.21] - 2026-12-30

#### Changed
- Permanently removed remaining legacy inline SVG and procedural fallbacks for enabled PNG-backed UI sprites (`credits_icon`, `string_lights`, `parapet_cornice`, `parapet_snow`, `rooftop_plant`, `loading_icon`, `ceiling_lamp`, `bookshelf_frame`, `drop_gift_plus`, `atmosphere_icons`, `audio_controls`, `ambience_icons`, `deck_player`, `sky_paper_airplane`, `sky_birds`, `stamp_1`–`stamp_7`, and all 12 `gift_*` sprites) and added eager loading/decoding on above-the-fold tower UI sprites so slow networks never flash legacy SVGs while disabled slots retain their fallbacks. Bumped `package.json` to `0.25.21`.

### [0.25.20] - 2026-12-30

#### Changed
- Audited and optimized `public/sw.js` with cache-first loading for `/sprites/**` and `/fonts/**`, network-first HTML navigations, Firebase/Auth bypass rules, and automatic old-cache cleanup tied to `v0.25.20`. Bumped `package.json` to `0.25.20`.

### [0.25.19] - 2026-12-30

#### Changed
- Permanently removed legacy inline SVG pet fallbacks across the app so all rooms and pickers exclusively render the new PNG pet sprites (`public/sprites/pets/*.png`) with zero SVG fallback flash on slow networks. Bumped `package.json` to `0.25.19`.

### [0.25.18] - 2026-12-30

#### Added
- Added pet **`Ginger`** (`public/sprites/pets/ginger.png`, `id: 'ginger'`) to `src/sprites/manifest.ts`, pet types/options/picker/room rendering, `ASSET_GUIDE.md`, and `firestore.rules` `isValidPet()`. **(Manual publish of `firestore.rules` in Firebase Console required for `'ginger'` to pass full-unit validations.)** Bumped `package.json` to `0.25.18`.

### [0.25.17] - 2026-12-30

#### Changed
- Restored **`Space Mono`** (`400`/`700`/`400 italic`) alongside `Silkscreen` in `index.html` and mapped `--font-body`/`--font-mono` (via `--font-simple`) back to `Space Mono` in `src/index.css` so Rooftop answers, QOTD prompts, textareas, Tarot fortunes, music titles, artist names, rent answers, and modal copy render in readable monospace while keeping **`Silkscreen`** strictly on short headers, tabs, badges, and buttons. Bumped `package.json` to `0.25.17`.

### [0.25.16] - 2026-12-30

#### Added
- Added pet **`Yuri`** (`public/sprites/pets/yuri.png`, `id: 'yuri'`) to `manifest.ts`, pet options/picker/room rendering, `ASSET_GUIDE.md`, and `firestore.rules` `isValidPet()`.

#### Fixed
- Confirmed `firestore.rules` `units/{unitId}` Action 3 (visitor knock/tarot update) is decoupled from full-document `isValidUnit()` so new pets and legacy room fields cannot break `LEAVE TAROT`, and updated `CRITTERS ({critters.length})` in the pet picker. **(Manual publish in Firebase Console required for `'yuri'` in `isValidPet()`.)** Bumped `package.json` to `0.25.16`.

### [0.25.15] - 2026-12-30

#### Changed
- Reverted active `:root` font variables from `m5x7` back to Google Fonts **`Silkscreen`** (`400`/`700`) and restored pre-`0.25.13` component text sizes (keeping the centralized CSS variable block in `src/index.css` and leaving `public/fonts/pixel_operator/` and `public/fonts/m5x7/` on disk as optional assets). Bumped `package.json` to `0.25.15`.

### [0.25.14] - 2026-12-30

#### Changed
- Switched the centralized `:root` font variables in `src/index.css` from `Pixel Operator` to self-hosted **`m5x7`** (`public/fonts/m5x7/m5x7.ttf`, keeping `pixel_operator/` as backup) and snapped UI/body text sizes onto `m5x7`'s crisp `16px` native grid for clearer small-screen readability. Bumped `package.json` to `0.25.14`.

### [0.25.13] - 2026-12-30

#### Changed
- Replaced Google Fonts `Silkscreen` with self-hosted **Pixel Operator** (`public/fonts/pixel_operator/`, CC0 `LICENSE.txt`), centralized all typography under `:root` CSS variables (`--font-main`, `--font-display`, `--font-ui`, `--font-body`, `--font-mono`) in `src/index.css` mapped into Tailwind classes, and bumped cramped micro-labels for crisp `360px` readability. Bumped `package.json` to `0.25.13`.

### [0.25.12] - 2026-12-30

#### Changed
- Slowed the `TipJarSprite` animation in `CreditsModal`'s `SUPPORT` tab from `durationSec={1.2}` to `durationSec={3.0}` (`0.75 s` per frame, `~1.33 fps`) and updated `ASSET_GUIDE.md`. Bumped `package.json` to `0.25.12`.

### [0.25.11] - 2026-12-30

#### Added
- Registered the 4-frame animated `tip_jar` sprite (`public/sprites/ui/tip_jar.png`, Marji looking shocked at a coin) in `src/sprites/manifest.ts` and mounted it above `BUILDING MAINTENANCE FUND~` inside the `SUPPORT` tab of `CreditsModal` (`scale={4}`, `durationSec={1.2}`, `reducedMotionFrame="last"` to match `loading_icon`). Bumped `package.json` to `0.25.11`.

### [0.25.10] - 2026-12-30

#### Added
- Enabled `stamp_5.png`–`stamp_7.png` (`V · The Blade`, `VI · The Candle`, `VII · The Oracle`), expanding the live Tarot Fortune deck from 4 to 7 cards (`stamp_8`–`stamp_10` remain parked at `enabled: false`).

#### Changed
- Updated `ACTIVE_STAMP_CARDS` / `ASSET_GUIDE.md` so random draws and the Inbox `X / 7 COLLECTED` counter scale to 7 cards automatically. Bumped `package.json` to `0.25.10` (zero `firestore.rules` changes).

### [0.25.9] - 2026-12-30

#### Added
- Enabled `stamp_1.png`–`stamp_4.png` (`I · The Watcher`, `II · The Spire`, `III · The Ember`, `IV · The Hermit`), added the CSS-only **`TarotRevealModal`** (`5×`/`4×` pixelated card with shake + pixel-square sparkle burst), and added local unseen `NEW` tracking (`tiny_apts_seen_tarots_v1`).

#### Changed
- Limited live random draws to the 4 active tarot cards (with safe fallback for legacy stamp keys), upgraded `DOOR STAMP` to `DOOR TAROT` / `LEAVE TAROT`, and redesigned the Inbox `STAMPS` tab as **`TAROT`** reading cards showing full fortune text and a dynamic `X / 4 COLLECTED` counter. Bumped `package.json` to `0.25.9`.

#### Fixed
- **Rules Hardening (`firestore.rules`):** Decoupled **Action 3** (`units/{unitId}` visitor knock / tarot update) from full-document `isValidUnit()` so it validates only `knocks`, `lastKnockedAt`, `lastKnockedByName`, and `updatedAt` (non-owner, occupied unit, `1..1000000` int cap with legacy `get('knocks', 0)` default, `request.time` timestamps, `1..14` char name). Must be manually published in Firebase Console (`Firestore Database -> Rules -> Publish`).

### [0.25.8] - 2026-12-29

#### Fixed
- Moved the **Building Maintenance Fund** card into a dedicated **`SUPPORT`** tab (`CREDITS | FEEDBACK | SUPPORT`) in `CreditsModal.tsx`, added `shrink-0` to prevent flexbox clipping, and added `min-h-0 flex-1` with slim scrollbar styling on the modal body so nothing clips above the version footer. Bumped `package.json` to `0.25.8`.

### [0.25.7] - 2026-12-29

#### Added
- Added the **Building Maintenance Fund** support card inside `CreditsModal` (`src/components/CreditsModal.tsx`) with `₹49` (coffee), `₹149` (electricity bill), and custom-amount Razorpay links opening safely in new tabs (no SDK, zero backend/rules changes, reserved comment spot for a future 4-frame Tip Jar sprite). Bumped `package.json` to `0.25.7`.

### [0.25.6] - 2026-12-29

#### Fixed
- **Mobile Ambient Audio Unlock & Load Race (`src/audio/ambience.ts`, `src/audio/audioStore.tsx`, `src/components/SoundSystem.tsx`):** Fixed `ROOM SOUNDS` staying silent on Android/mobile by unlocking `AudioContext` synchronously inside `toggleAmbienceLayer` (with a one-time silent wake sample), fetching/decoding user-gesture layers in parallel with `ctx.resume()` instead of blocking on `ctx.state === 'running'`, re-running full sync whenever `statechange` transitions to `'running'`, validating `Content-Type` against `text/html` SPA fallbacks, resolving URLs via `BASE_URL`, allowing manual OFF→ON toggles to retry failed layers, guarding auto-mount weather sync with `navigator.userActivation.isActive` (zero pre-gesture fetches), and showing tiny inline `...` / `!` status indicators on layer buttons. Bumped `package.json` to `0.25.6`.

### [0.25.5] - 2026-12-29

#### Changed
- **Real Ambient Audio Loops (`src/audio/ambience.ts`):** Replaced procedural Web Audio pink/brown noise synthesis and the scheduled thunder timer with lazy-fetched, `decodeAudioData`-cached seamless `AudioBufferSourceNode` loops from `public/audio/ambiance/` (`rain.mp3` `1.03 MiB` / `89.95 s`, `storm.mp3` `0.93 MiB` / `121.34 s`, `wind.mp3` `0.79 MiB` / `103.58 s`, `crackle.mp3` `0.99 MiB` / `32.33 s`; `3.73 MiB` total). Fetches strictly on first enable once `AudioContext` is running (zero downloads on page load, in-flight deduplication, silent cache on stale toggle/mute), trims `0.06 s` MP3 encoder padding at loop seams, recalibrates `TARGET_GAIN` (`0.85` / `0.9`), and preserves `weatherSync`, `cracklePinned`, `MUTE ALL`, `tiny_apts_audio_v1`, `DynamicsCompressorNode`, and `public/sw.js` `/audio/` bypass. Bumped `package.json` to `0.25.5`.

### [0.25.4] - 2026-12-29

#### Changed
- Renamed user-facing pet display names from `Calico Cat` → **Suki** and `Black Cat` → **Loki** across the UI, accessibility labels, and asset docs (kept internal pet IDs, Firestore keys, `firestore.rules`, and PNG filenames untouched for full backward compatibility). Bumped `package.json` to `0.25.4`.

### [0.25.3] - 2026-12-29

#### Added
- Added animated pet **Mitski** (`public/sprites/pets/mitski.png`, `32×16`, 2 frames of `16×16`), registered in `src/sprites/manifest.ts` and selectable in the windowsill pet picker.

#### Changed
- Added `'mitski'` to the `isValidPet` allowlist in `firestore.rules` (requires manual rules republish), synced `ASSET_GUIDE.md` manifest totals (`113` total / `75` enabled / `38` disabled), updated the `pets/` tree count, and bumped `package.json` to `0.25.3`.

### [0.25.2] - 2026-12-29

#### Fixed
- Removed the asymmetric left vertical thread stem and indent on Rooftop `BOARD` so QOTD Question Header Cards and pastel answer cards stack symmetrically full-width. Added a `0.23.0` cutover check in `resolveQotdPromptIndex` (`src/lib/dailyPrompts.ts`) and included `promptIndex` in the thread grouping key (`src/components/RooftopView.tsx`) so pre-`0.23.0` daily `QOTD` notes no longer merge into `0.23.0+` 3-day threads sharing the same date tag. Bumped `package.json` to `0.25.2`.

### [0.25.1] - 2026-12-29

Grouped Rooftop `BOARD` `QOTD` answers under shared Question Header Cards and added explicit pixel `VISIT` / `MY ROOM` action buttons on Rooftop `RESIDENTS` rows.

#### Added
- **Prompt Index & Legacy `QOTD` Resolution (`src/lib/dailyPrompts.ts`):** Exposed `promptIndex` and appended a compact `#{promptIndex}` token on newly posted `QOTD` prefixes (`[QOTD · MMM D #idx] `, composer cap adjusts cleanly to keep `body <= 140` with zero `firestore.rules` changes). Added `resolveQotdQuestion()` and upgraded `parseQotdNoteBody()` to handle new indexed tags, legacy `QOTD · MMM D` tags (with Dec→Jan year wraparound), and plain `CUSTOM` notes.

#### Changed
- **Grouped `QOTD` Threads (`src/components/RooftopView.tsx`):** Grouped replies sharing the same `QOTD` question under one Question Header Card (`{tag}` + `{N} ANSWER(S)` + bold question text) connected via a subtle left stem to the pastel answer cards below, removing redundant per-card `QOTD` badges while keeping standalone `CUSTOM` notes and all three One-Tap Reactions intact.
- **Explicit `RESIDENTS` Buttons (`src/components/RooftopView.tsx`):** Converted row containers from `<button>` to `<div>` (zero nested buttons) and replaced the faint right-edge `→` glyph with crisp pixel-bordered `VISIT {unitId} →` (`#FFE194`) / `MY ROOM →` (`#FFFDF7`) buttons matching `MAIL SLOT` `INBOX`, keeping `nowWatching` full-width beneath. Bumped `package.json` to `0.25.1`.

### [0.25.0] - 2026-12-29

Added a `"Currently Into"` Residents directory on the Rooftop, a quiet `RECENT VISITORS` strip in `MAIL SLOT` → `STAMPS`, and swappable ambient elements inside `SkyBackdrop` with zero extra Firestore reads or rule changes.

#### Added
- **Rooftop `"Currently Into"` Directory (`src/components/RooftopView.tsx`):** Added a compact `BOARD` | `RESIDENTS (N)` tab switcher reusing already-loaded `units` (zero extra reads). Lists occupied rooms sorted by unit ID with `nowWatching` text (muted italic fallback: `"currently not amused by anything"`), `YOU` highlight, tap-to-visit navigation, and `"X of 8 rooms occupied"` summary while preserving QOTD, rooftop notes, and all three One-Tap Reactions.
- **Quiet `RECENT VISITORS` Strip (`src/components/SheetsAndModals.tsx`):** Derived the top 6 deduplicated recent visitors directly from loaded `stamps` inside `MAIL SLOT` → `STAMPS` (zero new listeners), with an isolated initials avatar slot ready for future friend face icons, unit ID lookup, and relative timestamps.
- **Ambient `SkyBackdrop` Elements & Parked Sprite Slots (`src/sprites/manifest.ts`, `public/sprites/ASSET_GUIDE.md`, `src/components/PixelArt.tsx`, `src/index.css`):** Registered 3 disabled parked slots (`sky_paper_airplane`, `sky_birds`, `sky_shooting_star`; totals **`112 / 72 / 40`**) wrapped in `SpriteSlot` with pure GPU `transform`/`opacity` keyframes (hidden in `rain`/`storm`, paused/hidden under `prefers-reduced-motion: reduce`, zero blur, zero timers) and crisp coded CSS/SVG pixel fallbacks until PNGs are dropped in and flipped to `enabled: true`.

#### Changed
- **Rooftop Layout & Docs:** Moved the directory into the dedicated `RESIDENTS (N)` tab (removing the duplicate bottom grid from `BOARD`) and bumped `package.json` to `0.25.0`. Left `LandingView`, One-Tap Rooftop Reactions, `firestore.rules`, and `CHRISTMAS_FIREWORKS_ENABLED = true` (through Jan 2027) untouched.

### [0.24.2] - 2026-12-28

Separated the tower exterior header default from the `COLLECT RENT` / rent bill default message.

#### Changed
- **Split Tower Notice vs. Rent Prompt (`src/lib/towerService.ts`, `src/components/SheetsAndModals.tsx`, `src/lib/rentBills.ts`):** Split `DEFAULT_TOWER_NOTICE` (`"Rent due Friday."` for the tower exterior header, new towers, and edit-notice placeholder) from `DEFAULT_RENT_PROMPT` (`"Rent due Friday. Check below for detailed breakdown."` for `COLLECT RENT`, `collectRentBatch`, and `MAIL SLOT` rent bill card fallbacks). Left `LandingView`'s `"RENT DUE WEEKLY"` footer intact. Bumped `package.json` to `0.24.2`.

### [0.24.1] - 2026-12-28

Updated the default rent message copy to match the itemized rent bill card.

#### Changed
- **Default Rent Message (`src/lib/towerService.ts`):** Updated `DEFAULT_TOWER_NOTICE` (shared by `tower.subtitle` and `COLLECT RENT`'s `DEFAULT_RENT_PROMPT`) from `"Rent due Friday. Payable in snacks or one unhinged meme."` to `"Rent due Friday. Check below for detailed breakdown."`. Bumped `package.json` to `0.24.1`.

### [0.24.0] - 2026-12-28

Merged the passive Landlord Receipt card with real `COLLECT RENT` slips so bills render as collapsible dashed paper receipts with deterministic fake-cost breakdowns and an inline recommendation payment input.

#### Added
- **Rent Bills Helper (`src/lib/rentBills.ts`):** Added a pure, deterministic PRNG helper (`buildRentBillBreakdown`, keyed by bill note ID) picking 3 distinct gag charges plus base `Rent` in playful coins with exact totals, plus backward-compatible `parseRentBill`, `formatRentPaymentBody`, `parseRentPayment`, and `getRentPaidNote` helpers fitting inside existing `firestore.rules` limits (`body <= 140`, `rentAnswer <= 120`, zero rule edits).
- **Inline Bill Payment (`src/components/SheetsAndModals.tsx`, `src/App.tsx`):** Added inline **`PAY BILL`** recommendation submission (`text-base sm:text-xs`, `min-h-[38px]`) directly inside unpaid rent-bill cards—updating the real rent slip via `payRentNote`, sending a tagged `[PAID:{shortId}]` **`RENT PAID`** reply note to the landlord's inbox (skipping self-notes so host test bills never hit `permission-denied`), persisting `PAID` state across devices (`rentStatus`/`rentAnswer` + `sentNotes` matching + `localStorage` fallback), and rendering landlord `RENT PAID` replies cleanly with the internal tag stripped.

#### Changed
- **Real `COLLECT RENT` Receipts (`src/components/SheetsAndModals.tsx`):** Replaced the passive `0.23.0` Landlord Receipt banner with real rent bills in the collapsible dashed paper receipt card (`RENT BILL · WK {n}`, `UNPAID` / `PAID` pill, `HIDE` / slim `SHOW` stub persisted per note ID, fake-cost breakdown, no `VISIT` button on bills, `"Landlord moved out — bill waived."` when vacant, and `PAID · {answer}` on the `SENT` tab instead of a hardcoded category). Kept `COLLECT RENT` UX, regular neighbor notes, and `CHRISTMAS_FIREWORKS_ENABLED = true` (through Jan 2027) untouched. Bumped `package.json` to `0.24.0`.

### [0.23.0] - 2026-12-28

Put `sky_moon` and a smaller `1×` sun into `SkyBackdrop`, compacted owner exterior badges to make room for waiting desk gifts, slowed Rooftop prompts to a 3-day UTC cycle, and added a client-side weekly landlord receipt in `MAIL SLOT`.

#### Added
- **Sky Sun & Moon (`src/sprites/manifest.ts`, `public/sprites/ASSET_GUIDE.md`, `src/components/PixelArt.tsx`):** Enabled `sky_moon` (`109 total / 72 enabled / 37 disabled`). Rendered static `1×` (`24×24px`, no spin, zero blur) sun/moon inside `SkyBackdrop` (`z-0`, hidden in `storm`; `100%` clear, `80%` snow, `40%` rain). Placed clear of headers on Tower Exterior/Rooftop (`right-5 top-[68px]` morning/night, `right-6 top-[78px]` dusk) and clipped inside `WINDOW_GLASS_BOUNDS` in Room Interior (`right-3 top-2` / `right-4 top-3`, behind `z-[5]` lighting overlays and `z-[11]` sill/frame). `LandingView`'s `2×` spinning sun stays untouched.
- **Exterior Gift Badge (`src/components/TowerExteriorView.tsx`, `src/App.tsx`):** Added an owner-only compact gift icon+count badge (`GiftBadgeIcon`, `10×10`) wired via a single `subscribeUnitGifts` listener active only on `view === 'tower'` for your own unit (zero N+1 reads, no `firestore.rules` changes).
- **Weekly Landlord Receipt (`src/components/SheetsAndModals.tsx`):** Added a collapsible client-side rent receipt card at the top of the owner's `MAIL SLOT` `INBOX` tab (per-week hide state stored in `localStorage` under `tiny_apts_rent_receipt_hidden_${towerId || 'LOCAL'}_${unitId}_${weekKey}`, zero reads/writes, zero impact on `unreadCount`).

#### Changed
- **Compact Stamp Badge (`src/components/TowerExteriorView.tsx`):** Replaced the wide `N STAMP` pill with a compact `h-[18px] px-[3px] gap-[2px]` badge using a `10×10` pixel stamp icon (`StampBadgeIcon`), matching `[✉ N]` so all owner indicators fit one row on `360px` screens.
- **3-Day Rooftop Prompts (`src/lib/dailyPrompts.ts`, `src/components/RooftopView.tsx`):** Added `PROMPT_ROTATION_DAYS = 3` and `getRooftopPromptCycle()`, rotating `getQuestionOfTheDay()` every 3 UTC days with cycle-start tags and a `DAY {dayInCycle}/3 · NEXT IN {daysLeft}D` label while keeping `parseQotdNoteBody` backward compatible.
- **Versioning & Docs:** Bumped `package.json` to `0.23.0` (displayed live as `v0.23.0` in `CreditsModal`). Left `CHRISTMAS_FIREWORKS_ENABLED = true` untouched through January 2027.

#### Fixed
- **Mail Slot Markup (`src/components/SheetsAndModals.tsx`):** Closed an unclosed `</div>` wrapper inside the `mailTab === 'inbox'` block (`lines 2307–2308`).

### [0.22.5] - 2026-12-28

Added a slow, GPU-only rotation to the Home screen `sky_sun` sprite.

#### Added
- **Home Screen Sun Rotation (`src/index.css`, `src/components/LandingView.tsx`):** Added a slow `60s` GPU-only CSS rotation (`.sun-spin-slow`, `@keyframes sun-spin`) to the Home screen `sky_sun` sprite (`48×48px`), pausing automatically under `prefers-reduced-motion: reduce`. Bumped `package.json` to `0.22.5`.

### [0.22.4] - 2026-12-28

Registered custom `24×24` hand-drawn sun and moon sprites and swapped the coded Home screen sun for `sky_sun`.

#### Added
- **Celestial Sprites (`public/sprites/weather/`, `src/sprites/manifest.ts`, `public/sprites/ASSET_GUIDE.md`):** Registered 1-frame `24×24` hand-drawn `sun.png` (`sky_sun`, `enabled: true`) and `moon.png` (`sky_moon`, `enabled: false` parked for future use), updating registry totals to `109 / 71 / 38`. Added reusable `CelestialSprite` wrapper (`src/components/PixelArt.tsx`) using `SpriteSlot` with integer `1×` / `2×` / `3×` scaling (`24px` / `48px` / `72px`) and zero blur.

#### Changed
- **Home Screen Sun (`src/components/LandingView.tsx`):** Replaced the coded top-left sun with `<CelestialSprite kind="sun" scale={2} />` (`48×48px`), offset inside `safe-area-inset` (`top: calc(env(safe-area-inset-top) + 0.75rem)`, `left: calc(env(safe-area-inset-left) + 0.75rem)`) and layered behind drifting clouds. Bumped `package.json` to `0.22.4`.

### [0.22.3] - 2026-12-28

Fixed Google-linked sessions dropping back to `CONNECT ACCOUNT` after closing and reopening the installed PWA.

#### Fixed
- **PWA Auth Hydration Race (`src/lib/auth.ts`, `src/App.tsx`):** Added a single-flight `ensureSignedIn()` helper that awaits `auth.authStateReady()` and re-checks `auth.currentUser` before calling `signInAnonymously(auth)`, stopping cold reloads from overwriting a persisted Google session before IndexedDB finishes hydrating. Switched the listener from `onAuthStateChanged` to `onIdTokenChanged`.
- **Durable Persistence (`src/lib/firebase.ts`):** Added `createDurableAuth()` using `initializeAuth` with `[indexedDBLocalPersistence, browserLocalPersistence]` and `browserPopupRedirectResolver` (HMR-safe fallback to `getAuth(app)`).
- **Google-Linked Detection & Loading State (`src/lib/auth.ts`, `src/components/LandingView.tsx`):** Added `isGoogleLinked(user)` and `getGoogleEmail(user)` checking `providerData` (`providerId === 'google.com'`) rather than relying only on top-level `user.email`, and showed `CHECKING ACCOUNT...` while `!authReady` to avoid flashing `CONNECT ACCOUNT` on boot.
- **Versioning:** Bumped `package.json` to `0.22.3` (displayed live as `v0.22.3` in `CreditsModal`).

### [0.22.2] - 2026-12-28

Added `nowWatching` cleanup on move-out and eviction so departing residents' text is cleared in Firestore.

#### Fixed
- **Room Turnover Cleanup (`src/lib/towerService.ts`):** Added explicit `nowWatching: ''` resets to both `moveOutUnit` (line 778) and `hostEvictUnit` (line 816) instead of `deleteField()`, avoiding legacy `unit.games[0]` resurfacing when a room is reclaimed. Already permitted by existing `firestore.rules` (`isValidUnit`), with no rule republish required.
- **Versioning:** Bumped `package.json` to `0.22.2` (displayed live as `v0.22.2` in `CreditsModal`).

### [0.22.1] - 2026-12-28

Hardened the account-switch warning modal so switching from an anonymous session clearly lists any rooms or hosted towers being left behind.

#### Changed
- **Account Switch Safeguard (`src/components/AccountModals.tsx`, `src/App.tsx`):** Upgraded `SwitchAccountModal` to display the target Google email and a deduplicated, scrollable list (`LeavingTowerSummary`, merging in-memory `tower`/`units` with `twu_saved_towers`) of hosted towers (`HOST` badge) and occupied units (`{unitId} · {ownerName}`). Added a required acknowledgment checkbox (`min-h-[40px]`, reset on every open/close/target change) and coral `#C94436` styling on `SWITCH ACCOUNT` only when ownership is at risk; fresh anonymous browsers keep the single-tap flow. Zero extra Firestore reads and never calls `anonymousUser.delete()` or `moveOutUnit()`.
- **Versioning:** Bumped `package.json` to `0.22.1` (displayed live as `v0.22.1` in `CreditsModal`).

### [0.22.0] - 2026-12-28

Added optional Google Sign-In linking for cross-device account sync, saved-tower syncing, `ROOM SETTINGS` cleanup, and fixed the `LEAVE STAMP` amber knock dot.

#### Added
- **Google Account Sync:** Optional pixel-styled **`CONNECT ACCOUNT`** button (and `SYNCED` card) right on `LandingView` alongside `CREATE TOWER` and `JOIN BY CODE`, plus a matching `ACCOUNT SYNC` panel inside `ROOM SETTINGS`. Uses `linkWithPopup` synchronously on click (keeping the exact same `uid` when linking an anonymous session) with a clean 0-tower empty state on Home.
- **Saved Towers Sync:** Raised `twu_saved_towers` (`src/lib/savedTowers.ts`) from 6 to 25 entries and synced per user at `/users/{userId}/private/profile`. Linking merges local towers once (`!fromCache` guarded); switching loads the Google account's profile as authoritative without mixing in anonymous test towers.
- **Safe Switching & Sign-Out:** Added pixel `SwitchAccountModal` and `SignOutModal` (`src/components/AccountModals.tsx`; warns if the current anonymous session owns a unit, holds the pending credential in a React ref only, never calls `anonymousUser.delete()`, and returns cleanly to a fresh anonymous session). Both handle phone Back (`popstate`) via `App.tsx`.

#### Changed
- **Breaking (Setup):** Added `/users/{userId}/private/profile` (`isValidPrivateProfile`, max 25 towers) to `firestore.rules`. Before testing live: enable **Google** in Firebase Console (Authentication → Sign-in method, keep Anonymous on), confirm authorized domains, and publish the updated `firestore.rules`.
- **Room Header & Settings:** Renamed `CUSTOMIZE ROOM` to `ROOM SETTINGS` (`CustomizeSheet.tsx`), swapped the top-right palette button to a `16×16` pixel settings gear (`aria-label="Room settings"`), and bumped `package.json` to `0.22.0` (displayed live in `CreditsModal`).
- **Auth Lifecycle:** All Firestore listeners cleanly tear down and re-bind on `uid` changes so stale snapshots cannot overwrite incoming account state.
- **Docs:** Cleaned up `README.md` (deduplicated `0.20.0`, fixed release order, updated `[Unreleased]`, fixed project tree & `firebase-applet-config.json` path, fixed typo, and noted skipped `0.17` to `0.19`).

#### Removed
- **Room Settings:** Removed the redundant `STATUS` input and 6 preset pills from the `ROOM` tab (`SAVE ROOM` explicitly omits `status` so the window status editor stays the single source of truth).

#### Fixed
- **Amber Knock Dot:** Updated `leaveDoorStamp`'s transaction (`src/lib/towerService.ts`) to also update `unitRef` (`knocks + 1`, `lastKnockedAt: serverTimestamp()`, `lastKnockedByName`, `updatedAt`) when visiting another occupied room, lighting up the `0.20.0` 12h amber dot on `TowerExteriorView`.

### [0.21.0] - 2026-12-28

Streamlined `DESK & PC` around a synced `NOW WATCHING` slot and a private global `TO-DO` list with 12-hour auto-archiving, and adopted SemVer (`package.json` version + live readout in `CreditsModal`).

#### Added
- **Desk & PC (`NOW WATCHING`):** Single inline slot (`maxLength: 60`, Save/Enter and `×` clear for owners; read-only `"Nothing set right now."` for visitors), synced across devices on `/towers/{towerId}/units/{unitId}`.
- **Desk & PC (`TO-DO`):** Private, per-user global list synced at `/users/{userId}/private/todos` (hidden from visitors, follows you across towers, isolated from room moves/evictions). Supports quick add, inline edit, check-off, `↑`/`↓` reorder, and delete.
- **Sync & Bounds:** Single-doc storage (`50` active / `200` archived / `80` chars) with `allTimeCompleted` tracking, instant-paint local cache, modal-scoped `onSnapshot` listener (zero idle listeners when closed), optimistic updates with rollback, and one-time guarded migration from legacy `localStorage`.
- **12h Auto-Archive:** Lazy `archiveExpiredTodos()` runs on modal open and discrete saves (no `setInterval` or extra loops), guarded by `!fromCache` and `changed === true`, inside the `ARCHIVE` view (`Archive · N done`, showing saved vs. all-time count when pruned past 200).
- **Versioning:** Added `src/vite-env.d.ts`, `package.json` `"version": "0.21.0"`, and live `v{__APP_VERSION__}` readout in `CreditsModal` via `vite.config.ts`.

#### Changed
- **Breaking:** Updated and published `firestore.rules` to allow optional `nowWatching` (`<= 60` chars) on unit updates and added `/users/{userId}/private/todos` (`request.auth.uid == userId`, bounded schema). `0.20.0` clients remain compatible.
- **Desk & PC:** Replaced the multi-step `0 / 4 GAMES` and `+ ADD GAME` flow in `HotspotModal` and `RoomInteriorView`. Reads use strict definedness (`unit.nowWatching !== undefined`), writing explicit `""` on clear so legacy `unit.games[0]` never resurrects.

### [0.20.0] - 2026-12-27

Wrapped up the 12/12 custom Desk Gift set, decoupled Time of Day from Weather, added Rooftop QOTD, and cleaned up mobile navigation and exterior syncing.

#### Added
- **Desk Gifts (green cloth):** One active gift per visitor on another occupied room (swappable). Owners see an empty cloth (`null`, no self-gifting) and tap waiting gifts to **EAT IT** / **CONFISCATE IT** (permanent `deleteDoc`, FIFO queue `1 of N`). Visitors see `DROP GIFT` when empty or a peek/swap card when occupied (Option 2, no delete controls). Three staggered GPU-only sparkles (`gift-sparkle-a/b/c`, `7.2s`/`9.4s`/`11s`) drift upward with `prefers-reduced-motion` support.
- **All 12/12 Custom Gift Sprites (`public/sprites/gifts/`, `16×16` RGBA):** `gift_juice`, `gift_coffee`, `gift_soju`, `gift_fries`, `gift_pizza`, `gift_sushi`, `gift_bomb`, `gift_shroom`, `gift_sock`, `gift_cash`, `gift_cone`, `gift_box`. Manifest totals: `107 total / 70 enabled / 37 disabled`.
- **Gift Stack & Button Art:** Non-squished `32×32px` flat `bottom: 0` max-3 FIFO stack; custom `drop_gift_button.png` (`48×18` native / `96×36` at `2×`, centered `9px` Silkscreen `DROP GIFT`, `mb-[2px]` lift; `drop_gift_plus.png` parked on disk).
- **Decoupled `ATMOSPHERE` Menu:** Split Time of Day (`auto | morning | dusk | night`) and Weather (`clear | rain | storm | snow`), saved in `tiny_apts_atmosphere_v2`, boundary-aligned `AUTO` updates (no `setInterval`), `popstate` closing, and dusk/night tinted snow with `WebkitMaskImage` clipping.
- **Rooftop `QOTD` & Host Notice:** `QOTD` vs `CUSTOM` toggle powered by 60 UTC-rotated prompts (`src/lib/dailyPrompts.ts`, prefix-aware 140-char budget), plus host-only Rent Due string (`tower.subtitle`, `<= 64` chars, default `"Rent due Friday. Payable in snacks or one unhinged meme."`).
- **Live Laptop Screen:** Idle laptops show a local 24h `HH:MM` clock with blinking cursor (minute-aligned `setTimeout`) plus 5 staggered CSS equalizer bars when music plays.
- **Room, Window & Wall Set:** Hand-drawn `pc_desk.png` (`166×16`), `pc_monitor.png`, `window_frame.png`, `skyline_base.png`, `skyline_lights.png`, scalloped `WindowSnowSill` parapet snow, and `wall_1` to `wall_5` (`32×32` shared wallpapers).
- **Exterior & Install Polish:** 12h amber knock dot (`unit.lastKnockedAt`), explicit tower header Home button, and a one-line desktop always-on-top tip in `InstallModal` (e.g., PowerToys).

#### Changed
- **Breaking (`firestore.rules`):** Published the final 12-item `isValidGiftId` allowlist (on `create` and `update`) and host-only `tower.subtitle` rule (`<= 64` chars).
- **Tower Exterior:** Synced `unit.wallTile` (`wall_1` to `wall_5`, `?v=1`) with shared `resolveWallId()` / `getWallTileTextMeta()` defaults and tightened flat-edged `wallMeta.scrimBg` scrims (zero `blur()`).

#### Removed
- Retired gift IDs, bordered `[+1]` gift stack badge, inline `+` on `DROP GIFT`, dead `unit_wall_tile`, card glow wash, trim strips, and vertical white rain-glass streaks.
- Unused `↑` / `↓` floor-navigation arrows from the room header and procedural dark fallback skyline blocks (`hideFallbackSkyline`) on `TowerExteriorView` and `RooftopView`.

#### Fixed
- **LandingView Sky & Overflow:** Switched to top-anchored `my-auto` scrolling inside `justify-start` with `safe-area-inset-top` open sky, repositioned sun, 5 drifting pixel clouds (`prefers-reduced-motion`), and animated bottom-right credits face opening `CreditsModal`.
- **Navigation & Cleanup:** Added `subscribeUnitGifts` cleanup guards (tower switch / move-out), `popstate` Back handling across Desk Gifts (`gift:drop`, `gift:owner`, `gift:peek`), `CreditsModal`, `ATMOSPHERE`, `SOUND SYSTEM`, and Landing Create/Join flows.
- **Canvas Safeguards:** Confirmed `WeatherParticlesCanvas.tsx` pauses on `document.hidden` (`dt <= 0.05`) and caps `devicePixelRatio <= 2`.

<details>
<summary>Older releases (v0.01 to v0.16)</summary>

#### v0.16 - Door Stamps & 3-tab Mail Slot (Dec 2026)
- Replaced `KNOCK` with **`LEAVE STAMP`** (`stamp_1..10` pre-registered in `manifest.ts` at `18×28` / `36×56` at `2×`, `enabled: false`, `stamps/` folder not created yet, 10 coded vintage postal-stamp fallbacks), GPU-only `@keyframes stamp-float-up`, cooldown, and visitor toasts.
- Stored stamps at `towers/{towerId}/units/{unitId}/stamps/{visitorUid}` (1 doc per neighbor incrementing `visits`) with matching `firestore.rules` privacy checks and cleanup on `moveOutUnit`; kept `knockOnDoor` deprecated (`newKnockCount={0}`).
- Upgraded `MAIL SLOT` to `X visits · Private inbox` with 3 tabs (`INBOX` | `STAMPS` | `SENT`), unread dots, and smart default selection. Registry: `85 total / 14 room / 10 stamps / 45 enabled / 40 disabled`.

#### v0.15 - Seamless walls, slow bulb pulse & v0.1 QA wrap (Dec 2026)
- Removed leftover `z-[1]` procedural wall overlay boxes in `RoomInteriorView.tsx` (lines 286-350) for clean edge-to-edge walls in every mode.
- Added dual CSS `radial-gradient` glow behind `ceiling_lamp.png` (`#FFE49A` / `#FDCD47` / `#FB980E`, hidden in `DAY`) with a slow `7s` GPU pulse (`@keyframes lamp-glow-pulse`, respects reduced motion).
- Finalized decor labels (`Book and Plant`, `GamePad x Sword`), audited rules/caching/safe areas/16px inputs/`<= 660px` fit/sprite parity (zero `console.log`), reset `shelfDecor: []` on `moveOutUnit` / `hostEvictUnit`, added `?v=2` + `:v3` cache-busting on books, and bumped checkbox label to `min-h-[36px]`.

#### v0.14 - Borderless ceiling lamp & weather ON/OFF states (Dec 2026)
- Wired `public/sprites/room/ceiling_lamp.png` (`442 B`, `62×20` 2-frame strip, `31×20` per frame -> `62×40` at `2×`, `topPad: 0`) replacing the old bordered lamp box; kept `desk_lamp` reserved.
- Switched static frame by weather (`DAY` Frame 0 unlit, darker modes Frame 1 lit) with zero looping timers or blur filters. Registry: `75 total / 14 room / 45 enabled / 30 disabled`.

#### v0.13 - Second shelf decor item (`room_decor_2`) (Dec 2026)
- Registered `public/sprites/room/decor/room_decor_2.png` (`589 B`, `28×22` / `56×44` at `2×`, 20 tones, `bottomPad: 0`) in `manifest.ts`, `SHELF_DECOR_OPTIONS`, and `ASSET_GUIDE.md`; verified `360px` mobile plank spacing (`228px` used of `272px`). Registry: `74 total / 13 room / 44 enabled / 30 disabled`.

#### v0.12 - Top shelf revamp, borderless tintable books & decor slots (Dec 2026)
- Replaced flat CSS shelf/books with `bookshelf_frame.png` (`w-[288px]`) and borderless grayscale `book_1` (`11×17`, `129 B`), `book_2` (`11×20`, `127 B`), `book_3` (`13×16`, `125 B`), `book_4` (`10×19`, `129 B`) at `2×` integer scale with cached luminance tinting (`65 / 140 / 217`, `BOOK_TINT_CACHE`, 12-swatch deterministic vintage palette).
- Split shelf into `BOOKS` (left) and `DECOR` (right, up to 2 items), added optional `shelfDecor` (`0..2` slugs matching `^[a-z0-9_]+$`) in `types.ts` and `firestore.rules`, and wired `room_decor_1.png` (flower pot on stacked books).

#### v0.11 - Dog companion & Calico rename (Dec 2026)
- Wired 2-frame `16×16` `public/sprites/pets/dog.png` (`32×16`, `526 B`, `bottomPad: 0`, `fps: 1.5`, `64×64` at `4×`) and updated `firestore.rules` (`isValidPet`) to allow `'dog'`.
- Renamed `Orange Tabby Cat` / `Tabby` / `orange_tabby` to `Calico Cat` / `Calico` / `calico` (`CRITTERS (9)` -> `(10)`), adding `normalizePetType(raw)` while keeping `orange_tabby.png` on disk.

#### v0.10 - Social previews & v0.1 wrap-up (Dec 2026)
- Added `1200×630` `public/og-preview.png` (solid sky background), Open Graph / Twitter / canonical metadata (`?v=2`), and `sw.js` bypass. Verified clean build, lint, and `tsc --noEmit`.

#### v0.09 - Mobile QA & friend-feedback pass
- Verified `viewport-fit=cover`, `100dvh`, `overscroll-behavior: none`, `touch-action: manipulation`, and safe-area offsets on `INSTALL`.
- Bumped 10 mobile inputs/textareas to `16px` (preventing iOS auto-zoom), widened tap targets to `>= 36×36px`, expanded tracklist (`max-h-[162px]`, 4 full rows), added `<= 660px` window height guard, split `InstallModal.tsx` iOS instructions by browser, and added owner-only empty-room cues (`tiny_apts_room_hint_seen_v1`).

#### v0.08 - Parallax pixel clouds & weather icons
- Replaced SVG clouds with `cloud_small.png` (`24×12`) and `cloud_large.png` (`48×20`), cached 3-tone tinting across all 6 modes, fixed header clearance (`~58px`), added one-way CSS `translate3d` drift (with reduced-motion static fallback), and updated the weather icon sprite.

#### v0.07 - Seasonal Christmas fireworks (`SNOW` mode)
- Added 4 transparent 7-frame strips (`firework_gold/coral/rose/mint.png`, `224×32`, ~2.8 KB total), ease-out rocket trails, max-3 cap, lazy loading in `SNOW` mode, `CHRISTMAS_FIREWORKS_ENABLED` flag, and larger integer burst weights (`15% 1× / 50% 2× / 35% 3×` exterior, `25% 1× / 75% 2×` window).

#### v0.06 - 6-mode weather & credits portrait
- Added `DAY`, `DUSK`, `NIGHT`, `RAIN`, `SNOW`, and `STORM` on a single `rAF` canvas (`WeatherParticlesCanvas.tsx`), plus consolidated `CreditsModal.tsx` and animated credits portrait button.

#### v0.05 - Installable PWA & cache cleanup
- Added `manifest-v2.webmanifest`, versioned icons, and lightweight `sw.js` (excludes `/audio/`, network-first for icons/manifests/bundles).

#### v0.04 - Sound system & lo-fi radio
- Added espresso mini-bar and `SOUND SYSTEM` drawer with lo-fi tracks, ambience toggles (rain, wind, crackle), `SYNC`, `MUTE ALL`, and mobile background playback.

#### v0.03 - Hand-drawn sprite pipeline
- Set up `public/sprites/`, `src/sprites/manifest.ts`, and `ASSET_GUIDE.md`; added redesigned `32×32` tower icon, exterior/rooftop details, and first pixel pet sprites.

#### v0.02 - Rooftop & neighbor stuff
- Added shared Rooftop board, weekly rent prompts, owner vs. visitor separation, mail-slot notes, and editing sheets for shelves, statuses, and PC/game info.

#### v0.01 - First brick down
- Built the initial 8-room tower, landing view (create/join by code, saved towers), basic rooms, and Firestore persistence.

</details>

Built slowly, mostly late at night, for the soul. :3 Thank u for dropping by.