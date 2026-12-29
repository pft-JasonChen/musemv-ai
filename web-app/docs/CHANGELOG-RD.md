# CHANGELOG-RD

Changes to the **RD contract surface** only — the interfaces RD codes against, listed as
C1–C8 in `redesign-migration-plan-2026-08-01.md` §9. Nothing else belongs here: UI, styling,
copy, and internal refactors are out of scope no matter how large.

`scripts/check-rd-changelog.sh` (Gate G4-g) fails any change that touches C1–C8 without
adding an entry here. If your edit was a comment or a reformat, say exactly that — the
required output is an explicit statement that you looked, not paperwork.

**Newest first.** One entry per change, with the surface, what moved, and what RD must do.

| Surface | What it is                                                                        | May change?       |
| ------- | --------------------------------------------------------------------------------- | ----------------- |
| C1      | `src/lib/api/contract.ts` — the `MuseApi` interface                               | ❌ frozen         |
| C2      | `src/lib/api/schemas.ts` — Zod = wire contract                                    | ❌ frozen         |
| C3      | `src/lib/api/index.ts` — the one-line backend swap point                          | ❌ frozen         |
| C4      | `useAuth` / `useCredits` / `useHistory` / `useMvFlow` / `useSongFlow` return keys | ⚠️ additive only  |
| C5      | `src/lib/authStore.ts` — `localStorage["muse_auth"]`                              | ⚠️ independent PR |
| C6      | `src/lib/i18n/config.ts` + `src/middleware.ts` — locale model                     | ⚠️ independent PR |
| C7      | `src/app/**/page.tsx` — URL shapes                                                | ⚠️ independent PR |
| C8      | `src/lib/mv/types.ts` — `COST_*`, `DEFAULT_SETTINGS`, `isComposeReady`            | ⚠️ additive only  |

---

## 2026-12-04 — **C7 ADDITIVE** — `/history?tab=shorts` (ported from `feature/video-agent-home`)

**Surface: C7 — one new value for an existing query param; no route added or changed.** `/history`
gains an "AI Shorts" tab, and `?tab=shorts` opens on it (beside the existing `mv` / `songs`);
`/shorts`' "View all in History" and the Account screen's new "Shorts" stat link there. The
Community Profile gains an AI Shorts tab (first, the default). `src/app/**/page.tsx` is untouched.

No C1–C6/C8 change. The tab, the stat and the profile tab list `RECENT_SHORTS` / `MADE_WITH_SHORTS`
(`src/lib/agent/content.ts`), placeholder Agent runs — not `useHistory` rows: `HistorySample` and
the C4 history hook are unchanged, and a run opens `/agent?flow=` rather than a result screen.

- **What RD must do:** nothing yet. Later: a user's AI Shorts runs come from the backend and
  replace `RECENT_SHORTS` everywhere it is read.
## 2026-10-30 — **C7 ADDITIVE (branch `feature/video-agent-home` only)** — `/history?tab=shorts`

**Surface: C7 — one new value for an existing query param; no route added or changed.** `/history`
gains an "AI Shorts" tab, and `?tab=shorts` opens on it (beside the existing `mv` / `songs`);
`/shorts`' "View all in History" links there. `src/app/**/page.tsx` is untouched.

No C1–C6/C8 change. The tab lists `RECENT_SHORTS` (`src/lib/agent/content.ts`), the same two
placeholder Agent runs `/shorts` shows — not `useHistory` rows: `HistorySample` and the C4
history hook are unchanged, and a run opens `/agent?flow=` rather than a result screen.

- **What RD must do:** nothing yet. Later: a user's AI Shorts runs come from the backend and
  replace `RECENT_SHORTS` in both places.

---

## 2026-10-29 — **C7 ADDITIVE (branch `feature/video-agent-home` only)** — new route `/[locale]/shorts`

**Surface: C7 — one route added, none changed.** `src/app/[locale]/shorts/page.tsx` is the AI
Shorts landing page: the Agent composer (AI Shorts only), a "Recent" row and the full skill
catalogue. Public like `/` (starting a skill asks for sign-in); no query params. The Sidebar gains
an "AI Shorts" item (`nav.shorts`, English only — the other locales fall back) that also lights
up on `/agent`. Same rule as `/agent`: branch only, lands on `main` as its own PR once signed off.

No C1–C6/C8 change. The catalogue copy (`CATEGORY_DESC`, `SKILL_DESC`) and the two "Recent"
entries (`RECENT_SHORTS`) in `src/lib/agent/content.ts` are placeholders, not data RD serves.

- **What RD must do:** nothing yet. Later: the real skill catalogue and a user's recent AI Shorts
  runs replace those three constants.

---

## 2026-10-28 — **C7 ADDITIVE (branch `feature/video-agent-home` only)** — new route `/[locale]/agent`

**Surface: C7 — one route added, none changed.** `src/app/[locale]/agent/page.tsx` is the
Video Shorts Agent chat (YCA handoff 2026-10-27), behind `AuthGuard`. Query params, read
client-side only: `flow=ugc|pet|bag`, and for `ugc` `product=url|photo|none`. Every existing URL
shape is untouched. This lives on the feature branch for the CEO's UX review and is NOT on `main`;
per the C7 rule it lands on `main` as its own PR once the flow is signed off.

No C1–C6/C8 change: the demo's credit charge is a local `COST_VIDEO_SHORT` placeholder in
`src/lib/agent/content.ts` (not in `lib/mv/types.ts`), spent through the existing
`useCredits().addCredits`.

- **What RD must do:** nothing yet. When the branch is approved, RD names the real Video Shorts
  price (it becomes a C8 `COST_*`) and the agent endpoint the scripted engine stands in for.

---

## 2026-10-22 — **C4 UNCHANGED (internal only)** — sign-up gift toast stays while hovered

**Surface: C4 — touched, not changed.** `useAuth()` keys and signatures are identical. Inside
`AuthProvider.tsx` the gift toast's visible window now runs through the shared
`src/components/ui/useToast.ts` (product owner: every toast stays while hovered), so the second
hide-timer was replaced by that hook and the toast lost `pointer-events: none`. Same 3 s delay,
same 4 s window, same copy and trigger.

- **What RD must do:** nothing.

---

## 2026-10-01 (b) — **C4 UNCHANGED (internal only)** — new-sign-up decision moved to `lib/signupGift.ts`; "Welcome" copy; demo switch

**Surface: C4 — touched, not changed.** `useAuth()` keys and signatures are identical. Inside
`AuthProvider.tsx`, the private `claimSignupGift()` was replaced by `isNewSignup()` /
`markSignupGiftSeen()` from the new `src/lib/signupGift.ts`, which `SignInModal` also reads so its
success line says **"Welcome, {firstName}"** (not "Welcome back") for a new sign-up. The `?demo=1`
panel gained a `newSignup` switch that makes every sign-in count as new, for QA.

- **What RD must do:** the same backend answer that decides the gift toast should decide the
  "Welcome" vs "Welcome back" line. Replace `isNewSignup()`'s mock rule with it.

---

## 2026-10-01 — **C4 UNCHANGED (internal only)** — sign-up gift toast rendered inside `AuthProvider`

**Surface: C4 — touched, not changed.** `useAuth()` returns exactly the same keys and
signatures; `providers.surface.test.ts`'s snapshot is unchanged. `AuthProvider.tsx` only gained
private state and a toast it renders itself, next to `SignInModal`:

