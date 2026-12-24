# Tiny Apartments

> For friends who can't live close to each other yet..

Most of the internet got really loud somewhere along the way. Everything wants to be a 'feed', chase 'engagement', or hand you an algorithm that decides who you talk to. I just wanted a Small Place online that felt like knocking on a friend's door down the hallway.

So I made **Tiny Apartments**: a cozy, pixel-art 8-room tower built as an installable web app (PWA) for a small group of friends. You pick a room, leave sticky notes on the rooftop, put stuff on your bookshelf, change the weather outside your window, and listen to lo-fi together while the rain or snow comes down~

Live link: https://tiny-apartment.ai.studio

*(If you're in a rush and just wanna see what's built and what changed, you can definitely skip straight to **What's inside** or the **Changelog**.)*

---

## What's inside

* **An 8-room tower (4 floors, 2 rooms each)** - Create a tower or join one with an invite code. Each room has its own owner view (editable) and visitor view (look around, leave a note through the mail slot).
* **Editable rooms** - Customize your bookshelf, status pill, PC screen (`PC IDLE` / `NOW PLAYING` / favorites), mail slot notes, and a tiny pet companion (the first two cats were inspired by real ones :3). Empty slots give new owners subtle `TAP` cues and a one-time dismissible hint strip so nobody has to guess what's clickable.
* **Shared rooftop & weekly rent** - A common board at the top of the tower for notes and hanging out, plus a lighthearted weekly rent prompt to keep things alive.
* **6 weather & atmosphere modes** - Cycle through `DAY`, `DUSK`, `NIGHT`, `RAIN`, `SNOW`, and `STORM`. Each mode swaps sky colors, parallax clouds, particle effects, and window mood. During `SNOW` mode, seasonal pixel fireworks go off behind falling snow (easy one-line flag to turn off once the holidays pass).
* **Built-in lo-fi radio (`SOUND SYSTEM`)** - A tiny espresso-colored bottom bar that expands into a mixer with royalty-free tracks, independent ambience layers (rain, wind, crackle), `SYNC`, and `MUTE ALL`. Keeps playing in the background on phones, too (even shows the pixel tower icon in iPhone's Dynamic Island).
* **Installable on Android & iOS** - Runs like a pocket app straight from your home screen. Android uses the native install prompt; iOS detects Chrome (`CriOS`), Safari, Firefox/Edge, and in-app browsers (like WhatsApp or Instagram) so it actually points you to the right Share button.

---

## Why I built it this way

No AI art, no stock templates, and no bloated asset packs. Every sprite is hand-drawn in Aseprite as tiny transparent PNGs and rendered with crisp nearest-neighbor integer scaling (`1x`, `2x`, `3x`). The fireworks together are under 3 KB. The whole weather and particle system runs on a single `requestAnimationFrame` loop, pauses cleanly when the tab is hidden, and respects `prefers-reduced-motion`.

Basically, I wanted something that loads fast on an average phone, looks handmade, and still runs like butter without throwing a bunch of extra dependencies at it.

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

* **Art, UI & code:** MJ ([marjidesigns.super.site](https://marjidesigns.super.site))
* **Music:** Via [Chosic](https://www.chosic.com/free-music/all/), featuring tracks by **Ghostrifter Official** and **Purrple Cat** (royalty-free music for YouTube and social media, free to use even commercially).

---

## Changelog

Starting from the very first working build all the way through the `v0.1` holiday polish~

### v0.01 - First brick down
* Built the initial 8-room tower concept, landing view (create/join by invite code, saved towers), and basic apartment rooms.
* Wired up Firestore persistence so room edits, statuses, and tower data actually stick around.

### v0.02 - Rooftop & neighbor stuff
* Added the shared Rooftop board for hanging notes.
* Added weekly rent prompts, owner vs. visitor room separation, mail-slot notes, and the editing sheets for shelves, statuses, and PC/game info.

### v0.03 - Hand-drawn sprite pipeline
* Set up `public/sprites/` with `src/sprites/manifest.ts` and `ASSET_GUIDE.md` so placeholder art could be swapped out cleanly for hand-drawn Aseprite PNGs.
* Added the redesigned `32x32` tower icon, exterior/rooftop details, and the first pixel pet sprites.

### v0.04 - Sound system & lo-fi radio
* Added the bottom espresso mini-bar and expandable `SOUND SYSTEM` drawer.
* Built independent audio track playback with lo-fi tracks and ambience layer toggles (rain, wind, crackle), `SYNC`, and `MUTE ALL`, plus mobile background playback support.

### v0.05 - Installable PWA & cache cleanup
* Added `manifest-v2.webmanifest`, versioned app icons, and a lightweight `sw.js`.
* Excluded `/audio/` from service worker caching and switched icons/manifests/bundles to network-first so phones stop serving stale builds.

### v0.06 - 6-mode weather & credits portrait
* Added `DAY`, `DUSK`, `NIGHT`, `RAIN`, `SNOW`, and `STORM` inside a single `requestAnimationFrame` canvas loop (`WeatherParticlesCanvas.tsx`) with pixel rain, splashes, falling snow, and `prefers-reduced-motion` support.
* Replaced the old `6 NOTES` / scattered credit boxes with a consolidated `CreditsModal.tsx` and a custom animated portrait button in the tower header.

### v0.07 - Seasonal Christmas fireworks (`SNOW` mode)
* Drew and wired 4 transparent 7-frame firework strips (`firework_gold.png`, `firework_coral.png`, `firework_rose.png`, `firework_mint.png`, `224x32` px each, ~2.8 KB total).
* Built procedural ease-out rising rocket trails with matching 3-color ramps, volley/pause timing, max-3 active cap, and lazy loading strictly inside `SNOW` mode.
* Put the whole show behind a single toggle flag (`CHRISTMAS_FIREWORKS_ENABLED`) so disabling it after the holidays is a one-line edit.
* Bumped integer burst weights up (`15% 1x / 50% 2x / 35% 3x` on Tower Exterior, `25% 1x / 75% 2x` inside apartment windows) with thicker trails so the pops actually feel big on phone screens.

### v0.08 - Parallax pixel clouds & weather icons
* Replaced inline SVG clouds with two custom neutral pixel sprites: `cloud_small.png` (`24x12`) and `cloud_large.png` (`48x20`).
* Added one-time cached 3-tone luminance tinting for all 6 weather modes (including warm peach-rose `DUSK` clouds and subtle `NIGHT` clouds).
* Fixed cloud placement so they clear the `~58px` tower header and sit cleanly behind curtains, mullions, rain, snow, and fireworks.
* Replaced the old wobble with smooth one-way CSS `translate3d` parallax drift (with clean static fallback positions for reduced-motion users).
* Updated the weather-cycle atmosphere icon sprite.

### v0.09 - Mobile QA & friend-feedback pass
* Verified `viewport-fit=cover`, `100dvh`, `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent`, and added `touch-action: manipulation` on `button, a` to kill double-tap delay.
* Added safe-area inset offsets to the fixed landing `INSTALL` button for notched phones.
* Bumped 10 sub-`16px` `<input>` / `<textarea>` fields to `16px` on mobile (preserving desktop sizes) to stop iOS Safari auto-zoom.
* Widened small interactive buttons, chips, and close `x` controls to at least `36x36px`, expanded the `SOUND SYSTEM` tracklist (`max-h-[162px]`) so 4 full rows fit cleanly without slicing row 4, and added a short-screen (`<= 660px`) window height guard.
* Split `InstallModal.tsx` iOS instructions by browser (`CriOS` Chrome, Safari, Firefox/Edge, in-app webviews) and specifically noted scrolling all the way down past `Print` to find `Add to Home Screen`.
* Added subtle, sprite-agnostic owner-only empty-room cues (`EMPTY SHELF · TAP`, quiet `TAP` below `PC IDLE`, and a one-time dismissible hint strip stored in `localStorage` under `tiny_apts_room_hint_seen_v1`).

### v0.10 - Social previews & v0.1 wrap-up (Dec 2026)
* Exported a solid sky-and-clouds `1200x630` pixel-art banner (`public/og-preview.png`) so transparent PNG cutouts don't turn into white or dark boxes on link previews.
* Added Open Graph, Twitter/X, canonical URL, `<title>`, and description metadata to `index.html` (with `?v=2` cache-busting on `og:image` / `twitter:image`) and verified `/og-preview.png` bypasses `sw.js` cleanly.
* Verified clean production builds, lint, and `tsc --noEmit`.

---

## What's next (v0.11+ ideas)

* Custom hand-drawn bookshelf frames and more room decor sprites.
* Drawing custom pixelated pets for more friends in the tower (keeping everything handmade rather than doing raw image uploads).
* Flipping `CHRISTMAS_FIREWORKS_ENABLED = false` once the festive run wraps up~

---

Built slowly, mostly late at night, for the soul. :3
