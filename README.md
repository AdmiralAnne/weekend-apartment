# Tiny Apartments

> For friends who can't live close to each other yet..

Most of the internet got a little too loud for me :3 I just wanted a Small Place online that felt warm and fun~ 

So I made **Tiny Apartments**: it's an attempt at making a cozy, pixel-art 8-room apartment built as an installable web app (PWA) for a small group of friends. You pick a room, leave nice notes under each other's doors and listen to lo-fi while u study/work~

Live link: https://tiny-apartment.ai.studio

*(If you're in a rush and just wanna see what's built and what changed, you can skip straight to the **Changelog**.)*

---

## Why I built it this way

No AI art, no stock, and no bloated asset packs. Every sprite is hand-drawn(by ME!!) in Aseprite as transparent PNGs and rendered with crisp nearest-neighbor integer scaling (`1x`, `2x`, `3x`). The fireworks together are under 3 KB. The whole weather and particle system runs on a single `requestAnimationFrame` loop, pauses cleanly when the tab is hidden, and respects `prefers-reduced-motion`.

I wanted something that loads fast on an average phone, looks handmade, and still runs like butter without throwing a bunch of extra dependencies at it.

---

## Stack & project layout

Built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Web Audio**, and **Firebase / Firestore** (plus a tiny service worker for PWA installs and cache control).

```text
public/
  audio/                     # Lo-fi tracks & ambience audio
  icons/                     # Versioned PWA & home-screen icons
  sprites/                   # Hand-drawn PNG strips & ASSET_GUIDE.md
    audio/                   # Radio & player art
    exterior/                # Tower exterior assets
    pets/                    # Companion sprites
    rooftop/                 # Rooftop props & plants
    ui/                      # Credits portrait, weather icons, loading icon
    weather/                 # Rain, snow, fireworks, parallax clouds
  manifest.webmanifest
  manifest-v2.webmanifest    # Cache-busted manifest copy
  og-preview.png             # 1200x630 pixel-art social link banner
  sw.js                      # Minimal SW (skips /audio/, keeps updates fresh)

src/
  audio/                     # Audio engine & track/ambience handling
  components/
    CreditsModal.tsx         # Consolidated credits & links
    InstallModal.tsx         # Browser-aware Android/iOS install guide
    LandingView.tsx          # Join/create tower & saved towers list
    PixelArt.tsx             # SkyBackdrop, cached 3-tone clouds, skyline
    RoomInteriorView.tsx     # Window, shelf, PC, pet, mail slot, hints
    RooftopView.tsx          # Shared rooftop notes board
    SheetsAndModals.tsx      # Editing drawers & forms
    SoundSystem.tsx          # Mini bar & expandable mixer drawer
    TowerExteriorView.tsx    # 8-room tower, string lights, header
    WeatherParticlesCanvas.tsx # Single rAF loop: rain, snow, fireworks
  lib/                       # Helpers & Firebase wiring
  sprites/manifest.ts        # Sprite dimensions, frame counts, enable flags
  App.tsx
  index.css                  # Safe areas, touch-action, cloud parallax CSS
  main.tsx
```

If you're pulling this down to tinker with locally:

```bash
bun install      # or npm install
bun run dev      # or npm run dev
```

You'll want your own Firebase config (`firebase-applet-config.js` / `firestore.rules`) if you plan on hosting a separate tower backend.

---

## Credits & audio

