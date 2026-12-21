# Tiny Walk-Up Security Specification

## 1. Current Shipped Architecture Overview
- **8-unit pixel walk-up tower** (`1A`–`4B`) with anonymous Firebase Auth (`signInAnonymously`), direct `?tower=CODE` invite links, client-side `savedTowers` quick re-entry, and History API mobile Back-button stack (`pushState` / `replaceState` / `popstate`).
- **Desk-Nook apartment interior:** 5 interactive hotspots (`shelf`, `window`, `desk`, `door`, `music`), 12 curated presets + 32 swatches, 14 enlarged (`64×64` interior / `32×32` exterior) Tap-to-Pet companions, 6 weather modes (`DAY`, `DUSK`, `NIGHT`, `RAIN`, `SNOW`, `STORM`) with synced storm lightning-to-thunder audio, and built-in procedural Web Audio Lo-Fi player (`twu_lofi_volume`, default `85%`, compressed + weather ducking).
- **Host / Landlord & Rent Due ritual:** Strict `auth.uid === tower.hostUid` verification gates the `HOST` badge, `•••` Host menu, Force-Vacate, and `COLLECT RENT`. Rent slips live inside `/privateNotes` with timestamps, inline payment (`MOVIE` | `BOOK` | `GAME` | `MUSIC` + 1–120 char rec), and live `DUE` / `PAID ✓` receipts.
- **PWA & Sprite Swap:** Installable manifest (`public/manifest.webmanifest`), real binary PNG icons (`public/icons/`), minimal network-first service worker (`public/sw.js`, bypassing all Firebase/Auth/Google APIs), standalone auto-reopen to recent owned/hosted tower, and 49 fail-safe PNG swap slots (`public/sprites/ASSET_GUIDE.md` + `?sprites=1`).

## 2. Data Invariants (`firestore.rules`)
1. **Tower Ownership & Direct Lookup**: `/towers/{towerId}` requires `towerId == code` matching `^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$`. `list` is disallowed on `/towers` so codes cannot be scraped.
2. **One Apartment Per UID**: Claiming `/towers/{towerId}/units/{unitId}` requires atomically creating `/towers/{towerId}/tenants/{request.auth.uid}` with matching `unitId`, verified via `getAfter(...)`. Moving out requires deleting `/tenants/{request.auth.uid}`, verified via `!existsAfter(...)`.
3. **Unit Ownership & Isolation (Legacy-Safe Updates)**: Only the `ownerUid` of an occupied unit can edit its `ownerName`, `themeId`, `palette`, `status`, `pet`, `games`, `music`, `vibeTrackId`, `shelf`, or `updatedAt` (validated via `diff().affectedKeys().hasOnly(...)` so older documents remain editable while `occupied == true` and `ownerUid` stay locked). Visitors may only perform the `knock` action (`knocks == existing.knocks + 1`). Host may only perform `hostEvict` resetting the unit to vacant without exposing private notes.
4. **Strict Private Mail & Rent Slips Privacy**: `/towers/{towerId}/privateNotes/{noteId}` is readable (`get` and `list`) and deletable **strictly** by `recipientUid` or `authorUid`. Even the tower `hostUid` cannot read notes they did not author or receive.
   - **Regular notes (`kind` omitted or `'note'`):** `recipientUid != request.auth.uid`, body `1..140` chars, no rent fields allowed. Recipient can toggle `isRead` only.
   - **Host-only Rent Due slips (`kind == 'rent'`):** `create` requires `isTowerHost(towerId)` and `rentStatus == 'due'`. Only `recipientUid` can pay an unpaid slip (`rentStatus: 'paid'`, `rentCategory in ['movie','book','game','music']`, `rentAnswer` `1..120` chars, `paidAt == request.time`, `isRead == true`).
5. **Public Rooftop Integrity**: `/towers/{towerId}/rooftopNotes/{noteId}` can be created by signed-in visitors with empty reaction arrays. Reaction updates are restricted solely to `reactions` (`<= 50` entries each, single-UID add/remove). Only the note author or tower host may delete a rooftop note.
6. **Temporal & Structural Integrity**: All `createdAt`, `updatedAt`, `lastKnockedAt`, and `paidAt` writes must equal `request.time`. Every string, list, enum, and hex color is strictly size- and regex-validated. No shadow fields are accepted (`hasOnly`).

## 3. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Tower Scraping**: `getDocs(collection(db, 'towers'))` (no `list` allowed).
2. **Spoofed Tower Host**: Create `/towers/ABCD` with `hostUid: "someone-else"` != `request.auth.uid`.
3. **Shadow Field Injection on Tower**: Create `/towers/ABCD` with extra field `isAdmin: true`.
4. **Double-Claiming Second Unit**: User who owns `1A` tries to claim `2B` without deleting `/tenants/{uid}` (fails `tenants` create exists check).
5. **Orphan Unit Claim**: Claim `/units/2A` without creating `/tenants/{uid}` in the same transaction (fails `getAfter` check).
6. **Unauthorized Room Edit**: Visitor tries to change `palette`, `games`, `shelf`, or `vibeTrackId` on neighbor's occupied unit.
7. **Knock Manipulation**: Visitor sets `knocks: 9999` instead of `existing.knocks + 1`.
8. **Host Reading Private Notes**: Tower host runs `getDocs(collection(db, 'towers/ABCD/privateNotes'))` with no `recipientUid`/`authorUid` filter.
9. **Neighbor Reading Private Note**: User C runs `getDoc` on a private note or rent slip between User A and User B.
10. **Forged Private Note Author or Non-Host Rent Slip**: User A creates a `privateNote` with `authorUid: "user-b"`, or a non-host attempts to create a note with `kind: "rent"`.
11. **Oversized Rooftop Note / Bad Color**: Create `rooftopNote` with 500-char `body` or `color: "javascript:alert(1)"`.
12. **Client-Spoofed Timestamp**: Create `rooftopNote` with `createdAt: new Date('2020-01-01')` or pay rent with a forged `paidAt` instead of `serverTimestamp()`.