- On the FIRST successful sign-in on a browser (`localStorage["muse_signup_gift_seen"]`, a new
  key independent of C5's `muse_auth`), a non-blocking toast appears ~3 s later for ~4 s:
  "🎉 Welcome! {credits} free credits have been added to your account." (`{credits}` =
  `DEFAULT_CREDITS`, 10).
- **What RD must do:** replace the mock trigger with the real one — after sign-up, query the
  sign-up gift; show the toast once per account with the backend's amount; if the query fails or
  is not answered in time, show nothing. Spec: `specs/areas/07-credits-iap.md` CR-P4 / AC-CR-13.

## 2026-09-29 — **C4 ADDITIVE** — `resetForRerender` takes an optional `source`; `upsertGenerating` re-renders in place (Merge MV)

**Surface: C4.** No key added, renamed or removed; `providers.surface.test.ts`'s snapshot is
unchanged. Two signatures and behaviours moved, both backwards-compatible:

```ts
// MvFlowValue (src/components/providers/MvFlowProvider.tsx)
resetForRerender: (intent: RenderIntent, source?: string) => void; // `source` is NEW, optional

// HistoryValue (src/components/providers/HistoryProvider.tsx)
upsertGenerating: (item) => void; // an id ALREADY listed is now replaced in place, title kept
```

- `resetForRerender("merge", historyId)` makes the next `startRender` re-render **that creation**:
  its History row keeps its id and switches to generating, then completes with the merged video.
  Every existing call site passes no `source` and behaves exactly as before, except a Merge with no
  source, which now makes a fresh job instead of reusing `jobId` (that is the bug below).
- `upsertGenerating` used to move a repeated id to the top. It now updates it in its current
  position and keeps its title. New ids are still prepended.

**Surface: C7 — considered and NOT changed.** `/mv/creating` and `/mv/result` now carry an
optional `?id=` through a Merge, but both are read in handlers/effects via
`window.location.search`; no `src/app/**/page.tsx` changed.

**C1 — considered and NOT changed.** `MuseApi` is untouched. A Merge on a creation with no job yet
(a seed row) calls the existing `createMvJob` then `renderMvJob` with the edited storyboard. **What
RD must do:** when the real backend lands, that pair is where a "re-render creation {id}" endpoint
belongs; the provider already keeps the History id separate from the job id, so only
`startRender`'s merge branch changes.

**Why it moved:** Merge keyed off `jobId`, which opening a History row never resets. So Merge on
an MV opened from History filed a second History row, or, if another MV had been generated earlier
in the session, re-rendered into **that** MV's record. A later Delete this Project (YMW260917P0008)
then removed the wrong row. Product owner, 2026-09-29: Merge replaces the row in place and shows
Generating while it renders.

## 2026-09-21 — **C4 ADDITIVE** — `useHistory` gains `removed` / `remove` (YMW260917P0008)

**Surface: C4** (`src/components/providers/HistoryProvider.tsx`, interface `HistoryValue`). Two new
keys, both additive — `removed: ReadonlySet<string>` and `remove(id: string): void`.
`providers.surface.test.ts`'s snapshot is updated and the diff is exactly two added lines; no
existing key renamed, retyped or removed.

**Surface: C7 — considered and NOT changed.** `/mv/edit` now acts on the optional `?id=` that
`/history` has been linking since slice 3k, but no route file changed: `MvEditor` reads
`window.location.search` inside the delete click handler. The first attempt did use
`useSearchParams`, which required wrapping the page in `<Suspense>` and opted the route out of
prerendering — that broke four unrelated e2e specs by changing when the editor mounts (see
`docs/BUGS-TO-FIX-2026-09-21.md`). `src/app/**/page.tsx` is untouched, so C7 is unmoved.

**What RD must do:** nothing for an existing caller. When the real backend lands, `remove(id)` is
the seam for a persisted `DELETE /creations/{id}` — today it only records the id in a session-local
`Set` that the History grid filters against, because the grid draws from two sources (live jobs and
the `HISTORY_SAMPLES` seed constant) and a module constant cannot be spliced.

**Why it moved:** "Delete this Project" in `/mv/edit` previously discarded only the in-memory flow,
so the MV it was opened from stayed in History and the control appeared to do nothing. Product
owner, 2026-09-20: it should delete that creation. Deletion could not stay in `HistoryView` local
state once another route had to reach it.

## 2026-09-17 — **C4 ADDITIVE** — `useMvFlow` gains `resultDate` / `setResultDate` (YMW260916P0024)

**Surface: C4** (`src/components/providers/MvFlowProvider.tsx`, interface `MvFlowValue`). Two new
keys, both additive — `providers.surface.test.ts`'s snapshot updated, no existing key renamed or
removed.

```ts
interface MvFlowValue {
  …
  resultDate: string | null;                                     // NEW
  setResultDate: React.Dispatch<React.SetStateAction<string | null>>;  // NEW
}
```

`/mv/result` was hardcoding the literal string `"just now"` regardless of when the opened MV was
actually created (`useOpenCreation` never threaded a real date through). `useOpenCreation`'s
`OpenableCreation` gains an optional `date?: string`, set from `HISTORY_SAMPLES`' `date` field
when opening a fixture from History or the "My Creations" rail; a genuinely fresh in-session
render never sets it, so `/mv/result` still correctly falls back to "just now" in that case.

**RD action required: none** — additive only, same fallback behavior preserved for live jobs.

---

## 2026-09-14 — `MvFlowProvider.tsx` (C4) and `types.ts` (C8) touched; no shape change

**Surface: C4** (`src/components/providers/MvFlowProvider.tsx`) **and C8**
(`src/lib/mv/types.ts`). `YMW260911P0005` follow-up: RD flagged that a real MV job has no title
info available when it starts generating (Song's job schema gets one assigned server-side at
creation; MV's has no equivalent and none is planned), so the 2026-09-11 "smart title" fix
(`mvDisplayTitle`, reading `compose.settings.title.text` / the matched song's title) described
behavior production cannot build.

**Not a contract shape change on either surface:**

- C4: `useMvFlow()`'s return keys are unchanged — `startStoryboard`/`startRender` still call
  `upsertGenerating` with a `title: string`, only the VALUE supplied changed (a fixed constant now,
  not a compose-derived one).
- C8: `mvDisplayTitle` (a function, not one of the three names C8 guards) is removed; new constant
  `GENERATING_MV_TITLE = "New MV"` added. Neither touches `COST_*`, `DEFAULT_SETTINGS`, or
  `isComposeReady`.

**RD action required: none.** If/when a real MV job endpoint DOES gain a title field, this is the
line to revisit (`GENERATING_MV_TITLE` usage in `MvFlowProvider.tsx`).

---

## 2026-09-13 — **C4 ADDITIVE** — `useMvFlow` gains `characterNames` / `setCharacterNames` (YMW260911P0007)

**Surface: C4** (`src/components/providers/MvFlowProvider.tsx`, interface `MvFlowValue`). Two new
keys, both additive — `providers.surface.test.ts`'s snapshot updated, its "no baseline key
renamed/removed" check unaffected since nothing existing moved.

```ts
interface MvFlowValue {
  …
  characterNames: string[];                                    // NEW
  setCharacterNames: React.Dispatch<React.SetStateAction<string[]>>;  // NEW
}
```

**What changed and why.** Follow-up correction to the 2026-09-11 entry below: the product owner
asked for `/mv/result`'s Character row to show the character's NAME, not a photo count. Names were
previously page-local state on `MvRoom.tsx` (`photoNames`, DP parity) and never reached
`/mv/result` or History at all — that state was gone the moment `MvRoom` unmounted on navigation
to `/mv/thinking` / `/mv/creating`. Lifting it into `MvFlowProvider` (not into `ComposeState` or
`CharacterPhoto` — those are C2, frozen) is what lets `startStoryboard`/`startRender` read it at
the moment they call `upsertGenerating`, and what lets `MvRoom` itself keep working exactly as
before (same editing UI, same behavior, just sourced from the provider instead of local state).

**`HistoryItem.photoCount` (added 2026-09-11, see below) is now REPLACED by
`HistoryItem.characterNames?: string[]`** — a count can't answer "which character", so the field
that carries it changed shape rather than growing a sibling. This is `HistoryItem`, not
`HistoryValue` — still outside C4's own watch (`useHistory()`'s return keys are unchanged), but
noted here since the previous entry described `photoCount`'s intent, which no longer holds.

**RD action required: none.** No `MuseApi` method, schema, or existing hook key changed shape.

---

## 2026-09-11 — four eBug fixes touched C4/C7/C8 files; none change the contract shape

Four files the gate watches were touched in this pass (YMW260911P0004, P0005, P0007). Going
through each surface explicitly, as the gate asks for even when the answer is "no change":

**`src/app/[locale]/loading.tsx` (new file, under C7's `src/app/**`watch).** This is a Next.js`loading.tsx`special file, not a`page.tsx` — it adds no route, renames no route, and defines no
URL. It is the Suspense fallback Next mounts automatically while a route segment's chunk streams
in (YMW260911P0004: F5 or a route switch showed a blank screen with no feedback). **Not a C7
change** — nothing RD deep-links against moved.

**`src/lib/mv/types.ts` (C8).** Two changes, neither touching the three names C8 actually
guards (`COST_*`, `DEFAULT_SETTINGS`, `isComposeReady`):

- New exported helper `mvDisplayTitle(compose)` — pure function, additive, not a constant.
- `DEFAULT_SONG_COMPOSE.mode` changed from `"simple"` to `"custom"` (YMW260910P0021, product
  owner) — a default VALUE, not a shape change; `SongComposeSchema` (C2) is untouched.
  **Not a contract change** — no schema, no cost table, no `isComposeReady` rule moved.

**`src/components/providers/HistoryProvider.tsx` and `MvFlowProvider.tsx` (C4).** `useHistory()`
and `useMvFlow()`'s own return KEYS are unchanged (checked against
`providers.surface.test.ts`, which stayed green). What changed is the shape of `HistoryItem`
itself — one new **optional** field:

```ts
export interface HistoryItem {
  …
  photoCount?: number;   // NEW, optional
}
```

**Why RD should still read this one.** `HistoryProvider.tsx`'s own header comment already says
"the backend replaces this with a persisted history endpoint" — `photoCount` is new information
that endpoint will need to carry (character-photo count at MV creation time), or the real
`/mv/result` will have the same bug this fixed: Character always reading "—" for anything not
generated in the current browser session (YMW260911P0007). **Not a C1/C2 change today** — nothing
in `MuseApi` or its Zod schemas changed — but it is the kind of field a real history endpoint's
response will need a slot for.

**RD action required: none today.** Flagging `photoCount` for whoever designs the real history
endpoint, not asking for anything now.

---

## 2026-09-11 — **C7 ADDITIVE** — `/history` gains an optional `?tab=` query param (YMW260910P0001)

**Surface: C7** (`src/app/[locale]/history/page.tsx`). No new route, no existing route moved or
renamed. Purely additive: an optional query parameter on the existing `/history` URL.

**What changed.** Profile's MVs/Songs stat pills used to open the public Creator profile
(`/creator?self=1&tab=mv|songs`) — same destination as the identity block. Product owner decision
(YMW260910P0001): they now open the user's own **History** list instead, at its Music Videos /
Songs tab: `/history?tab=mv` and `/history?tab=songs`.

```ts
// HistoryView.tsx — new, additive
function initialFilterFromTab(tab: string | null): Filter {
  if (tab === "mv") return "mv";
  if (tab === "songs") return "song";
  return "all"; // unchanged default — absent or unrecognized `tab` behaves exactly as before
}
```

`page.tsx` itself only gained a `<Suspense>` wrapper (required for the new `useSearchParams()` read
inside `HistoryView`) — no schema, hook return shape, or `MuseApi` method changed alongside this.

**RD action required: none.** `?tab=` is read once on mount to seed local filter state (same
one-time-seed convention `CreatorProfile.tsx` already uses for its own `?tab=`) — it isn't kept in
sync on later tab clicks, and it isn't sent to or expected from any backend call. A `/history`
request with no `tab` param, or any value other than `mv`/`songs`, behaves identically to before
this change (defaults to the "All" filter).

**Not a contract change beyond the query param itself** — flagging it here only because C7 covers
URL shapes and this widens what `/history`'s URL accepts.

---

## 2026-09-09 — **C2 ADDITIVE** — `SongResult.lyricsLrc`, per-line lyric timing (YMW260903P0005)

**Surface: C2** (`src/lib/api/schemas.ts`). One new OPTIONAL field on `SongResultSchema`,
which also changes `SongJobSchema`'s snapshot because it embeds `SongResultSchema`. Nothing
else in C1–C8 moved: no `MuseApi` method changed shape, no provider hook key, no route, no
cost constant.

```ts
SongResultSchema = z.object({
  …,
  lyricsLrc: z.string().optional(),   // NEW
});
```

**What it is.** Per-line lyric timing, LRC format (`[mm:ss.cc]line`, newline-separated) —
exactly the string the AI Song backend already returns in
`timestamps.lyrics_lrc_timestamps`. It was added because the product owner reported that a
song result now carries timestamps and the web player could not use them: clicking a lyric
line did nothing (YMW260903P0005). It now seeks to that line.

**RD action required — one field to populate.** Map
`result.timestamps.lyrics_lrc_timestamps` onto `lyricsLrc`, verbatim, no parsing or
re-formatting on your side; `src/lib/mv/lyrics.ts` (`parseLrc`) is the only reader and it
handles both `[mm:ss.cc]` and `[mm:ss]`, ignores untimed lines such as `[verse]`, and sorts
by time. Nothing breaks if you do not: the field is optional and every screen falls back to
spreading `lyrics` evenly across `durationSec`, which is what they all did before.

**Two things NOT to assume about it.**

- **It is not a re-encoding of `lyrics`, and the two may disagree in both directions.** The
  sample the product owner supplied splits one written line into two sung ones, adds an
  ad-lib that is in no written line, contracts "There is" to "There's", and drops the
  `[intro]`/`[verse]`/`[chorus]` section tags. **Where `lyricsLrc` is present it is what the
  screens display**, so do not try to align it against `lyrics` before sending it.
- **It is per-LINE, not per-word.** If the backend ever exposes word-level timing that is a
  second field and a second decision, not a change to this one.

**Not on `CommunitySongSchema`.** The community catalog is presentation fixture data, so the
prototype derives a catalog song's LRC in `lib/mv/community.ts`
(`lyricsLrcForTitle`) — the same call `songAudioUrl` and `mvCoverRatio` already make, and it
keeps that schema at zero diff.

---

## 2026-09-07 — **C1 + C2 + C7 MOVE** — new `/faq` route and its CMS-backed content endpoint

**Surfaces: C1, C2 and C7 all change. All three are ADDITIVE — nothing existing was
renamed, removed, or retyped.**

**C1 — `MuseApi` gains one method:**

```ts
getFaq(locale: Locale): Promise<FaqDocument>;
```

This is **the only locale-varying call in the contract.** Every other screen's copy is
baked into the bundle; the FAQ body is authored in the CMS and served one document per
language, so `locale` is a real parameter rather than a formality.

**C2 — `schemas.ts` gains five exports:** `FaqItemSchema`, `FaqSectionSchema`,
`FaqDocumentSchema`, `FaqResponseSchema` and the constant `FAQ_SECTION_COMPONENT`
(plus the inferred types). They mirror the CMS payload **field for field**, including
fields the UI never reads (`status`, `publishedAt`, `appName`, `androidAnswer`) — so that
RD parses the real response with these schemas directly instead of writing a mapping layer.

**C7 — one new URL:** `/faq` (and `/<locale>/faq` for the eight prefixed locales). No
existing route moved. It is a marketing surface: `AppShell` now mounts DP's `Navbar` +
`Footer` for it as well as for `/`.

**RD action required:**

1. **Point `getFaq` at the real endpoint.** The sample response is
   `{ id, attributes: { … } }` — parse it with `FaqResponseSchema` and return
   `.attributes`, which is what the method is typed as. `src/lib/faq/fixture.ts` is the
   mock's only data source and is deleted wholesale when you do.
2. **Send the locale as the CMS's own code.** `languages.languages` in the payload is
   `"ENU"` — the same nine-code product scheme as `LOCALES`, upper-cased. **Not BCP-47**,
   so `locale.toUpperCase()` is the whole mapping; no lookup table is needed.
3. **Serve only PUBLISHED documents.** The sample RD supplied has `publishedAt: null` and
   `status: "Draft"`. Those two fields are deliberately kept in `FaqDocumentSchema` so the
   filter has something to filter on — the front end does not filter on them today.
4. **Do not assume `sections[]` is homogeneous.** The CMS models a page as a list of
   arbitrary section components. Today every entry is `apps-page.section-category-faq`
   (exported as `FAQ_SECTION_COMPONENT`); an author adding a hero or rich-text block would
   land a section with no `categoryFaqList` at all. The UI filters on that string and skips
   what it cannot render — a real client must not map blindly.

**Two content notes that are NOT code issues** (they belong to whoever authors the CMS,
and are recorded in `src/lib/faq/fixture.ts`'s header so nobody "fixes" them in the
fixture): every `webAnswer` is currently a byte-for-byte copy of its `iosAnswer`, so the
web page tells users to visit the App Store and to "tap" things; and question id 26 has
lost its arrow glyphs. The front end renders exactly what the CMS returns.

---

## 2026-09-07 — **NO CONTRACT CHANGE** — home-page mobile spacing, AI MV/Song desktop centering, three color/copy fixes

**Surfaces: none of C1–C8 moved.** Everything below is CSS (`designer-overrides.css`,
`consent-dialog.css`) and one placeholder string — no schema, hook key, route, or domain
constant touched. Stated explicitly, as G4-g asks, even though none of these files sit under
the gate's watched paths.

**What shipped:**

- **Home page, mobile only:** Trending MV / Top Picks rows now bleed to the true screen edge
  (revealing more of the next card) instead of stopping at the page's own 16px padding; the
  hero carousel's peek of the neighbour card — always _meant_ to show ~28px on each side — was
  being clipped down to a barely-visible sliver by its own overflow-hidden wrapper sitting
  inside that same 16px padding, now fixed to reach the true viewport edge. Section header-to-
  row gap (Trending MV / Top Picks / New Songs) tightened 24px → 12px. `.mobile-tabbar`'s three
  items (Explore / Create / History) now space evenly, including the outer edges.
- **`/mv/room` and `/song/create`, desktop only (≥1024px):** the two-column layout (form panel
  - side rail, both fixed-width since a 2026-08-13 request) now centers as a block within its
    row instead of packing against the left edge — visible once the row is wider than the two
    columns combined, i.e. most desktop screens. The columns themselves are unchanged; only
    their position moved.
- **Color/copy:** `.mv-create__settings-chevron` (chip-row expand arrow) and the "Allow Data
  Processing for Better Experience" consent dialog's checkbox are both now solid white
  (`var(--neutral-dark-100)`), matching the rest of each screen's icon/control color. The MV
  Settings sheet's MV-title field placeholder changed from "Enter MV song name" to
  "Enter MV name".
- Share page (`/share`) and the home-page hero banner also got a real brand-icon swap and a
  couple of alignment/watermark fixes earlier this week, all UI-only — not repeated here in
  detail since none of them touched C1–C8 either.

**RD action required:** none — no interface, schema, hook return key, URL, or cost constant
changed.

---

## 2026-09-01 (second pass) — **NO CONTRACT CHANGE** — `types.ts` default values only

**Surface touched:** **C8** — `src/lib/mv/types.ts`, `DEFAULT_SONG_COMPOSE`.

**Stating it explicitly, as G4-g asks:** two DEFAULT VALUES changed —
`genre: "Pop"` → `genre: ""` and `mood: "Uplifting"` → `mood: ""` (product owner: the fields are
optional, so they must not arrive pre-filled). **No key, type, export or schema changed.**
`COST_*`, `DEFAULT_SETTINGS` and `isComposeReady` are untouched, and the frozen-surface snapshot
is unchanged.

**What RD should know:** `genre` and `mood` are `z.string()` on the wire (C2, unchanged) and will
now commonly arrive as **`""`** rather than always carrying a value. Empty means "the user did not
choose one", and the backend should treat it as absent rather than as a genre literally named "".
An instrumental job additionally always carries `vocal: null` (see the previous entry).

---

## 2026-09-01 — **NO CONTRACT CHANGE** — `types.ts` touched, comment only

**Surface touched:** **C8** — `src/lib/mv/types.ts`, and **only a comment.**

**Stating it explicitly, as G4-g asks:** `DEFAULT_SONG_COMPOSE` gained a block comment
explaining why `genre` / `mood` keep non-empty starting values now that both fields are
user-clearable. **No value, key, type or export in that file changed** — `COST_*`,
`DEFAULT_SETTINGS` and `isComposeReady` are all untouched, and the frozen-surface snapshot
(`contract.surface.test.ts.snap`) is unchanged. Nothing for RD to do.

### The wider change this comment belongs to is NOT contract surface

For completeness, since RD will see these in the diff and they are not in here:

- `/song/create`'s GENRE list went from 8 values to 9, GENRE/MOOD became clearable, and VOCAL
  is hidden + cleared under Instrumental. The **payload shape is identical** — `genre` and
  `mood` are still `z.string()`, `vocal` is still `z.string().nullable()` (C2, untouched).
  One behavioural note worth having: **an instrumental job will now always carry
  `vocal: null`**, where before it could carry a stale `"Male"`/`"Female"`. RD does not need
  to defend against that combination any more, but nothing forces it to stop.
  `genre` / `mood` may now also arrive as **`""`** where previously they were always one of
  the fixed values — an empty string means "user cleared it", not "unset by accident".
- `/explore/songs`'s tab bar and `src/lib/mv/community.ts`'s fixture genres changed together.
  Both are **seed data and UI**, not contract; the community entities have no `MuseApi`
  endpoint at all yet (`TBD-GL-05`).
- `CREDIT_PACKS` prices changed (five of six) per the 2026-09-08 "YCM FINAL Pricing
  (confirmed)" deck. `lib/user.ts` is **not** a C1–C8 surface; the was/now table is in that
  file's own comment and in `specs/areas/07-credits-iap.md` §1. **SKUs did not change** and
  are still app-shaped — see the new `TBD-CR-11`.

---

## 2026-08-27 — **C2 CHANGED** — `FeedbackTicketSchema.title` is REMOVED (Subject field deleted)

**Surface touched:** **C2** — `src/lib/api/schemas.ts`, `FeedbackTicketSchema`.

**This IS a contract change, and it is a removal, not an addition.** The frozen surface
snapshot moved in the same commit (`contract.surface.test.ts.snap`), deliberately.

### What moved

```diff
 FeedbackTicketSchema {
   attachment: array
   email: string
   language: string
   prodVerId: anyOf
   q: string
   questionTypeId: anyOf
-  title: string          // was: z.string().min(1).max(100)
 }
```

`FEEDBACK_SUBJECT_MAX` (was `100`) is deleted from `src/lib/feedback.ts` along with it.

### Why

Product owner, 2026-08-27: the **Subject** field is removed from the Send Feedback dialog.
It was the only source of `title`, so rather than substitute a placeholder the payload now
**omits `title` entirely**. Three alternatives were put to the product owner and explicitly
rejected: the Type label, the first 60 chars of the description, and a fixed constant string.
This reverses the old `AC-PROF-12` clause "`title` = Subject"; the spec moved too.

The dialog is now **four** fields, in order: **Type → Description → Attachment → Email**.

### What RD must do

1. **Answer TBD-PROF-07 — and the first half of it is bigger than `title`.** The product owner
   reconfirmed "don't send `title`" on 2026-08-27 with this reason: **Muse looks to be on a
   DIFFERENT API from YCO's CSB.** If that is right, then every value this contract inherited
   from the CSB/T3 documents is provisional, not just `title` — the four `questionTypeId`s
   (`313`/`348`/`204`/`211`), `prodVerId` `504`, and the attachment cap. So:
   **(a) name the endpoint Muse actually posts to.** (The CSB documents we worked from:
   API doc <https://ecl.cyberlink.com/dc/DocView.aspx?d=4828> · test tool
   <https://stage2.cyberlink.com/prog/support/app/feedback-test.htm>.)
   **(b) confirm it does not require a title.** If it does, do NOT invent a value — that comes
   back to the product owner; the Type label, a description excerpt and a fixed constant were
   all weighed and rejected.
2. Note that support agents lose the per-ticket subject line. Triage now has `questionTypeId`
   (5 categories) plus the free-text `q`. If that is unworkable for the CS team, say so —
   it is a product decision, not an implementation detail.

### Also in the same change (NOT a contract change, recorded here for completeness)

`FEEDBACK_MAX_TOTAL_BYTES` went **10 MB → 5 MB** (still cumulative across all attachments,
still refused whole). This is a `src/lib/feedback.ts` constant, not C1–C8. **5 MB is the
requirement**, product owner 2026-08-27. ⚠️ The old 10 MB came from YCO's CS spec AC-22 — a
document that, per point 1 above, may not even describe the endpoint Muse uses. **Don't "fix" it
back on the next read of that spec.** `MockMuseApi.submitFeedback`'s boundary check and its error
string moved with it, and the spec (`06-profile-account.md`) plus `specs/index.html` are in step.

---

## 2026-08-27 — **NO CONTRACT CHANGE** — `globals.css` matched the C7 prefix, nothing RD codes against moved

**Surface touched:** `web-app/src/app/globals.css`, which G4-g watches because `WATCH_PREFIX`
covers **all** of `web-app/src/app/` in order to catch **C7** (the route map, `src/app/**/page.tsx`).
`globals.css` is not a route and is not itself any of C1–C8.

**I looked, and this is not a contract change.** The whole diff is one added `@import`:

```css
@import "../styles/enhance-dialog.css";
```

It pulls in a new WA-authored stylesheet for the `/song/create` Enhance direction chooser, next to
the two `@import`s already there for the same reason (`community-profile-mv-preview.css`,
`consent-dialog.css`).

**C7 specifically:** no route added, removed, renamed, or re-parameterised. `src/app/**/page.tsx`
is untouched — `git diff --name-only` over `src/app/` returns `globals.css` and nothing else.

**What RD must do:** nothing. No interface, hook return key, URL shape, schema, or domain constant
changed. The only new surface is a set of CSS class names (`.enhance-dialog*`) consumed by exactly
one component, `src/components/ui/EnhanceButton.tsx`.

---

## 2026-08-19 — **C8 REMOVAL + C2 ADDITION** — credit costs now follow spec 11

**Surfaces:** **C8** (`src/lib/mv/types.ts`) — a **removal**, which C8 normally forbids, plus
additions. **C2** (`src/lib/api/schemas.ts`) — **additive**, one optional field and one new enum.

The prototype was charging placeholder numbers that `specs/areas/11-credit-consumption.md` had
already replaced. A 30s singing/1080p MV cost **200** here and **225** there; Merge MV cost **200**
here and **10** there; the storyboard tier did not exist at all. Found by the 2026-08-19 spec audit
and fixed against the spec, per the product owner.

### C8 — removed

| removed                | why                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `COST_STORYBOARD` (20) | §3.3 prices this in **tiers by song length** — 12 / 15 / 18. No single number is correct. |
| `COST_RENDER` (200)    | §3.2/§3.4 price this **per second**, and differently for Create MV vs Generate MV.        |
| `COST_REGEN` (20)      | §3.5 prices this **per second of the shot**, at a rate that depends on the shot's kind.   |

These three are gone rather than deprecated: a wrong constant left exported is a constant something
will keep importing. The old `TBD-CC-05` note argued the duration-dependent values should wait for
the backend because the resolution is "由後端回傳而非 hardcode". That conflated **who owns the number
at runtime** (the backend, still true) with **whether the prototype charges correctly today** (it
did not). `TBD-CC-06` — the payload field names — is genuinely still open, but it only ever blocked
the API _call_, never the arithmetic, and this prototype has no backend to call.

### C8 — added

`COST_UPLOAD_SONG` 45 · `COST_FROM_SCRIPT` 35 · `COST_RECREATE` 8 · `COST_MERGE` 10 ·
`COST_COVER` 4 (unchanged) · `COST_SONG_VOCAL` 6 / `COST_SONG_INSTRUMENTAL` 12 (unchanged), plus the
functions that combine them: `scriptCost(songSec)`, `createMvCost(mvType, res, sec)`,
`generateMvCost(mvType, res, sec)`, `recreateShotCost(kind, res, sec)`, and the helpers
`resolutionOf(settings)` (UI Standard/High → `720p`/`1080p`), `shotKind(scene, mvType)`,
`sceneDurationSec(range)`.

**These functions are the swap point.** When the backend returns prices, replace their bodies; every
caller and every test already goes through them. `contract.surface.test.ts` asserts them against
spec 11's own worked examples (225 / 95 / 28 / 12·15·18), so a rate-table edit that drifts from the
spec fails in CI rather than in a user's balance.

### C2 — added

- `ShotKindSchema` = `"sing" | "story"`.
- `SceneSchema.kind?: ShotKind` — **optional**, so a storyboard persisted before today still
  `.parse()`s; `shotKind()` supplies the fallback.

**Why the field exists:** §3.5 prices a Recreate by **the shot's own kind, not the MV's** — a Hybrid
MV bills `sing_*` for its singing passages and `story_*` for its narrative ones, and there is no
`hybrid_*` shot rate. Without this field a Hybrid MV's price is not computable. Decided by the
product owner 2026-08-19 after the audit surfaced it.

**RD must do:** have the storyboard generator populate `kind` per scene (the mock alternates for
`hybrid` and is uniform for `singing`/`storytelling` — a placeholder, not a product rule). Then
supply real prices through the seven functions above, and settle `TBD-CC-06` so the client can send
quantities. Note §3.4's worked example in the spec said `15 + 95 = 110`; that predated §6.1 adding
the `[1,40] = 12` tier, so a 30s song is **107**. The spec was corrected the same day.

**Not changed:** no `fetch()` was added — the balance is still local (`CreditsProvider`), so
`grep -rn 'fetch(' src` stays empty.

---

## 2026-08-19 — **NO CONTRACT CHANGE** — MV character-photo consent notice

**Surfaces: none of C1–C8 moved.** I looked at each one; this is the explicit statement the gate
asks for, not paperwork.

G4-g fired on `web-app/src/app/globals.css`, which it watches through its `web-app/src/app/`
prefix rule. That rule exists for **C7 (URL shapes)** and this is the documented false-positive
case: the edit is **one `@import` line plus its comment**, pulling in a new stylesheet. No route
was added, removed, or renamed; no `page.tsx` was touched.

**What actually shipped (UI, out of scope for this file, recorded only for context):** the first
character-photo upload on `/mv/room` now opens a biometric-data-processing consent notice
(`FaceConsentDialog`), and the file picker opens only after the user ticks the box and presses
CONTINUE. Product owner decisions, 2026-08-19: once per session · box mandatory · Sample Photos
not gated.

**RD must do — one thing, and it is not on any C-surface yet.**
`src/lib/mv/faceConsent.ts` holds the "has consented" flag **in a module-scoped variable**, so it
survives client-side navigation and resets on reload. That shape was chosen because this prototype
has no backend, and it is **deliberately not** a `localStorage` key — a browser-local consent
record is the wrong thing to inherit. A real consent record belongs on the **account**,
server-side. When the backend lands, replace `hasFaceConsent()` / `grantFaceConsent()` with a
profile field; that will be a **C4 addition** to `useAuth` (and possibly C1/C2 for the write), at
which point it gets its own entry here. Nothing to implement against today.

---

## 2026-08-17 — **C1 + C2 ADDITION** — `submitFeedback` (support ticket)

> **LANDED.** `submitFeedback` exists on `MuseApi`, is implemented in `mock.ts`, and the C1/C2
> snapshots in `contract.surface.test.ts` were re-recorded to include it. The recorded wire shape is
> `attachment · email · language · prodVerId · q · questionTypeId · title` — i.e. the CSB params
> themselves. (This entry was written a few hours ahead of the code, banner-flagged as unlanded;
> the banner is now replaced rather than the entry rewritten.)

**Surfaces:** **C1** (`contract.ts`) and **C2** (`schemas.ts`) — both **additive**, nothing existing
moves or is removed.

`/profile`'s **Send Feedback** stops discarding its input and becomes a real **CS support ticket**,
submitted through the **same CSB endpoint as the CS Chatbot**. Spec: `specs/areas/06-profile-account.md`
**§3.1** (field→param mapping, states, error behaviour) and §10 (the twelve decisions).

- **C2** — new `FeedbackTicket` schema whose **field names ARE the CSB params**: `email`,
  `questionTypeId`, `title`, `q`, `language`, `attachment`. The Zod type is the wire contract, so
  there is no mapping layer to keep in sync.
- **C1** — `submitFeedback(input): Promise<{ ticketId: string }>`, mocked in `mock.ts` (validate →
  short delay → fake id). **This is the whole swap point.**
- `Profile` / `useAuth` are **unchanged** — no `id` field. The ticket's **User ID is injected
  server-side**, deliberately diverging from the CS spec's §T3 where the frontend composes it into `q`.
- `q` carries the **description text alone** — no User ID, no Order ID (Order ID / Invoice # is not
  collected on web at all).
- `language` is the **product locale code** (`enu`…`ptg`), not BCP-47.

**RD must do:** point `submitFeedback` at the endpoint in the
[Feedback API document](https://ecl.cyberlink.com/dc/DocView.aspx?d=4828) (verify params against the
[API test tool](https://stage2.cyberlink.com/prog/support/app/feedback-test.htm)); send `attachment`
as `multipart/form-data` (any type, 10 MB total, enforced client-side too); inject the User ID from
the session; and supply the **two ids the spec cannot fill** — `prodVerId` for YouCam Muse Web (YCO's
is `504`) and the `questionTypeId` for **Community Report** (the other four are Purchase and Payment
`313` · Account `348` · Feature Issue `204` · Others `211`). Tracked as `TBD-PROF-06`.

**Real-client note:** the mock never reaches a network, so `grep -rn 'fetch(' src` stays empty. When
the real client lands, use the documented relaxation `YCM_REAL_API=1` (fetch allowed inside
`src/lib/api/` only) — see `DEVELOPER-HANDOVER` §4.

---

## 2026-08-12 (c) — **C4 REMOVAL** (AI Enhance is free) + **C8 repriced** (TBD-CC-05)

**Surfaces:** **C4** (`useCredits`) — a **removal**, which C4 normally forbids. **C8**
(`src/lib/mv/types.ts`) — two constants replaced, one revalued.

### C4 — `enhanceCost` / `consumeEnhance` are GONE

AI Enhance costs nothing (spec `areas/11` §5.5, closing TBD-CC-03). There is **no cloud-config
action for Enhance at all**, so billing it was never part of the approved credit model; the old
"first free per session, then 1 credit" rule was WA's own invention.

`useCredits()` is now `{ credits, addCredits }`. `providers.surface.test.ts` + its snapshot updated.

> **This breaks C4's "additive only" rule, deliberately.** The alternative was to keep two
> permanently-inert keys in a frozen contract, which would tell RD to implement billing that must
> not exist. Product decision 2026-08-12. **RD: if you built against `enhanceCost` /
> `consumeEnhance`, delete it — Enhance is free and has no action to bill.**

### C8 — song costs repriced, cover cost corrected

| before                    | after                                                                                    | why                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `COST_SONG = 10`          | **`COST_SONG_VOCAL = 6`** + **`COST_SONG_INSTRUMENTAL = 12`** + `songCost(instrumental)` | spec 11 §3.1 bills on the Instrumental toggle; one constant could not express it                                  |
| `COST_SONG_RECREATE = 50` | **`songRecreateCost` = `songCost`**                                                      | the flat 50 had **no counterpart anywhere** in spec 11 or the cloud config. A Recreate is just another generation |
| `COST_COVER = 10`         | **`COST_COVER = 4`**                                                                     | `edit_poster`, added in the 2026-08-12 cloud-config drop (closes TBD-CC-02)                                       |

`COST_STORYBOARD` (20), `COST_RENDER` (200) and `COST_REGEN` (20) are **unchanged and still
placeholders** — they are `base + rate × seconds` in spec 11, so no constant is correct. Their real
formulas are recorded in `types.ts`'s header. TBD-CC-05's own resolution is _"由後端回傳而非
hardcode"_, so a client-side calculator was deliberately NOT built.

Side effect worth knowing: `SongFlowProvider`'s `nextCost` ref is gone — it existed only to make one
Recreate charge a different amount.

### Also in this change (not a contract surface)

**`DEFAULT_CREDITS` 390 → 10** (`TBD-CR-06a`), plus a demo escape hatch. 10 is the free-tier rule and
**does not cover any MV** (cheapest MV path is 220), so a free account generates one vocal song and
then meets the paywall — intended. Because `AGENTS.md` also calls this a _CEO-demoable_ prototype,
`startingCredits()` reads **`NEXT_PUBLIC_DEMO_CREDITS`** and falls back to the rule. Set it to 1000
for a demo build; leave it unset everywhere else. No UI branch, nothing in the URL.

**RD action required:** drop any use of `enhanceCost` / `consumeEnhance`. Read song costs through
`songCost(instrumental)` rather than a flat constant. Treat all six `COST_*` as placeholders that the
backend will supply — `types.ts` says which are already right (`COST_COVER`, the two song costs) and
which are not.

**Notified:** ⚠️ **not yet sent** — same as the entries below.

**Verified by:** typecheck / lint / test:run 84/84 (C4 + C8 snapshots updated deliberately) / build /
designer:check 42/42; the five e2e that assert credit behaviour all re-run green.

## 2026-08-12 (b) — **C8 GREW: `COST_REGEN` + `COST_COVER` are now contract**

**Surface:** **C8** (`src/lib/mv/types.ts`) — **additive only**, which is what C8 permits.
No existing constant changed name or value.

**Change:** the two MV-Edit credit costs moved into the contract file.

```
COST_REGEN = 20   // per-scene Recreate   — was a module-local const in components/mv/MvEditor.tsx
COST_COVER = 10   // cover Recreate       — same
```

Both are also added to `contract.surface.test.ts`'s C8 snapshot, so they are now frozen like the
other four. Snapshot diff is exactly two added lines.

**Why this mattered:** C8 freezes the `COST_*` surface **in that one file**. These two lived in a
component, so **two of the six credit costs sat outside the RD contract** — they could be changed
without the C8 snapshot or the G4-g changelog gate noticing. A spec-vs-code audit on 2026-08-12
found it; RD reading C8 would have seen four of six credit costs and had no signal the other two
existed.

**Values are unchanged and are still placeholders.** `specs/areas/11` holds the authoritative
cloud-config rules and `TBD-CC-05` owns the revaluation. For the record, the authoritative mapping
now that the 2026-08-12 cloud-config update landed:

| constant     | cloud-config rule                                    | authoritative cost | prototype placeholder |
| ------------ | ---------------------------------------------------- | ------------------ | --------------------- |
| `COST_REGEN` | `edit_mv` + `recreate` + `sing_<res>`\|`story_<res>` | fixed + per-second | 20                    |
| `COST_COVER` | **`edit_poster`** (new in this config drop)          | 4 per result       | 10                    |

`edit_poster` also closes **TBD-CC-02** ("Edit MV cover Recreate — backend action missing").

**RD action required:** none now. When you wire real billing, read all six from `types.ts` — that
is now the complete set.

**⚠️ Separately, and bigger — see `specs/areas/11` `TBD-CC-06`:** the same config drop flipped
`consumedType` from `"duration"` to `"credit"` on all 23 actions, and the product owner confirmed
this moves the quantity/duration into the **frontend's** payload (it was previously derived
backend-side from the task). That IS an interface-contract change, but it is not yet implementable —
field name, unit, and how a delegating action's quantity maps to its sub-actions are all undefined.
Nothing in C1–C8 has moved for it yet.

**Notified:** ⚠️ **not yet sent** — same as the two entries below.

**Verified by:** typecheck / lint / test:run 84/84 (C8 snapshot updated deliberately, +2 lines) /
build / designer:check 42/42.

## 2026-08-12 — `/song/create` loses its `AuthGuard`; **no C1–C8 change**

**Surface:** **none of C1–C8.** `src/app/[locale]/song/create/page.tsx` trips the gate because
C7 is watched by the `src/app/` **prefix**, but **C7 is "URL shapes" and no URL moved** — the
route map is byte-identical, and `contract.surface.test.ts`'s C7 snapshot is untouched (verify:
`npm run test:run` stays 84/84 with no snapshot write).

**Change:** the route stopped wrapping its view in `AuthGuard`. `/song/create` is now reachable
by a logged-out user, matching `/mv/room` (which was opened to guests on 2026-08-07). The
sign-in gate moved from the route entry to the action:

| screen         | guest can                      | gate fires on                            |
| -------------- | ------------------------------ | ---------------------------------------- |
| `/mv/room`     | browse, Import Audio, describe | **Song Library**, **Create Music Video** |
| `/song/create` | browse, describe, pick mode    | **Create Song**                          |

Also changed, same reason, neither a contract surface: `shell/Sidebar.tsx`'s `GATED` set
(`{/mv/room, /song/create, /history, /profile}` → `{/history, /profile, /settings}`),
`shell/MobileTabBar.tsx`'s create sheet (no longer calls `requireLogin` before navigating;
its History entry still does), and `song/SongCompose.tsx` (`generate()` now wraps the whole
action in `requireLogin`).

**Why:** product decision 2026-08-12. Gating the nav click meant a guest tapping **Create MV**
or the phone ＋ sheet got a sign-in modal _instead of_ the screen, which walled off the entire
create flow and defeated the marketing Navbar's **Start for Free** (which lands on `/mv/room`).

**One ordering rule worth knowing, because it is a revenue path:** in `SongCompose.generate()`
the GL-01 insufficient-balance check runs **inside** the `requireLogin` callback. A logged-out
user is therefore never shown the Buy-Credits upsell — sign-in always comes first. Asserted in
`e2e/behaviour-regressions.spec.ts` ("a guest is never shown the credits upsell before signing in").

**RD action required:** none for the contract. If you rely on "these five routes are
`AuthGuard`-wrapped", the set is now **four**: `/history`, `/profile`, `/profile/credits`,
`/settings`. Specs 01 / 02 / 03 / 09 were updated in the same change (AC-AUTH-08, AC-MV-01b,
AC-SONG-01b).

**Notified:** ⚠️ **not yet sent** — same as the 2026-08-12 (a) entry below. Whoever lands this
must tell RD and replace this line.

**Verified by:** typecheck / lint / test:run 84/84 / build / designer:check 42/42 all green;
`e2e` G5-d#3 block **11/11**, which now also covers `/profile/credits` (previously untested) and
repairs a test that had never passed — see below.

**Bonus fix, unrelated to the contract:** `e2e`'s "G5-d#3 /mv/room's gate moved to Create Music
Video" had been failing since the commit that introduced it (`0748b66`). It composed via
`composeMv()`, which picks a song through **Song Library** — the very control that same commit
put behind `requireLogin`. The test now imports audio (deliberately ungated) instead.

## 2026-08-11 (b) — `globals.css` touched under `src/app/`; no contract change

**Surface:** none of C1–C8 — this is a styling-only edit to `src/app/globals.css`, which the
gate watches by prefix (`src/app/`) because that directory also holds `page.tsx` route files,
not because every file under it is a contract surface.

**Change:** three rules, none of them C7 (no route/URL shape touched):

- `.app-layout__content { z-index: 2; }` — raises page content above the footer's own
  `z-index: 1` so the fixed `SongPlayBar` isn't painted over by a later-in-DOM footer.
- `body:has(.song-bar) footer.footer { display: none; }` — hides the footer entirely while
  the song player bar is open.
- `textarea:focus-visible, input:focus-visible { outline: none; }` — drops the global purple
  focus ring specifically on text inputs (kept on buttons/links for accessibility).

**Why:** designer requests, 2026-08-11 (song player bar layering/footer overlap, and the
default focus-ring color reading as an error state on text fields).

**RD action required:** none — no route, schema, provider, or domain-constant surface moved.

**Notified:** N/A — recorded here per G4-g; no RD action follows.

## 2026-08-11 — Credits Detail moves from a modal to a route. **C7 changed — this is the declared PR.**

**Surface: C7.** `src/app/[locale]/profile/credits/page.tsx` added. `the URL shapes RD
deep-links against are unchanged` snapshot updated: `/[locale]/profile/credits` inserted
(alphabetical, between `/[locale]/profile` and `/[locale]/settings`).

**Why:** plan §2.1 scoped Credits IAP (`CreditsPage` + `CreditsDialog` + `UpgradeDialog`) as
"modal, not route" specifically to avoid a C7 change, since DP's version is a route
(`/account/credits`) but WA opens it from the credit pill anywhere in the app. The designer
asked for DP's actual full-page treatment instead (2026-08-11) — overriding that scoping
decision, not an oversight. `CreditsDetailModal` is deleted; its content moved into
`CreditsView`, rendered by the new route with `DetailNavbar` (fallback `/profile`, same
pattern as the existing `/settings` sub-route) instead of `Modal`.

**What did NOT move:** Buy Credits (`BuyCreditsModal`) and Upgrade (`SubscribeModal`) stay
modals — DP has no route for either of those, so nothing about them is a C7 concern. Both are
opened from the new page exactly as they were opened from the old modal.

**What RD must do:** nothing breaks — no existing URL changed or was removed, this is a pure
addition. If RD wants to deep-link straight to a user's credit balance, `/profile/credits` now
exists for that.

| Surface | Path                          | Diff                                                                                    |
| ------- | ----------------------------- | --------------------------------------------------------------------------------------- |
| C1      | `src/lib/api/contract.ts`     | untouched                                                                               |
| C2      | `src/lib/api/schemas.ts`      | untouched                                                                               |
| C3      | `src/lib/api/index.ts`        | untouched                                                                               |
| C4      | the five providers            | untouched — `CreditsView` only CONSUMES `useCredits`/`useAuth`, both long-standing keys |
| C5      | `src/lib/authStore.ts`        | untouched                                                                               |
| C6      | `config.ts` / `middleware.ts` | untouched                                                                               |
| C7      | `src/app/**/page.tsx`         | **one route added**: `/[locale]/profile/credits`                                        |
| C8      | `src/lib/mv/types.ts`         | untouched                                                                               |

---

## 2026-08-07 — the landing page migrated. **No contract change.**

**Surface: none.** The gate flagged this change because it touches `src/app/globals.css`, which is
watched as part of C7's neighbourhood. **It is a deletion of dead CSS, not a contract change**, and
this entry is the explicit statement the gate asks for rather than paperwork.

**What actually moved in that file:** the `@keyframes marquee` block and the three class names it
drove (`.marquee-wrap`, `.marquee-animate`, `.marquee-clone`). They existed for Home's 45s infinite
Trending MV rail, which DP does not have and which the product owner decided to delete with the
landing-page migration. Their only consumer went with them.

**What RD must do: nothing.** No endpoint, no wire format, no cost constant, no hook key, no URL.

**Checked rather than assumed, since this slice rewrote a whole route:**

| Surface | Path                          | Diff                                                                                                             |
| ------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| C1      | `src/lib/api/contract.ts`     | untouched                                                                                                        |
| C2      | `src/lib/api/schemas.ts`      | untouched                                                                                                        |
| C3      | `src/lib/api/index.ts`        | untouched                                                                                                        |
| C4      | the five providers            | untouched — the new screen only CONSUMES `requireLogin` and `patchSongCompose`, both long-standing keys          |
| C5      | `src/lib/authStore.ts`        | untouched                                                                                                        |
| C6      | `config.ts` / `middleware.ts` | untouched                                                                                                        |
| C7      | `src/app/**/page.tsx`         | untouched — `/`'s `page.tsx` still returns `<HomeView />`; the rewrite is entirely inside `src/components/home/` |
| C8      | `src/lib/mv/types.ts`         | untouched                                                                                                        |

**One thing RD should know even though it is not a contract change:** `web-app/public/assets/hero/`
is new and is 13 MB of vendored demo media (8 mp4 + 8 posters), referenced by path string from
`src/components/home/heroItems.ts`. Four of those filenames contain a space and are
`encodeURIComponent`-ed at the reference site. When real hero content is served, that module is the
single place to change.

---

## 2026-08-06 — C4 gains two setters, additively. Everything else: unchanged.

**Surface:** **C4** (`useMvFlow`, `useSongFlow` return keys). **Additive only — nothing renamed,
nothing removed.**

| Hook          | New key         | Type                                           |
| ------------- | --------------- | ---------------------------------------------- |
| `useMvFlow`   | `setResultUrl`  | `Dispatch<SetStateAction<string \| null>>`     |
| `useSongFlow` | `setSongResult` | `Dispatch<SetStateAction<SongResult \| null>>` |

**Why.** `/history`'s done MV/song rows used to open a modal; they now navigate to `/mv/result` /
`/song/result`, which is what DP does. Both result screens render from the live MV/Song flow and
guard back to their flow entry when it is empty, so a row has to write its artifact into the flow
before navigating — the same seed-then-navigate the storyboard rows already used. These two
setters are that write. `setCompose` / `setStoryboard` were already exposed for exactly this
reason; these complete the pair.

**What RD must do: nothing.** No wire format, no endpoint, no cost constant changed. When the real
history endpoint lands (`TBD-GL-04`), the seeding in `src/components/history/useOpenCreation.ts` is
the one place that fabricates a result from a history row, and it is where a real fetch belongs.

**Everything else is unchanged, and that was checked rather than assumed:**

| Surface | Path                                          | Diff                                                                                                                                                                               |
| ------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1      | `src/lib/api/contract.ts`                     | none                                                                                                                                                                               |
| C2      | `src/lib/api/schemas.ts`                      | none                                                                                                                                                                               |
| C3      | `src/lib/api/index.ts`                        | none                                                                                                                                                                               |
| C4      | `src/components/providers/**`                 | **+2 keys, additive** (above)                                                                                                                                                      |
| C5      | `src/lib/authStore.ts`                        | none                                                                                                                                                                               |
| C6      | `src/lib/i18n/config.ts`, `src/middleware.ts` | none                                                                                                                                                                               |
| C7      | every `src/app/**/page.tsx`                   | **URL shapes unchanged**; two pages gained a `<Suspense>` wrapper because their view now reads `?id=`. `?id=` is optional on both — omitted, the screens behave exactly as before. |
| C8      | `src/lib/mv/types.ts`                         | none                                                                                                                                                                               |

`providers.surface.test.ts` (G4-b) is green: the add-only baseline test passes untouched, and the
shape snapshot was re-recorded with the two additions.

---

## 2026-08-06 — Phase 3 finished (16 of 16 routes). **C1–C8 diff for RD purposes: ZERO.**

**Surface:** none. This entry exists because the migration was large enough that "no contract
change" is itself the thing RD needs stated, not assumed.

**What happened:** the whole designer-UI migration landed — slices 3a…3k, every route in the
plan's §2.1 table. Eleven screens were rewritten, six overlays replaced, four shared components
added (`MvSheet`, `TemplateSheet`, `useDialogTransition`, `DpIcon`'s `as` prop).

**Verified, not asserted.** `git diff 5296f1a..HEAD` is EMPTY for every gated surface:

| Surface | Path                                                             | Diff |
| ------- | ---------------------------------------------------------------- | ---- |
| C1      | `src/lib/api/contract.ts`                                        | none |
| C2      | `src/lib/api/schemas.ts`                                         | none |
| C3      | `src/lib/api/index.ts`                                           | none |
| C4      | `src/components/providers/**` (hook return keys)                 | none |
| C5      | `src/lib/authStore.ts`                                           | none |
| C6      | `src/lib/i18n/config.ts`, `src/middleware.ts`                    | none |
| C7      | every `src/app/**/page.tsx` (URL shapes)                         | none |
| C8      | `src/lib/mv/types.ts` (`COST_*`, `DEFAULT_SETTINGS`, predicates) | none |

Reproduce it yourself:

```bash
git diff --stat 5296f1a HEAD -- src/lib/api src/lib/authStore.ts src/lib/i18n/config.ts \
  src/middleware.ts src/lib/mv/types.ts src/components/providers 'src/app'
```

**The one `src/lib` file that DID change is `src/lib/user.ts`** (+123/−17, slice 3f) — the
`SUBSCRIPTION_PLANS` / `CREDIT_PACKS` data. It is not a gated surface, but it is where the
Business Model's prices and credit grants live, so RD should read it before wiring real IAP.
The designer prototype's own markup disagreed with the Business Model in two places and
hardcoded `/ week` on all three plan cards including Yearly; WA renders every number from this
file instead, which is why it grew.

**Still owed to RD as its own PR, deliberately NOT done here:** S4's removal of `bpm` /
`musicKey` from `SongCompose`. §11 requires a C8 change to travel alone. Slice 3j removed the
Tempo and Key CONTROLS from `/song/create` and left the FIELDS untouched, still carrying
`DEFAULT_SONG_COMPOSE`'s values into every request. `e2e`'s `3j / S4` guards that boundary in
both directions.

---

## 2026-08-05 — `/explore/songs` and `/song/play` now render one shared view; **URL shapes unchanged**

**Surface:** C7 (`src/app/[locale]/explore/songs/page.tsx`, `src/app/[locale]/song/play/page.tsx`).

**Change:** both files were rewritten to render the same component
(`src/components/song/SongDetailView`, wrapped in `<Suspense>`) instead of two separate views.
**Nothing about either URL moved:** both routes still exist, both still accept the same query
parameters (`?id=`, and `?tab=` on the explore side), and no path, segment, or parameter name
changed. **C7 diff for RD purposes: zero.**

**Why it looks like a contract change and is not.** The designer's `SongDetailPage` is a
two-column screen — song list on the left, Now Playing on the right, sharing one `<audio>` — and
at ≥1024px CSS makes those columns an exact 1:1 split. Migrating "the list" and "the player" as
separate screens would leave half of a 1440px viewport empty. So one view now serves both URLs.

**Keeping both `page.tsx` files was the specific reason this approach was chosen** over merging
them into a single route: every link RD or anyone else has pointing at either URL keeps working,
and this gate stays at zero diff. If we had merged the routes, this entry would be reporting a
breaking change instead.

**Also in this change, and explicitly NOT contract surface:**

- Song audio URLs are derived per id in `src/lib/mv/community.ts` (`songAudioUrl`). **`CommunitySongSchema` (C2) gained no `audio` field** — same discipline as `mvCoverRatio` in the
  previous slice. When the real API grows an `audio` field, that function is the single place to
  replace. Until then the whole catalog maps onto the two demo mp3s.
- The 30s free-playback cap is gone from this screen (product decision S1/S3). No API, cost, or
  entitlement constant moved: `src/lib/mv/types.ts` (C8) and `src/lib/api/**` (C1–C3) are
  untouched in this change — verified by `git diff`.

**RD action required:** none. No interface, schema, cost, locale, or URL changed.

**Notified:** recorded here; flag at the next sync if any of you deep-link `/song/play` with
query parameters beyond `?id=`, since that is the one thing this screen now reads more of.

---

## 2026-08-04 — Phase 1 token swap; no contract change, but ONE thing you must not drop

**Surface:** the gate flagged `src/app/globals.css` and `src/app/layout.tsx` because they sit
under `src/app/**`. **Neither is a `page.tsx`, so no URL shape moved — C7 is unchanged, and so
are C1–C6 and C8.** Stating that explicitly is the point of this entry.

**What changed:** `src/styles/tokens.css` is now the DESIGNER's token file, copied wholesale from
`designer-prototype/` and replaced wholesale on every drop. WA's previous token names did not
disappear — they moved to the new `src/styles/token-aliases.css`, frozen at their existing values,
and shrink as screens migrate. Stylesheet load order is now
`tokens -> token-aliases -> tailwind -> designer`. Six breakpoints replaced the old two.

**The one thing to carry:** the root layout now sets **`<html data-theme="dark">`**, and it is
load-bearing, not cosmetic. The designer's token file ships light AND dark, and its `:root` block
is the LIGHT one. If you rebuild or replace the root layout and drop that attribute, every
`--color-*` silently resolves to its light value while the app still paints dark surfaces from the
alias layer. It presents as a random CSS bug with no error anywhere. Keep the attribute.

**RD action required:** none for C1–C8. Just don't drop `data-theme="dark"` when you touch the
root layout, and don't hand-edit `tokens.css` — a value you change there is lost at the next
designer drop. WA-specific semantic names belong in `token-aliases.css`.

**Verified by:** Phase 1's acceptance is "old screens unchanged", checked two independent ways and
both zero: **G2-b** computed-style census, 19 routes x 4 widths, 17,704 element samples, diff = 0;
**G2-c** pixel diff, 114 screenshots across 6 widths, 0 differing. Plus typecheck / lint /
test:run (76) / build and 47 e2e green.

## 2026-08-02 (b) — docs corrected to match code; no contract change

**Surface:** C9 (`docs/DEVELOPER-HANDOVER.md`) — documentation only. **C1–C8 unchanged.**

**Change:** §6 was materially wrong and RD reads it as the source of truth:

- It said **"Credits are display-only … nothing in the codebase subtracts them"**. False —
  generation charges on job start and refunds from the poll's `onError` (GL-01). Replaced with a
  cost/charge/refund table.
- The plan table listed a **non-existent `super` plan** and wrong prices for `weekly` ($9.99, real
  $19.99) and `yearly` ($69.99, real $59.99). Replaced with the real three tiers + SKUs.
- Added where the insufficient-balance guard actually lives: **`MvRoom.selectMode()`** for both MV
  modes, `SongCompose` / `SongResultView` for song. Reading only `MvFlowProvider` makes it look
  absent (it charges unconditionally) — that misreading cost us a wrong finding during this pass.

**Why:** the redesign migration is UI-only and must be zero-diff to RD, but the written contract had
already drifted from the code. A wrong doc is as dangerous as a wrong interface.

**RD action required:** re-read §6 if you built anything against the old credits text. Nothing in
C1–C8 moved, so no code changes on your side.

**Verified by:** `e2e/behaviour-regressions.spec.ts` (46 e2e tests, all green) now proves the charge
amounts, the refund, and the insufficient-balance routing. `.claude/hooks/stop-verify.sh` runs it.

## 2026-08-02 — baseline established, no contract change

The C1–C8 surface was frozen into snapshot tests. **Nothing RD depends on moved.**

- Added `src/lib/api/contract.surface.test.ts` — freezes C1, C2, C3, C5, C6, C7, C8.
- Added `src/components/providers/providers.surface.test.ts` — freezes C4 (additive-only).
- Added `scripts/check-rd-changelog.sh` — Gate G4-g, this file's enforcement.
- Both tests run inside `npm run test:run`, which `.claude/hooks/stop-verify.sh` already
  gates on, so a contract break now fails before a session can report done.

**RD action required:** none. But please confirm the C1–C8 list in §9 is actually everything
you depend on — the gate is only as good as that list. Anything missing, tell us and we add it.

Recorded baseline at this point:

- `MuseApi`: `createMvJob`, `createSongJob`, `enhancePrompt`, `getMvJob`, `getSongJob`, `renderMvJob`
- `LOCALES`: `enu jpn kor cht chs deu fra esp ptg` (9), English unprefixed
- Costs: `COST_STORYBOARD 20` · `COST_RENDER 200` · `COST_SONG 10` · `COST_SONG_RECREATE 50`
- Auth: `localStorage["muse_auth"]`
- Routes: 20 under `/[locale]`

<!-- Template — copy for the next entry:

## YYYY-MM-DD — <one-line summary>

**Surface:** C_ (<file>)
**Change:** <before → after>
**Why:** <reason; link the decision if there is one>
**RD action required:** <exactly what they must do, or "none">
**Notified:** <who, when, where>
-->