- **Art, UI & code:** MJ ([marjidesigns.super.site](https://marjidesigns.super.site))
- **Music:** Via [Chosic](https://www.chosic.com/free-music/all/), featuring tracks by **Ghostrifter Official** and **Purrple Cat** (royalty-free music for YouTube and social media, free to use even commercially).

---

## Changelog

All notable changes to Tiny Apartments are documented here.
This project follows [Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/)
and [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).
Entries prior to `0.20.0` used two-digit decimal numbering (`0.01`–`0.19`)
and are preserved as written.

### [Unreleased]

#### Added
- Planned for `0.21.0`: tappable blue desk sticky notes (`pc_desk.png`) and a timestamp-based PC focus timer (`25m` / `45m` / `15m`).

### [0.20.0] - 2026-12-27

Wrapped up the 12/12 custom Desk Gift set, decoupled Time of Day from Weather, and cleaned up mobile navigation.

#### Added
- Desk: All 12 custom `16×16` Desk Gift sprites (`gift_juice`, `gift_coffee`, `gift_soju`, `gift_fries`, `gift_pizza`, `gift_sushi`, `gift_bomb`, `gift_shroom`, `gift_sock`, `gift_cash`, `gift_cone`, `gift_box`).
- Atmosphere: Decoupled `ATMOSPHERE` menu (`auto | morning | dusk | night` × `clear | rain | storm | snow`) with dusk/night tinted snow.
- Rooftop: `QOTD` vs `CUSTOM` toggle with 60 UTC-rotated prompts (`src/lib/dailyPrompts.ts`).
- Exterior: 12h amber knock indicator dot via `unit.lastKnockedAt` and explicit tower header Home button.

#### Changed
- **Breaking:** `firestore.rules` `isValidGiftId` now requires the final 12-item gift allowlist (re-publish in Firebase Console).
- Tower: Replaced default notice filler with host-only Rent Due string (`tower.subtitle`).
- Landing: Switched to overflow-safe `my-auto` spacing with open sky strip, repositioned sun, and drifting pixel clouds.

#### Removed
- Room: Removed unused `↑` / `↓` floor-navigation arrows from the room header.
- Rooftop & Exterior: Removed procedural dark fallback skyline blocks (`hideFallbackSkyline`).

#### Fixed
- Desk: Locked gifts to non-squished `32×32px` sprites sitting flat at `bottom: 0`.
- Navigation: Wired `popstate` phone Back handling for `Credits`, `ATMOSPHERE`, `SOUND SYSTEM`, and Landing Create/Join flows.

---

### Earlier releases (`0.01`–`0.16`)

#### v0.01 - First brick down
- Built the initial 8-room tower concept, landing view (create/join by invite code, saved towers), and basic apartment rooms.
- Wired up Firestore persistence so room edits, statuses, and tower data actually stick around.

#### v0.02 - Rooftop & neighbor stuff
- Added the shared Rooftop board for hanging notes.
- Added weekly rent prompts, owner vs. visitor room separation, mail-slot notes, and the editing sheets for shelves, statuses, and PC/game info.

#### v0.03 - Hand-drawn sprite pipeline
- Set up `public/sprites/` with `src/sprites/manifest.ts` and `ASSET_GUIDE.md` so placeholder art could be swapped out cleanly for hand-drawn Aseprite PNGs.
- Added the redesigned `32x32` tower icon, exterior/rooftop details, and the first pixel pet sprites.

#### v0.04 - Sound system & lo-fi radio
- Added the bottom espresso mini-bar and expandable `SOUND SYSTEM` drawer.
- Built independent audio track playback with lo-fi tracks and ambience layer toggles (rain, wind, crackle), `SYNC`, and `MUTE ALL`, plus mobile background playback support.

#### v0.05 - Installable PWA & cache cleanup
- Added `manifest-v2.webmanifest`, versioned app icons, and a lightweight `sw.js`.
- Excluded `/audio/` from service worker caching and switched icons/manifests/bundles to network-first so phones stop serving stale builds.

#### v0.06 - 6-mode weather & credits portrait
- Added `DAY`, `DUSK`, `NIGHT`, `RAIN`, `SNOW`, and `STORM` inside a single `requestAnimationFrame` canvas loop (`WeatherParticlesCanvas.tsx`) with pixel rain, splashes, falling snow, and `prefers-reduced-motion` support.
- Replaced the old `6 NOTES` / scattered credit boxes with a consolidated `CreditsModal.tsx` and a custom animated portrait button in the tower header.

#### v0.07 - Seasonal Christmas fireworks (`SNOW` mode)
- Drew and wired 4 transparent 7-frame firework strips (`firework_gold.png`, `firework_coral.png`, `firework_rose.png`, `firework_mint.png`, `224x32` px each, ~2.8 KB total).
- Built procedural ease-out rising rocket trails with matching 3-color ramps, volley/pause timing, max-3 active cap, and lazy loading strictly inside `SNOW` mode.
- Put the whole show behind a single toggle flag (`CHRISTMAS_FIREWORKS_ENABLED`) so disabling it after the holidays is a one-line edit.
- Bumped integer burst weights up (`15% 1x / 50% 2x / 35% 3x` on Tower Exterior, `25% 1x / 75% 2x` inside apartment windows) with thicker trails so the pops actually feel big on phone screens.

#### v0.08 - Parallax pixel clouds & weather icons
- Replaced inline SVG clouds with two custom neutral pixel sprites: `cloud_small.png` (`24x12`) and `cloud_large.png` (`48x20`).
- Added one-time cached 3-tone luminance tinting for all 6 weather modes (including warm peach-rose `DUSK` clouds and subtle `NIGHT` clouds).
- Fixed cloud placement so they clear the `~58px` tower header and sit cleanly behind curtains, mullions, rain, snow, and fireworks.
- Replaced the old wobble with smooth one-way CSS `translate3d` parallax drift (with clean static fallback positions for reduced-motion users).
- Updated the weather-cycle atmosphere icon sprite.

#### v0.09 - Mobile QA & friend-feedback pass
- Verified `viewport-fit=cover`, `100dvh`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent`, and added `touch-action: manipulation` on `button, a` to kill double-tap delay.
- Added safe-area inset offsets to the fixed landing `INSTALL` button for notched phones.
- Bumped 10 sub-`16px` `<input>` / `<textarea>` fields to `16px` on mobile (preserving desktop sizes) to stop iOS Safari auto-zoom.
- Widened small interactive buttons, chips, and close `x` controls to at least `36x36px`, expanded the `SOUND SYSTEM` tracklist (`max-h-[162px]`) so 4 full rows fit cleanly without slicing row 4, and added a short-screen (`<= 660px`) window height guard.
- Split `InstallModal.tsx` iOS instructions by browser (`CriOS` Chrome, Safari, Firefox/Edge, in-app webviews) and specifically noted scrolling all the way down past `Print` to find `Add to Home Screen`.
- Added subtle, sprite-agnostic owner-only empty-room cues (`EMPTY SHELF · TAP`, quiet `TAP` below `PC IDLE`, and a one-time dismissible hint strip stored in `localStorage` under `tiny_apts_room_hint_seen_v1`).

#### v0.10 - Social previews & v0.1 wrap-up (Dec 2026)
- Exported a solid sky-and-clouds `1200x630` pixel-art banner (`public/og-preview.png`) so transparent PNG cutouts don't turn into white or dark boxes on link previews.
- Added Open Graph, Twitter/X, canonical URL, `<title>`, and description metadata to `index.html` (with `?v=2` cache-busting on `og:image` / `twitter:image`) and verified `/og-preview.png` bypasses `sw.js` cleanly.
- Verified clean production builds, lint, and `tsc --noEmit`.

#### v0.11 - Dog companion & Calico rename (Dec 2026)
- Drew and wired a new 2-frame `16x16` dog sprite (`public/sprites/pets/dog.png`, `32x16` strip, `526 B`, `bottomPad: 0`) inspired by a friend's fluffy dog~
- Runs through the existing `PetSprite` -> `SpriteSlot` pipeline at `fps: 1.5` (~`667 ms/frame`), `64x64` (`4x`) inside rooms, matching the other pets' tap-to-pet bounce, hearts, and `dismissRoomHint()` behavior, and holds Frame 0 under `prefers-reduced-motion: reduce`.
- Updated `firestore.rules` (`isValidPet`) to allow `'dog'` and deployed the rules so visitor knocks, move-outs, and host resets don't hit `PERMISSION_DENIED`.
- Renamed `Orange Tabby Cat` / `Tabby` / `orange_tabby` to `Calico Cat` / `Calico` / `calico` across types, UI labels, `manifest.ts`, `PixelArt.tsx`, `SheetsAndModals.tsx` (`CRITTERS (9)` -> `(10)`), and `ASSET_GUIDE.md`.
- Added `normalizePetType(raw)` so older `'tabby'` / `'calico'` values safely read as canonical `'cat'` while keeping `orange_tabby.png` untouched on disk (no broken rooms or cache weirdness).

#### v0.12 - Top shelf revamp, borderless tintable books & decor slots (Dec 2026)
- Replaced the flat CSS shelf plank, square brackets, and rectangle books with hand-drawn sprites in `public/sprites/room/` at crisp `2x` integer scale: `bookshelf_frame.png` (warm wood plank + baked brackets, `w-[288px]` container instead of the old `96x24` placeholder) and `book_1.png` to `book_4.png`.
- Redrew all four book silhouettes **without** thick `#1C1917` borders so they sit naturally beside the wood shelf: `book_1` (`11x17`, `129 B`), `book_2` (`11x20`, `127 B`), `book_3` (`13x16`, `125 B`), and `book_4` (`10x19`, `129 B`), all `bottomPad: 0` in 3 neutral grayscale tones (`#666666`, `#B3B3B3`, `#FFFFFF`).
- Wired cached offscreen-canvas luminance tinting (`65 / 140 / 217` cutoffs, `BOOK_TINT_CACHE`) across a 12-swatch vintage palette, assigning shapes and colors deterministically from each item's `title` + `kind` so shelves look unique with zero extra backend fields. (Also cleared out a stubborn cached bordered copy of `book_2.png`!)
- Split the shelf into two owner-editable zones (`BOOKS` tab on the left, new Pet-Menu-style `DECOR` tab on the right for up to 2 rectangular items), keeping subtle owner-only empty cues and clean read-only display for visitors.
- Added optional `shelfDecor` support (`0..2` slugs matching `^[a-z0-9_]+$`) in `src/lib/types.ts` and `firestore.rules` so legacy rooms stay valid and new decor sprites can drop in without touching rules again.
- Added the first decor sprite (`room_decor_1.png` - flower pot on stacked books) and synced `manifest.ts` + `ASSET_GUIDE.md`.

#### v0.13 - Second shelf decor item (`room_decor_2`) (Dec 2026)
- Registered `public/sprites/room/decor/room_decor_2.png` (`589 B`, `28x22` native / `56x44` at `2x`, 1 static frame, `20` pre-colored tones, clean transparent corners, `bottomPad: 0`) in `manifest.ts`, `src/lib/types.ts` (`SHELF_DECOR_OPTIONS`), and `ASSET_GUIDE.md`.
- Verified full shelf math on `360px` mobile: `w-[288px]` centered in `332px` (`22px` margins), `272px` usable plank (`px-2`) holds 4 books (`108px`) + 2 decor items (`120px`) = `228px`, leaving a `44px` gap in the middle and `10px` headroom above the `44px` decor inside the `54px` row.
- Sprite registry now sits at `74 total / 13 room / 44 enabled / 30 disabled`, with zero changes needed to `firestore.rules`, `RoomInteriorView.tsx`, or `SheetsAndModals.tsx`.

#### v0.14 - Borderless ceiling lamp & weather ON/OFF states (Dec 2026)
- Drew and wired `public/sprites/room/ceiling_lamp.png` (`442 B`, `62x20` 2-frame horizontal strip, `31x20` per frame -> `62x40` at `2x`), replacing the old bordered CSS hanging lamp box.
- Built it with `topPad: 0` (`14` canopy pixels flush on row `y = 0`) so it attaches cleanly under `<header>`, keeping the unused `desk_lamp` manifest slot untouched for a future desk lamp.
- Wired static weather-driven frame switching via `frame={atmosphere === 'DAY' ? 0 : 1}`: muted unlit glass on `DAY` (Frame 0) and warm lit yellow bulb on darker/cozy modes (Frame 1), with zero looping timers or blur filters.
- Verified vertical spacing (`22px` clear air above `book_2`, `496px` total height / `524px` with the hint strip on short screens) and synced `manifest.ts` + `ASSET_GUIDE.md` to `75 total / 14 room / 45 enabled / 30 disabled`.

#### v0.15 - Seamless walls, slow bulb pulse & v0.1 QA wrap (Dec 2026)
- Removed the leftover `z-[1]` procedural wall overlay boxes in `RoomInteriorView.tsx` (lines 286-350) so every weather mode renders a clean edge-to-edge wall instead of stacked rectangles.
- Added a wide dual CSS `radial-gradient` glow behind `ceiling_lamp.png` (matching the lit bulb's exact `#FFE49A` / `#FDCD47` / `#FB980E` tones, hidden in `DAY`), paired with a slow `7s` GPU-only breathing pulse (`@keyframes lamp-glow-pulse`, pauses cleanly under `prefers-reduced-motion: reduce`).
- Finalized shelf decor labels (`Book and Plant`, `GamePad x Sword`) and ran a full pre-release audit across Firestore rules, `sw.js` caching, iOS/Android safe areas, `16px` mobile inputs, `<= 660px` vertical fit, and sprite parity (`75 total / 14 room / 45 enabled / 30 disabled`, zero `console.log` calls).
- Patched move-out / host-evict handlers (`moveOutUnit` / `hostEvictUnit` in `towerService.ts`) to reset `shelfDecor: []`, added `?v=2` + `:v3` cache-busting on borderless book tinting loads, and nudged the `Currently playing` checkbox label to `min-h-[36px]`.

#### v0.16 - Door Stamps & 3-tab Mail Slot (Dec 2026)
- Replaced the visitor `KNOCK` button with **`LEAVE STAMP`** (`public/sprites/stamps/stamp_1.png`–`stamp_10.png` pre-registered at `18×28` / `36×56` at `2×`, `enabled: false` with 10 coded vintage postal-stamp fallbacks ready for custom pixel art).
- Added a GPU-only rising stamp animation (`@keyframes stamp-float-up`, pauses under `prefers-reduced-motion: reduce`), cheeky visitor toasts, and a short cooldown to prevent spam taps.
- Stored stamps in a dedicated `towers/{towerId}/units/{unitId}/stamps/{visitorUid}` subcollection (one doc per neighbor that increments `visits` and swaps stamps on repeat drop-ins) so legacy unit fields won't block visits and cards don't pile up.
- Deployed matching owner/visitor privacy rules in `firestore.rules` (mirroring `privateNotes`), wired stamp cleanup into `moveOutUnit` before clearing `ownerUid`, and kept `knockOnDoor` deprecated for backward compatibility (`newKnockCount={0}` on `TowerExteriorView`).
- Upgraded the `MAIL SLOT` floor card from `1 knock` to `X visits · Private inbox` and expanded the modal to 3 tabs (`INBOX` | `STAMPS` | `SENT`) with unread dots and smart default tab selection.
- Sprite registry now sits at `85 total / 14 room / 10 stamps / 45 enabled / 40 disabled`.

### [0.20.0] - 2026-12-27

Wrapped up the 12/12 custom Desk Gift set, decoupled Time of Day from Weather, added Rooftop QOTD, and cleaned up mobile navigation and exterior syncing.

#### Added
- **Desk Gifts & Treats (right-side green desk cloth):** Visitors can drop one food item or quirky object onto another occupied room's desk (one active gift per visitor, swappable anytime).
  - **Owner view:** Empty cloth stays completely clear (`null`, no self-gifting). When a gift is waiting, tapping opens an **EAT IT** (food) or **CONFISCATE IT** (gifts) card that permanently deletes the item (`deleteDoc`) with no archive or undo. Multiple gifts queue FIFO with `1 of N` shown in the modal.
  - **Visitor view (Option 2):** Empty cloth shows the custom `DROP GIFT` button. On occupied cloths, tapping the waiting stack opens a peek card showing who left it, relative time, and a `DROP A GIFT` / `SWAP GIFT` button (no delete controls for visitors).
  - **Slow pixel sparkles:** Three staggered GPU-only sparkles (`gift-sparkle-a/b/c` at `7.2s`, `9.4s`, `11s`) drift upward above waiting gifts with `prefers-reduced-motion` support.
- **Decoupled `ATMOSPHERE` Menu:** Split Time of Day (`auto | morning | dusk | night`) and Weather (`clear | rain | storm | snow`) with `localStorage` persistence (`tiny_apts_atmosphere_v2`), boundary-aligned `AUTO` clock sync (no `setInterval`), `popstate` Back-button closing, and dusk/night tinted snow with `WebkitMaskImage` clipping.
- **Rooftop `QOTD` vs `CUSTOM` & Host-Only Notice:** Added a daily Question of the Day board (`src/lib/dailyPrompts.ts`, 60 unique UTC-rotated prompts, prefix-aware 140-char budget) alongside freeform `CUSTOM` sticky notes. Replaced the old filler Rent Due / notice text with `"Rent due Friday. Payable in snacks or one unhinged meme."`, editable strictly by the tower host/landlord (`tower.subtitle`, `<= 64` chars).
- **Live Retro Laptop Screen:** Idle laptops display a local 24-hour `HH:MM` clock with a blinking cursor (minute-aligned `setTimeout`, no `setInterval`) plus 5 staggered CSS equalizer bars whenever music is playing.
- **All 12/12 Custom Desk Gift Sprites (`public/sprites/gifts/`, `16×16` RGBA, `enabled: true`):** **Citrus Juice** (`gift_juice`), **Cold Coffee** (`gift_coffee`), **Soju Bottle** (`gift_soju`), **French Fries** (`gift_fries`), **Pizza Slice** (`gift_pizza`), **Sushi Roll** (`gift_sushi`), **Tiny Bomb** (`gift_bomb`), **Red Shroom** (`gift_shroom`), **Lone Sock** (`gift_sock`), **Cash Stack** (`gift_cash`), **Tiny Cone** (`gift_cone`), and **Gift Box** (`gift_box`). Sprite registry totals (`src/sprites/manifest.ts`) are now `107 total / 70 enabled / 37 disabled`.
- **Custom Gift Stack & UI Sprites:** Non-squished `32×32px` (`1:1`) flat `bottom: 0` max-3 FIFO tabletop stack (`1 of N` inside the modal). Wired hand-drawn `drop_gift_button.png` (`48×18` native / `96×36` at `2×`, centered `9px` Silkscreen `DROP GIFT`, `mb-[2px]` lift; `drop_gift_plus.png` parked on disk for later).
- **Room, Window & Wall Set:** Hand-drawn `pc_desk.png` (`166×16`), `pc_monitor.png`, `window_frame.png`, `skyline_base.png`, `skyline_lights.png`, scalloped `WindowSnowSill` parapet snow, and `wall_1`–`wall_5` (`32×32` repeating wallpapers shared across room interiors and exterior cards).
- **Exterior Knock Indicator:** Added a subtle 12h amber knock dot (`unit.lastKnockedAt`, 0 extra reads).
- **Desktop Install Tip (`InstallModal.tsx`):** Added a subtle one-line tip for resizing the installed desktop window narrow and pinning it with an OS always-on-top utility (e.g., PowerToys).

#### Changed
- **Breaking (`firestore.rules`):** Holds the final 12-item `isValidGiftId` allowlist (`gift_juice`, `gift_coffee`, `gift_soju`, `gift_fries`, `gift_pizza`, `gift_sushi`, `gift_bomb`, `gift_shroom`, `gift_sock`, `gift_cash`, `gift_cone`, `gift_box`), matching `dropGift()` on both `create` and `update`, and host-only `tower.subtitle` updates (`<= 64` chars) — ready for / published in **Firebase Console → Firestore Database → Rules**.
- **Tower Exterior Sync & Polish:** Synced `unit.wallTile` (`wall_1`–`wall_5`, `?v=1`) with shared `resolveWallId()` / `getWallTileTextMeta()` defaults and tightened flat-edged `wallMeta.scrimBg` scrims around name and status lines (zero `blur()`).

#### Removed
- Removed all retired gift IDs from code, manifest, and `firestore.rules`.
- Removed the bordered `[+1]` box on the desk gift stack and the inline `+` from `DROP GIFT`.
- Removed dead `unit_wall_tile`, card-wide `inset 0 0 28px` glow wash, and top/bottom trim strips from tower exterior cards.
- Removed vertical white rain-glass streaks in `RAIN` and `STORM` modes so only custom diagonal pixel rain renders.

#### Fixed
- **LandingView Sky & Overflow Fix:** Switched to top-anchored `my-auto` scrolling inside `justify-start`, added `safe-area-inset-top` open sky space, repositioned the pixel sun clear of the card, added 5 drifting hand-drawn pixel clouds (`prefers-reduced-motion`), and added the animated bottom-right credits face icon with `CreditsModal` `popstate` closing.
- **Gift Subscription & Modal Back-Button Safety (`src/App.tsx`):** Added tower-switch / move-out cleanup guards for `subscribeUnitGifts` and `popstate` Back-button closing parity for all 3 desk gift modals (`gift:drop`, `gift:owner`, `gift:peek`).
- **Canvas & Weather Cleanup:** Confirmed `WeatherParticlesCanvas.tsx` pauses cleanly on `document.hidden` (`visibilitychange`, clamped `dt <= 0.05`) and caps `devicePixelRatio <= 2`.

### [0.21.0] - 2026-12-28

Streamlined the `DESK & PC` modal around a cross-device synced `NOW WATCHING` slot and a private per-user global `TO-DO` list with 12-hour auto-archiving, and adopted SemVer (`package.json` version + live readout in `CreditsModal`).

#### Added
- **Desk & PC:** Single inline `NOW WATCHING` slot (`maxLength: 60`, Save/Enter and `×` clear for owners; read-only `"Nothing set right now."` for visitors), synced across devices on `/towers/{towerId}/units/{unitId}`.
- **Desk & PC:** Strictly private, per-user global `TO-DO` list synced at `/users/{userId}/private/todos` (hidden from visitors, follows you across towers, isolated from room moves/evictions). Supports quick add, inline edit, check-off, `↑`/`↓` reorder, and delete.
- **Desk & PC:** Bounded single-doc storage (`50` active / `200` archived / `80` chars) with `allTimeCompleted` accounting, instant-paint local cache, modal-scoped `onSnapshot` listener (zero idle listeners when closed), optimistic updates with rollback, and one-time guarded migration from legacy `localStorage`.
- **Desk & PC:** Lazy 12-hour auto-archive (`archiveExpiredTodos()`) running on modal open and discrete saves (no `setInterval` or extra animation loops), guarded by `!fromCache` and `changed === true`, surfacing inside the `ARCHIVE` view (`Archive · N done`, showing saved vs. all-time count when pruned past 200).
- **Versioning:** Added `src/vite-env.d.ts`, `package.json` `"version": "0.21.0"`, and a subtle live `v0.21.0` readout in `CreditsModal` injected via `__APP_VERSION__` in `vite.config.ts`.

#### Changed
- **Breaking:** Updated and published `firestore.rules` to permit optional `nowWatching` (`<= 60` chars) on unit updates and added `/users/{userId}/private/todos` (`request.auth.uid == userId`, bounded schema). Existing `0.20.0` clients remain compatible.
- **Desk & PC:** Replaced the multi-step `0 / 4 GAMES` and `+ ADD GAME` workflow in `HotspotModal` and `RoomInteriorView`. Reads now use strict definedness (`unit.nowWatching !== undefined`), writing explicit `""` on clear so legacy `unit.games[0]` never resurrects after clearing.

Built slowly, mostly late at night, for the soul. :3 Thank u for dropping by.
