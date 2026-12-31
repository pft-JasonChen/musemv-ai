// Gate G5-d — the 10 behaviour regressions.
// docs/archive/redesign-migration-plan-2026-08-01.md §10 G5-d.
//
// WHY THIS FILE EXISTS
//   The plan lists 10 behaviours the designer prototype (DP) has NONE of, and says
//   each "要在移植後主動證明它還在" — actively prove it survived. As prose in a
//   markdown table that is a convention: the reviewing agent reads the list, decides
//   it looks fine, and ticks it. This file turns the list into 12 executable tests so
//   the claim is checked by the machine instead of asserted by whoever is reviewing.
//
//   Coverage map (plan G5-d item -> test):
//     1  credits charged + refunded on failure ....... "charges", "refunds"
//     2  insufficient balance routes to IAP .......... "song upsell", "MV has no guard" (test.fail)
//     3  AuthGuard 5 routes + action-level login ..... "AuthGuard", "requireLogin"
//     4  flow-guard on direct deep link .............. "flow-guard"
//     5  [fail] path: fail + Back-only + History Failed "fail path"
//     6  job polling 0 -> 100 ........................ "polling"
//     7  Pro gate: High crown ........................ "Pro gate: High"
//        …its 30s-preview half INVERTED by slice 3b ... "S3 / G5-d#7 inverted"
//     8  publish -> confirm -> reviewing ............. "publish"
//     9  i18n: 11 locales, localePath not bypassed .... "i18n"
//    10  enhancePrompt goes through api .............. "enhancePrompt"
//
// COSTS ARE IMPORTED, NOT HARDCODED — if C8 changes, these tests follow it instead
// of silently testing stale numbers. contract.surface.test.ts freezes the values;
// this file checks the app actually applies them.

import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { COST_FROM_SCRIPT, COST_MERGE, COST_RECREATE } from "../src/lib/mv/types";
import { SONG_IDEA_PROMPTS, LYRIC_PRESETS } from "../src/lib/mv/songIdeas";
import { DEFAULT_CREDITS, SUBSCRIPTION_PLANS } from "../src/lib/user";
import { DEFAULT_LOCALE, HTML_LANG, LOCALES, localePath } from "../src/lib/i18n/config";

const MV_DESCRIPTION = "A glamorous neon-lit night drive through the city.";
/** MockMuseApi.FAIL_TRIGGER — a description containing this fails the job at 60%. */
const FAIL_TRIGGER = "[fail]";

// ── helpers ─────────────────────────────────────────────────────────────────
/** Seed the mock auth flag before any page script runs, so AuthGuard sees a user. */
async function login(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem("muse_auth", "1"));
}

/**
 * Give the account enough credits to drive a full generation flow, **in place**.
 *
 * Needed since 2026-08-12: `DEFAULT_CREDITS` dropped 390 → 10 (`TBD-CR-06a`), so a
 * fresh free account cannot afford a storyboard (20) or a render (200), and every
 * multi-step flow test would otherwise stop at the IAP upsell — which is the
 * intended product behaviour, not a bug.
 *
 * ⚠️ **Call this AFTER `page.goto()`, never before, and never navigate between
 * funding and the flow under test.** `subscribed` and the credit balance are
 * in-memory React state (`AuthProvider` / `CreditsProvider`); only `muse_auth`
 * persists to localStorage (AUTH-E1 / `TBD-GL-04`). A `goto` is a full page load,
 * so it resets the balance straight back to 10 — which is exactly how the first
 * two attempts at this helper failed, silently, with the flow then stopping at the
 * upsell instead of erroring.
 *
 * It funds through the REAL subscribe flow rather than injecting a balance, so the
 * path a user actually takes stays exercised (and CR-06 keeps holding: credit packs
 * are subscriber-only, so subscribing IS how you get funds). Featured card =
 * Weekly Pro = 1,000 credits.
 */
async function fundAccount(page: Page, plan: "weekly" | "weekly_pro" = "weekly_pro") {
  await page.getByRole("button", { name: "Upgrade" }).first().click();
  // DP's dialog is one Subscribe button PER CARD, not a shared selection, so the
  // card decides the plan — same locator the 3f tests use. Weekly Pro (featured)
  // grants 1,000; Weekly grants 200, which some tests need because they assert on
  // a LOW balance afterwards and 1,000 would overshoot the precondition.
  const card =
    plan === "weekly_pro"
      ? page.locator(".upgrade-dialog__card--featured")
      : page.locator(".upgrade-dialog__card").first();
  await card.getByRole("button", { name: "Subscribe" }).click();
  await expect(page.getByRole("dialog", { name: "Upgrade Your Plan" })).toBeHidden();
  await expect.poll(() => balance(page)).toBeGreaterThan(DEFAULT_CREDITS);
}

/** Current header credit balance. Keeps the sign — the balance can go negative (TBD-CR-08). */
async function balance(page: Page): Promise<number> {
  const txt = await page.getByTestId("credit-balance").first().innerText();
  const m = txt.replace(/[^\d-]/g, "");
  expect(m, `credit pill had no number in "${txt}"`).not.toBe("");
  return Number.parseInt(m, 10);
}

/** Fill the MV compose form (description + a library song) so the CTA enables. */
async function composeMv(page: Page, description = MV_DESCRIPTION) {
  await page
    .getByPlaceholder("Describe your video to help AI create a more compelling story.")
    .fill(description);
  await page.getByRole("button", { name: "Song Library" }).click();
  // Name matching is substring-by-default and the sheet portals to document.body, so
  // an unscoped { name: "Use" } can resolve to a page-level "Use …" button under the
  // scrim. Scope to the dialog and match exactly. (Same trap fixed in mv-flow.spec.ts.)
  const chooseSong = page.getByRole("dialog", { name: "Choose Song" });
  // Slice 3g-2: DP reveals the row's "Use" pill only while the row is active, so
  // hover the row first or the pill is `pointer-events: none`.
  const songRow = chooseSong.locator(".mv-song-picker__row").first();
  await songRow.hover();
  await songRow.getByRole("button", { name: "Use", exact: true }).click();
  await trimConfirm(page).click();
  await expect(page.getByRole("button", { name: "Create Music Video" })).toBeEnabled();
}

/**
 * The Trim sheet's confirming action. Slice 3g-2 replaced WA's "Use Trimmed Audio"
 * button with DP's Cancel/Confirm footer row (the phone header check is the same
 * action, and is the only one rendered below 768px).
 */
function trimConfirm(page: Page) {
  return page
    .getByRole("dialog", { name: "Trim Audio" })
    .getByRole("button", { name: "Confirm", exact: true });
}

/** A locator's box once it has stopped moving — see the `.song-bar` note below. */
async function settledBox(loc: ReturnType<Page["locator"]>) {
  let prev = await loc.boundingBox();
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const next = await loc.boundingBox();
    if (prev && next && prev.x === next.x && prev.y === next.y && prev.width === next.width) {
      return next;
    }
    prev = next;
  }
  expect(prev, "the bar never settled").not.toBeNull();
  return prev!;
}

/**
 * `.history-card` count once it has stopped changing between reads — the
 * first navigation to any route under `next dev` can take a moment to
 * compile, so an immediate `.count()` right after `goto`/a client nav can
 * undercount a page that is still rendering. Mirrors `settledBox`'s
 * poll-until-stable shape above.
 */
async function stableHistoryCardCount(page: Page): Promise<number> {
  const loc = page.locator(".history-card");
  let prev = -1;
  for (let i = 0; i < 30; i++) {
    const cur = await loc.count();
    if (cur === prev) return cur;
    prev = cur;
    await page.waitForTimeout(300);
  }
  return prev;
}

/** Kick off a storyboard-first generation from a composed MV room. */
async function startStoryboard(page: Page) {
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();
}

/**
 * The credit number a control is SHOWING, as an integer.
 *
 * Since 2026-08-19 none of the MV prices is a constant — spec 11 bills per
 * second of the trimmed song and per resolution tier, so the same dialog says
 * different things for different tracks. Tests therefore assert the invariant
 * that actually matters, "you are charged exactly what the button said", rather
 * than re-implementing the price table and drifting from it.
 */
async function shownCost(page: Page, selector: string): Promise<number> {
  const loc = page.locator(selector);
  await loc.first().waitFor({ state: "attached" });
  // `textContent`, not `innerText`: some of these badges live inside a
  // `FloatingCTA` that is not laid out at every width, and `innerText` returns
  // "" for anything the layout engine skipped. The number is still the contract.
  const texts = await loc.allTextContents();
  for (const t of texts) {
    const n = /(\d+)/.exec(t.replace(/[\s,]/g, ""));
    if (n) return Number(n[1]);
  }
  throw new Error(`no credit number found in ${JSON.stringify(texts)} (${selector})`);
}

// ════════════════════════════════════════════════════════════════════════════
// G5-d #1 — credits are charged, and refunded when the job fails
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#1 charges the script then the render, exactly as displayed", async ({ page }) => {
  test.slow(); // two full mock generations
  await login(page);
  await page.goto("/mv/room");
  await fundAccount(page);
  const before = await balance(page);

  await composeMv(page);

  // Read the price off the dialog BEFORE committing to it (spec 11 §3.3).
  await page.getByRole("button", { name: "Create Music Video" }).click();
  const scriptPrice = await shownCost(page, ".mv-mode-card__tag--credit");
  await page.getByText("Create Storyboard First").click();

  await page.waitForURL("**/mv/storyboard");
  const afterStoryboard = await balance(page);
  expect(
    afterStoryboard,
    `storyboard should charge exactly the ${scriptPrice} it advertised (GL-01 charges at job start)`,
  ).toBe(before - scriptPrice);

  // …and again for Generate MV (§3.4), whose price is lower than a direct
  // render by exactly the amount the script already cost.
  const renderPrice = await shownCost(page, ".song-create__cta-credits");
  await page.getByRole("button", { name: /Create MV/ }).click();
  await page.waitForURL("**/mv/result");
  expect(await balance(page), `render should charge exactly the ${renderPrice} it advertised`).toBe(
    afterStoryboard - renderPrice,
  );
});

test("G5-d#1 refunds the charge when the job fails", async ({ page }) => {
  await login(page);
  await page.goto("/mv/room");
  await fundAccount(page);
  const before = await balance(page);

  await composeMv(page, `${MV_DESCRIPTION} ${FAIL_TRIGGER}`);
  await startStoryboard(page);

  // GL-01: the refund runs from pollJob's onError, so wait for the failure UI first.
  // /mv/thinking's failure state offers Back only (no Retry, product owner 2026-09-02).
  await expect(page.getByText("Generation Failed")).toBeVisible();
  await expect
    .poll(() => balance(page), {
      message:
        'a failed job must refund the full charge so the "credits were not charged" copy stays true',
    })
    .toBe(before);
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #2 — insufficient balance routes to IAP instead of generating
// ════════════════════════════════════════════════════════════════════════════
// GL-01, enforced in MvRoom.selectMode() — NOT in MvFlowProvider. The provider's
// startStoryboard/startRender charge unconditionally; the balance check lives one
// level up, at the point the user picks a mode:
//     const cost = mode === "storyboard_first" ? storyboardCost : directCost;
//     if (credits < cost) { setBuyOpen(true); return; }
// Reading only the provider makes it look like there is no guard. There is.
//
// REWRITTEN 2026-08-19, and it was already RED before that. The test drove two
// full generations to drain the balance, on the arithmetic "DEFAULT_CREDITS 390
// − 20 − 200 = 170". `DEFAULT_CREDITS` became **10** on 2026-08-12 and this test
// never called `fundAccount`, so it could not afford the FIRST job and timed out
// waiting for `/mv/storyboard`. Nothing about the drain was needed any more: a
// free account is already below every price, so the test now asserts the refusal
// directly. (Found by the spec audit's follow-up, after the two `3c` failures.)
//
// Every hop below is a CLIENT-SIDE click on purpose: CreditsProvider keeps the
// balance in plain useState (DEVELOPER-HANDOVER §6 "Persistence asymmetry"), so any
// page.goto() reloads the app and resets it to DEFAULT_CREDITS — a drain built on
// goto() would silently prove nothing.
test("G5-d#2 insufficient balance routes to IAP instead of generating", async ({ page }) => {
  test.slow();
  await login(page);
  await page.goto("/mv/room");
  const before = await balance(page);

  await composeMv(page);

  // No draining run any more — a free account IS the low balance. Both prices on
  // the dialog must exceed it, which is the precondition the old two-generation
  // drain existed to manufacture.
  await page.getByRole("button", { name: "Create Music Video" }).click();
  const prices = await page.locator(".mv-mode-card__tag--credit").allTextContents();
  const numbers = prices.map((t) => Number(/(\d+)/.exec(t.replace(/[\s,]/g, ""))?.[1] ?? 0));
  expect(numbers.length, "both mode cards must advertise a price").toBe(2);
  for (const n of numbers) {
    expect(
      n,
      `precondition: ${n} must be unaffordable on a ${before}-credit account`,
    ).toBeGreaterThan(before);
  }

  await page.getByText("Create MV Directly").click();

  // The point: no job starts, no navigation, and an IAP surface opens instead.
  //
  // WHICH surface depends on tier (CR-06): credits are sold to Muse Pro subscribers
  // only, so BuyCreditsModal renders SubscribeModal for a free account and the pack
  // picker ("Buy Credits") for a subscriber. This test signs in as a free user, so
  // it gets Subscribe — accept either so the test tracks the rule rather than one
  // tier's rendering of it.
  //
  // Slice 3f renamed the sell surface to DP's own title, "Upgrade Your Plan"
  // (the "Muse Pro" name now belongs to the already-subscribed state). The copy
  // is the selector, so it is updated here as part of that slice, not patched
  // around — see AGENTS.md, "e2e selectors are exact UI copy".
  await expect(
    page.getByRole("dialog", { name: /Upgrade Your Plan|Muse Pro|Buy Credits/i }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/mv/room");
  expect(await balance(page), "a refused generation must not charge").toBe(before);
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #3 — AuthGuard on every signed-in-only route
// ════════════════════════════════════════════════════════════════════════════
// NEITHER create route is in this list. `/mv/room` dropped its `AuthGuard` on
// 2026-08-07 (designer request) and `/song/create` followed on 2026-08-12
// (product decision) — a guest must be able to open both and compose before
// deciding to sign in. Their gates are on the actions instead; see the
// "guest-reachable" blocks below, which assert that for each of them.
//
// `/profile/credits` joined the list on 2026-08-12. It became a route on
// 2026-08-11 and was guarded from the start, but nothing here covered it for a
// day — the standing `a11y.spec.ts` sweep never seeds auth, so a guarded route
// can look green while only its sign-in wall was ever tested.
const GUARDED_ROUTES = ["/settings", "/profile", "/history", "/profile/credits"];

for (const route of GUARDED_ROUTES) {
  test(`G5-d#3 AuthGuard: ${route} is closed to guests`, async ({ page }) => {
    // No login() — arrive as a guest.
    await page.goto(route);
    // AuthGuard renders null and calls requireLogin(), which opens the sign-in modal.
    await expect(page.getByRole("dialog", { name: /Sign in/i })).toBeVisible();
  });
}

test("YMW260916P0020: signing out goes Home WITHOUT re-opening the sign-in modal", async ({
  page,
}) => {
  // Sign Out lives on /settings, which is itself in GUARDED_ROUTES above. So
  // flipping `loggedIn` to false tripped the guard on the very page the user was
  // standing on, and asked them to sign back in the instant they asked to leave.
  // Product owner ruled 2026-09-17 that there is no automatic sign-in popup after
  // sign-out; the prototype was still doing it, reproduced 2026-09-22 both on
  // musemv-ai.vercel.app and locally (URL was home AND `.login-modal--sign-in`
  // was mounted).
  //
  // The GUEST half of the guard is already covered by the `G5-d#3` loop directly
  // above, and that pairing is the point: "stop opening the modal" must not be
  // implementable by deleting the gate. Both tests have to pass together.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/settings");

  await page.locator(".account-page__row").filter({ hasText: "Sign Out" }).click();
  await page.waitForURL((url) => new URL(url).pathname === "/");

  // Really signed out — otherwise "no modal" would be trivially true.
  await expect(page.getByRole("button", { name: /Log ?in|Sign ?in/i }).first()).toBeVisible();

  // Absence has to be asserted over time, not once: the modal was opened by an
  // effect, so a single check right after the navigation can pass before the
  // effect has even run.
  await expect(page.locator(".login-modal--sign-in")).toHaveCount(0);
  await page.waitForTimeout(1500);
  await expect(page.locator(".login-modal--sign-in")).toHaveCount(0);
});

test("G5-d#3 /mv/room is guest-reachable, unlike the routes above", async ({ page }) => {
  // No login() — arrive as a guest. If `/mv/room` were still behind AuthGuard
  // this would render nothing and pop the sign-in dialog, same as the loop above.
  await page.goto("/mv/room");
  await expect(page.getByRole("dialog", { name: /Sign in/i })).not.toBeVisible();
  await expect(page.locator(".mv-create__panel")).toBeVisible();
});

test("G5-d#3 /mv/room's gate moved to Create Music Video", async ({ page }) => {
  // Still a guest — compose is allowed, generating is not.
  //
  // ⚠️ This test used `composeMv()` from 0748b66 (the commit that opened
  // /mv/room to guests) until 2026-08-12, and had NEVER passed: `composeMv`
  // picks a song through **Song Library**, which the same commit's designer
  // decision put behind `requireLogin`. So the sign-in modal opened at the
  // library and the "Choose Song" dialog never appeared — the test timed out on
  // a premise that contradicted the feature it was guarding.
  //
  // The real guest path to a composed MV is **Import Audio**, which is
  // deliberately ungated (a file the user already has is not account data).
  // `isComposeReady` needs a song AND a description, so both are required
  // before the CTA is even enabled.
  await page.goto("/mv/room");

  await page.locator('input[type="file"][accept="audio/*"]').setInputFiles({
    name: "guest-track.mp3",
    mimeType: "audio/mpeg",
    // Minimal MP3 frame — enough for the import handler to accept the file.
    buffer: Buffer.from("SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA", "base64"),
  });
  // Import opens the Trim sheet; the song only lands in `compose.song` once it
  // is confirmed. (The probe's `error` handler falls back to duration 0, so an
  // undecodable buffer still reaches this step — no real audio needed.)
  await trimConfirm(page).click();

  await page
    .getByPlaceholder("Describe your video to help AI create a more compelling story.")
    .fill("A neon city at night, rain on the windows.");

  const cta = page.getByRole("button", { name: "Create Music Video" });
  await expect(cta).toBeEnabled();
  await cta.click();
  await expect(page.getByRole("dialog", { name: /Sign in/i })).toBeVisible();
});

test("G5-d#3 /mv/room's Song library is gated too", async ({ page }) => {
  // The second gate on this screen: the library lists the user's OWN songs, so
  // a guest has nothing to show — opening it must ask for sign-in rather than
  // render an empty sheet.
  await page.goto("/mv/room");
  await page.getByRole("button", { name: /Song library/i }).click();
  await expect(page.getByRole("dialog", { name: /Sign in/i })).toBeVisible();
});

test("G5-d#3 /song/create is guest-reachable, unlike the routes above", async ({ page }) => {
  // No login(). Until 2026-08-12 this route had an `AuthGuard` and a guest saw
  // only the sign-in wall; it now mirrors `/mv/room`.
  await page.goto("/song/create");
  await expect(page.getByRole("dialog", { name: /Sign in/i })).not.toBeVisible();
  await expect(page.getByRole("button", { name: /Create Song/i })).toBeVisible();
});

test("G5-d#3 /song/create's gate moved to Create Song", async ({ page }) => {
  // Still a guest — compose is allowed, generating is not. The description is
  // what makes the CTA `--active`; a disabled button would pass this test for
  // the wrong reason, so assert it is enabled before clicking.
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams.");
  const cta = page.getByRole("button", { name: /Create Song/i });
  await expect(cta).toBeEnabled();
  await cta.click();
  await expect(page.getByRole("dialog", { name: /Sign in/i })).toBeVisible();
});

test("G5-d#3 a guest is never shown the credits upsell before signing in", async ({ page }) => {
  // Ordering rule inside `SongCompose.generate()`: `requireLogin` wraps the
  // GL-01 balance check, so a logged-out user cannot be asked to buy credits
  // for an account that does not exist yet. Sign-in must come first.
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams.");
  await page.getByRole("button", { name: /Create Song/i }).click();
  await expect(page.getByRole("dialog", { name: /Sign in/i })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /Buy Credits/i })).not.toBeVisible();
});

test("G5-d#3 requireLogin: dismissing the sign-in modal returns Home", async ({ page }) => {
  await page.goto("/profile");
  const dialog = page.getByRole("dialog", { name: /Sign in/i });
  await expect(dialog).toBeVisible();
  // This dialog has no sticky title bar, so there is no Close button — Modal's own
  // Escape handler is the dismissal. AuthGuard passes onCancel, which router.replace()s
  // back to the locale home.
  //
  // Settle first (added 2026-08-19, after this flaked ~1 run in 3): `toBeVisible()`
  // is true while the modal is still fading in, and Modal registers its `keydown`
  // listener in an effect — so an Escape sent in that window is delivered to
  // nothing and the test waits forever for a navigation that will never happen.
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #4 — flow-guard on a direct deep link
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#4 flow-guard: opening /mv/result with no flow state redirects to the entry", async ({
  page,
}) => {
  await login(page);
  await page.goto("/mv/result");
  // MvResult: useEffect -> if (!resultUrl) router.replace("/mv/room")
  await expect.poll(() => new URL(page.url()).pathname).toBe("/mv/room");
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #5 — the [fail] demo path
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#5 [fail] path: job fails, Back-only (no Retry), History shows Failed", async ({
  page,
}) => {
  await login(page);
  await page.goto("/mv/room");
  // Funding added 2026-08-19. `DEFAULT_CREDITS` dropped 390 → 10 on 2026-08-12
  // and this test drives a real storyboard job, so it had been stopping at the
  // IAP upsell ever since — red before the credit-pricing work, not because of it.
  await fundAccount(page);
  await composeMv(page, `${MV_DESCRIPTION} ${FAIL_TRIGGER}`);
  await startStoryboard(page);

  // Product owner, 2026-09-02: /mv/thinking's failure state offers Back only.
  // Retry re-ran the same [fail] compose and always re-failed deterministically,
  // so it was a dead-end affordance — removed rather than kept as a decoy.
  await expect(page.getByRole("link", { name: "Back" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  // It must NOT reach the storyboard editor.
  expect(page.url()).not.toContain("/mv/storyboard");

  await page.goto("/history");
  await expect(page.getByText(/Failed/i).first()).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #6 — job polling advances progress
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#6 polling: progress advances and reaches the storyboard", async ({ page }) => {
  await login(page);
  await page.goto("/mv/room");
  // Funding added 2026-08-19. `DEFAULT_CREDITS` dropped 390 → 10 on 2026-08-12
  // and this test drives a real storyboard job, so it had been stopping at the
  // IAP upsell ever since — red before the credit-pricing work, not because of it.
  await fundAccount(page);
  await composeMv(page);
  await startStoryboard(page);

  const pct = page.getByText(/^\d+%$/);
  await expect(pct.first()).toBeVisible();
  const first = Number.parseInt((await pct.first().innerText()).replace("%", ""), 10);
  expect(first).toBeGreaterThanOrEqual(0);
  expect(first).toBeLessThanOrEqual(100);

  // pollJob ticks every 120ms; progress must strictly increase, not sit at 0.
  await expect
    .poll(
      async () => {
        const el = page.getByText(/^\d+%$/).first();
        if (!(await el.count())) return 100; // already navigated away = completed
        return Number.parseInt((await el.innerText()).replace("%", ""), 10);
      },
      { message: "progress must advance past its first reading" },
    )
    .toBeGreaterThan(first);

  await page.waitForURL("**/mv/storyboard");
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #7 — Muse Pro gating
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#7 Pro gate: High resolution is locked for a free account", async ({ page }) => {
  await login(page); // logged in, NOT subscribed
  await page.goto("/mv/room");
  await page.getByRole("button", { name: "Open MV settings" }).click();

  const dialog = page.getByRole("dialog");
  const high = dialog.getByRole("button", { name: /^High/ });
  await expect(high).toBeVisible();
  // MV-04: locked options are greyed with a crown and route to IAP instead of selecting.
  await high.click();
  // Slice 3f: DP's sell dialog is titled "Upgrade Your Plan".
  await expect(
    page.getByRole("dialog", { name: /Upgrade Your Plan|Muse Pro|Subscribe/i }),
  ).toBeVisible();
  // And the setting must not have changed.
  await expect(dialog.getByRole("button", { name: /^Standard/ })).toBeVisible();
});

test("YMW260907P0011: MV settings default to the signed-in name and keep edits", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await page.getByRole("button", { name: "Open MV settings" }).click();
  await sheetSettled(page);
  const author = page.getByPlaceholder("Enter author name");
  await expect(author).toHaveValue("Scott Wu");

  await author.fill("Custom Artist");
  await page.locator(".mv-sheet__footer-btn--confirm").click();
  await page.getByRole("button", { name: "Open MV settings" }).click();
  await sheetSettled(page);
  await expect(page.getByPlaceholder("Enter author name")).toHaveValue("Custom Artist");
});

test("YMW261006P0001: Title and Author are capped at 60 UTF-16 units, with counters", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await page.getByRole("button", { name: "Open MV settings" }).click();
  await sheetSettled(page);
  const title = page.getByPlaceholder("Enter MV name");
  const author = page.getByPlaceholder("Enter author name");
  // pressSequentially, not fill(): maxLength only stops typed input, which is what a user does.
  await title.pressSequentially("x".repeat(65));
  await author.fill("");
  await author.pressSequentially("y".repeat(65));
  await expect(title).toHaveValue("x".repeat(60));
  await expect(author).toHaveValue("y".repeat(60));
  await expect(page.locator(".mv-settings__group").getByText("60/60").first()).toBeVisible();
  await expect(page.locator(".mv-settings__group").getByText("60/60").last()).toBeVisible();
});

// ── G5-d #7, PREVIEW HALF: INVERTED BY SLICE 3b (plan §5) ───────────────────
//
// This test used to assert the 30s cap EXISTED. §1.4 cancelled that gate long
// before, but the code never changed, so the test went on freezing the old
// behaviour — correctly, since until 3b nothing had decided to change it.
//
// S3 lands with the `/song/play` migration, so the assertion inverts here: free
// playback is NOT capped. The OTHER half of G5-d #7 — High quality locked behind
// a crown — is untouched and still asserted above; it lives on `/mv/room`, which
// has not been migrated yet.
//
// Asserting the absence of an upsell string alone would be a weak test: deleting
// the component that renders it would also pass. So it also proves playback
// actually goes past 30s.
test("S3 / G5-d#7 inverted: free playback is NOT capped at 30s", async ({ page }) => {
  await login(page); // logged in, NOT subscribed
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/song/play?id=sp-pop-anthem");

  await expect(page.getByText(/Free preview/)).toHaveCount(0);

  // Retargeted 2026-08-07: drop 2 deleted `.now-playing__progress` along with
  // the whole desktop column, and the desktop seek now lives on the preview bar
  // — which a row's album art opens. S3 itself has not moved; only the surface
  // that has to honour it.
  //
  // The bar is opened BEFORE the metadata poll, not after. Picking a row swaps
  // `audio.src`, which resets duration to NaN — poll first and the number you
  // waited for belongs to a track that is no longer loaded. Same family as the
  // "never measure a DP overlay mid-animation" rule: the assertion passes, and
  // it describes something that no longer exists.
  await page.locator(".top-song__album-art").first().click();
  const bar = page.locator(".song-bar__progress");
  await expect(bar).toBeVisible();

  // The real <audio> the migrated player is built around. Wait for metadata
  // before seeking — currentTime cannot be set until duration is known.
  const audio = page.locator("audio");
  await expect
    .poll(async () => audio.evaluate((el: HTMLAudioElement) => el.duration || 0), {
      message: "audio metadata must load",
    })
    .toBeGreaterThan(60);

  // …and then for the BAR to have that duration too. Added 2026-08-19: waiting
  // only on `audio.duration` was a race, and it failed in the one way that looks
  // exactly like the bug this test guards. `SeekBar` computes its seek target as
  // `pct × max`, so a click landing before `max` arrives seeks to `0 × 0.9 = 0`
  // — a currentTime of 0, indistinguishable from "the 30s cap clamped me".
  await expect
    .poll(async () => Number((await bar.getAttribute("aria-valuemax")) ?? 0), {
      message: "the seek bar itself must know the duration before it can be clicked",
    })
    .toBeGreaterThan(60);

  // Seek to ~90% by clicking the progress bar. The old player clamped this to
  // `maxPct` (30/125) and opened SubscribeModal instead.
  //
  // `.song-bar` SLIDES IN, so a `boundingBox()` read the moment it becomes
  // visible describes a bar that has already moved by the time the click lands —
  // AGENTS.md's "never measure a DP overlay while it is still animating in", one
  // component further along. Wait until two consecutive reads agree.
  const box = await settledBox(bar);
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);

  await expect
    .poll(async () => audio.evaluate((el: HTMLAudioElement) => el.currentTime), {
      message: "playback position must be allowed past the old 30s cap",
    })
    .toBeGreaterThan(30);
  await expect(page.getByRole("dialog", { name: /Muse Pro|Subscribe/i })).toHaveCount(0);
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #8 — publish is a confirm -> review flow, not an instant toggle
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#8 publish: MV publish confirms, then enters reviewing", async ({ page }) => {
  await login(page);
  await page.goto("/history");

  // Open the row menu on the first MV entry and flip Publish.
  //
  // A `switch`, not a `button`: the menu row is a label plus a `ToggleSwitch`
  // (`HistoryView.tsx:631-643`). The old `getByRole("button", …)` could never
  // match, so this test had been red independently of anything the credit work
  // touched — found while clearing the pre-existing failures on 2026-08-19.
  //
  // ── AND `.first()` WAS NOT ENOUGH (fixed 2026-09-09) ─────────────────────
  // Only an MV opens a confirm dialog: `togglePublishSong` flips a song
  // instantly and `togglePublishMv` is the one that calls `setPubConfirm`.
  // This test took the FIRST row's menu, which was an MV until `a523f05`
  // inserted the `h-neon-static` song fixture at the top of `HISTORY_SAMPLES`
  // for the lyrics-timing work — so it started flipping a song and waiting
  // 20s for a dialog that correctly never opens. Filter to the MV tab and
  // name the row, so a future fixture insertion cannot silently retarget it.
  await page.getByRole("button", { name: "Music Videos", exact: true }).click();
  const mvRow = page.locator(".history-card").filter({ hasText: "Cinematic Night" }).first();
  await expect(mvRow).toBeVisible();
  await mvRow.getByRole("button", { name: "Options" }).click();
  await page
    .getByRole("switch", { name: /^Publish$/ })
    .first()
    .click();

  // HIST-04: a confirm dialog, NOT an instant toggle (DP made this instant).
  const confirm = page.getByRole("dialog", { name: "Ready to Go Public?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirm" }).click();

  await expect(page.getByText("Submitted for review")).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// G5-d #9 — every locale prefix resolves, and English stays unprefixed
// ════════════════════════════════════════════════════════════════════════════
for (const locale of LOCALES) {
  test(`G5-d#9 i18n: ${locale} home resolves with the right <html lang>`, async ({ page }) => {
    const path = localePath(locale, "/");
    const res = await page.goto(path);
    expect(res?.status(), `${path} must not 404`).toBeLessThan(400);

    // localePath must not be bypassed: English is served unprefixed, others prefixed.
    const pathname = new URL(page.url()).pathname;
    if (locale === DEFAULT_LOCALE) expect(pathname).toBe("/");
    else expect(pathname).toBe(`/${locale}`);

    await expect(page.locator("html")).toHaveAttribute("lang", HTML_LANG[locale]);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// G5-d #10 — enhancePrompt goes through the api layer, not a local string
// ════════════════════════════════════════════════════════════════════════════
test("G5-d#10 enhancePrompt round-trips through api, not a local fake", async ({ page }) => {
  await login(page);
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  const box = page.getByPlaceholder(/A bittersweet love song/);
  const original = "summer road trip";
  await box.fill(original);

  // Slice 3j: the DP-skinned EnhanceButton labels itself "Enhance" (DP's own
  // copy) instead of WA's "Enhance with AI". The behaviour under it is unchanged.
  const enhance = page.getByRole("button", { name: "Enhance", exact: true }).first();
  await expect(enhance).toBeVisible();
  await enhance.click();

  // MockMuseApi.enhancePrompt awaits ~900ms, so the button must enter a busy state —
  // a local synchronous string edit could not produce this.
  await expect(enhance).toBeDisabled();

  await expect
    .poll(async () => box.inputValue(), {
      message: "the field must be replaced by the api's rewrite",
      timeout: 15000,
    })
    .not.toBe(original);

  // A local fake would wrap/extend the input; the api returns an independent sample.
  expect(await box.inputValue()).not.toContain(original);
});

// ════════════════════════════════════════════════════════════════════════════
// S2 — an MV needs at least 30s of audio (MV-01)
//
// WHY THIS TEST EXISTS, AND WHY NOW
//   redesign-migration-plan.md §1.4: S2 is decided — WA's 30s floor wins, DP's
//   8%-of-track TRIM_MIN_GAP is dropped. The handoff flags S2 as one of only two
//   product rules with NO test behind it, living inside a component DP replaces
//   wholesale (TrimAudioSheet). That combination is exactly how a rule disappears
//   during a port: nothing fails, the screen looks right, and the constraint is
//   simply gone. Written BEFORE TrimAudioModal is touched, so the port has to
//   keep it rather than rediscover it.
// ════════════════════════════════════════════════════════════════════════════
test("S2 trim floor: a selection under 30s is rejected with a reason", async ({ page }) => {
  await login(page);
  await page.goto("/mv/room");

  await page.getByRole("button", { name: "Song Library" }).click();
  const chooseSong = page.getByRole("dialog", { name: "Choose Song" });
  const songRow = chooseSong.locator(".mv-song-picker__row").first();
  await songRow.hover();
  await songRow.getByRole("button", { name: "Use", exact: true }).click();

  const confirm = trimConfirm(page);
  // Wait out the sheet's ENTRY transition before measuring anything geometric.
  // `.mv-sheet` scales 0.96 -> 1 over 300ms, so a `boundingBox()` taken while it
  // is still growing describes a card that no longer exists by `mouse.down()` —
  // the handle has moved out from under the cursor and the drag lands short.
  // Measured 2026-08-06: roughly one run in three failed exactly that way, and
  // the failure is indistinguishable from the floor not being enforced.
  await sheetSettled(page);
  // The default handles (15%–70% of a 114s track ≈ 63s) clear the floor, so the
  // dialog opens usable — otherwise this test would pass for the wrong reason.
  await expect(confirm).toBeEnabled();

  const startHandle = page.getByRole("slider", { name: "Trim start" });
  const endHandle = page.getByRole("slider", { name: "Trim end" });
  const startBox = await startHandle.boundingBox();
  const endBox = await endHandle.boundingBox();
  expect(startBox && endBox, "both trim handles must be rendered").toBeTruthy();

  // Each handle is `left: pct%` with `margin-left: -6px` and width 12px (DP's
  // `.mv-trim-sheet__handle`; WA's pre-3g-2 version spelled the same geometry as
  // `left: calc(pct% - 6px)`), so its CENTRE sits exactly on its percentage. Two
  // known centres (15% and 70%) give the track geometry without having to locate
  // the track element itself.
  const startCentre = startBox!.x + startBox!.width / 2;
  const endCentre = endBox!.x + endBox!.width / 2;
  const trackWidth = (endCentre - startCentre) / 0.55;
  const trackLeft = startCentre - 0.15 * trackWidth;
  const y = endBox!.y + endBox!.height / 2;

  // Drag the end handle to 25%: a 10% span of a 114s track ≈ 11s, well under the
  // floor and clear of onMove's `startPct + 5` clamp.
  await page.mouse.move(endCentre, y);
  await page.mouse.down();
  await page.mouse.move(trackLeft + 0.25 * trackWidth, y, { steps: 12 });
  await page.mouse.up();

  // Both halves of the rule: the user is told why, and the action is blocked.
  await expect(page.getByText(/minimum 30s/)).toBeVisible();
  await expect(confirm).toBeDisabled();
});

// ════════════════════════════════════════════════════════════════════════════
// R12 / S13 — the shell's phone cutover and mobile IA
//
// WHY THIS IS A BEHAVIOUR TEST, NOT A VISUAL ONE
//   Plan R12 insists the 640 -> 767 move is a behaviour change, not styling: it
//   decides WHICH navigation renders between 640 and 767, and the mobile item set
//   went 5 -> 3 with Profile leaving the bar entirely (CH5). A screenshot would
//   record that something looks different; these assert which nav a user actually
//   gets, and that the account is still reachable after Profile left the tab bar.
// ════════════════════════════════════════════════════════════════════════════
const CUTOVER = 768; // DP switches at max-width:767px, so 768 is the first desktop px

test("R12 shell: desktop width shows the sidebar and no mobile chrome", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/history");
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".mobile-tabbar")).toBeHidden();
  await expect(page.locator(".mobile-header")).toBeHidden();
});

test("R12 shell: just below the cutover swaps sidebar for the mobile bars", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: CUTOVER - 1, height: 900 });
  await page.goto("/history");
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".mobile-tabbar")).toBeVisible();
  // Retargeted 2026-09-09. This asserted `.mobile-header` visible, which
  // /history stopped mounting on 2026-08-23 (product owner, "same div on both
  // desktop and mobile"): `isHome` alone now decides `MobileHeader`, while
  // `MOBILE_TAB_ROUTES` still decides `MobileTabBar` — see the two comment
  // blocks above `MOBILE_TAB_ROUTES` in AppShell.tsx. `RoomNavbar` absorbed the
  // header's job into `.room-navbar__top` via `mobileHeaderActions`, so THAT is
  // the element carrying it now. Measured at 375: `.mobile-header` absent,
  // `.room-navbar__top` 360x56, `.room-navbar__mobile-actions` 64x30.
  await expect(page.locator(".mobile-header")).toHaveCount(0);
  await expect(page.locator(".room-navbar__top")).toBeVisible();
  await expect(page.locator(".room-navbar__mobile-actions")).toBeVisible();
});

test("R12 shell: 700px is mobile now — this is the 640->767 change itself", async ({ page }) => {
  // Under the old 640px cutover this width rendered the DESKTOP rail. The whole
  // point of R12 is that it no longer does; if someone reverts the breakpoint,
  // this is the test that goes red.
  await login(page);
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto("/history");
  await expect(page.locator(".mobile-tabbar")).toBeVisible();
  await expect(page.locator(".sidebar")).toBeHidden();
});

test("S13 mobile IA: the bar is Explore / Create / Library — Profile is not on it", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/history");
  const bar = page.locator(".mobile-tabbar");
  await expect(bar.getByText("Explore")).toBeVisible();
  // History was renamed My Creations (home redesign PRD NAV-10), and on phones
  // the tab is "Library": My Creations | Liked switch at the top (2026-12-29).
  await expect(bar.getByText("Library")).toBeVisible();
  const lib = page.getByRole("navigation", { name: "Library" });
  await expect(lib.getByRole("link", { name: "My Creations" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await lib.getByRole("link", { name: "Liked" }).click();
  await page.waitForURL("**/liked");
  await expect(bar.getByText("Library")).toBeVisible();
  await page.goto("/history");
  await expect(bar.getByRole("button", { name: "Create" })).toBeVisible();
  // Profile left the bottom bar (5 -> 3). Losing it here without a replacement
  // would strand the account on phones, so assert both halves of that change.
  await expect(bar.getByText("Profile")).toHaveCount(0);
  // feature/video-agent-home: AI Shorts is NOT a tab — it lives in the create
  // sheet with the other two creators (product owner, 2026-10-30).
  await expect(bar.getByText("AI Shorts")).toHaveCount(0);
  // The account link is still here and still a plain link to /profile — but it
  // moved out of `.mobile-header`, which /history stopped mounting on
  // 2026-08-23 (see R12's note above and AppShell.tsx). It now sits in
  // `RoomNavbar`'s `mobileHeaderActions`, which keeps the `mobile-header__*`
  // class names. Scoped to that container so this still proves the replacement
  // exists rather than matching any /profile link anywhere on the page — which
  // is the half of S13 that matters: losing it would strand the account.
  await expect(
    page.locator(".room-navbar__mobile-actions").getByRole("link", { name: "Account" }),
  ).toBeVisible();
});

test("S13 mobile IA: the + tab opens the create sheet with all three creators", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/history");
  await page.locator(".mobile-tabbar").getByRole("button", { name: "Create" }).click();
  const sheet = page.getByRole("dialog", { name: /What would you like to create/i });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("AI Music Video")).toBeVisible();
  await expect(sheet.getByText("AI Song")).toBeVisible();
  // feature/video-agent-home (2026-10-30): the third creator, marked NEW.
  const shorts = sheet.getByRole("link", { name: /AI Shorts/ });
  await expect(shorts).toHaveAttribute("href", "/shorts");
  await expect(shorts.getByText("NEW")).toBeVisible();
  // Second, after AI Music Video, as in the Sidebar (product owner, 2026-11-02).
  await expect(sheet.locator(".mobile-tabbar-sheet__option-title")).toHaveText([
    "AI Music Video",
    "AI ShortsNEW",
    "AI Song",
  ]);
  await shorts.click();
  await expect(page).toHaveURL(/\/shorts$/);
});

test("R9 shell: every sidebar link carries the locale prefix", async ({ page }) => {
  // The failure this guards is invisible in English: DP links with a bare
  // <a href="/home">, the NEXT_LOCALE cookie redirects to the right page anyway,
  // and only the other 10 locales are broken. Assert the prefix is really in the DOM.
  await login(page);
  await page.goto("/jpn/history");
  const hrefs = await page
    .locator(".sidebar__nav-item")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) expect(href).toMatch(/^\/jpn(\/|$)/);
});

// ════════════════════════════════════════════════════════════════════════════
// Q6 / R-2 — /explore/mvs, the first Phase 3 screen (plan §4)
//
// Two things this slice introduces that a screenshot cannot see:
//
//   Q6  Back is `router.back()` with a fallback to the section entry, NOT DP's
//       `?from=` query. The two only differ when there IS no history — a shared
//       or deep-linked URL — which is exactly the case a reviewer clicking
//       around the app never reaches.
//
//   R-2 The justified grid reads `matchMedia` to choose its layout. DP does that
//       in a `useState` initializer, which slice 2a measured as a hydration
//       failure. That failure is a CONSOLE error and a silently patched DOM, not
//       a visual diff, so it needs asserting directly.
// ════════════════════════════════════════════════════════════════════════════

test("Q6 back: with no history, Back falls back to the section entry", async ({ page }) => {
  // A cold load — the deep-link / shared-URL case, and the whole reason Q6
  // rejected DP's `?from=` scheme. This is the test that caught the first
  // implementation: `window.history.length` counts the entry the app replaced,
  // so `router.back()` fired and landed on about:blank — outside the app.
  await page.goto("/explore/mvs");
  await page.locator(".detail-navbar__back").click();
  await expect(page).toHaveURL(/\/(enu)?\/?$/);
  await expect(page.locator(".sidebar")).toBeVisible(); // still inside the app
});

test("Q6 back: after navigating in-app, Back really goes back", async ({ page }) => {
  // A REAL client-side navigation (Home's "See all"), not a second page.goto —
  // a full load is not in-app history and must not count as one.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page
    .getByRole("link", { name: /See all/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/explore\/mvs$/);
  await page.locator(".detail-navbar__back").click();
  await expect(page).toHaveURL(/\/(enu)?\/?$/);

  // Both paths end on "/" here, so the URL alone cannot tell them apart — the
  // forward entry can. A real back() leaves /explore/mvs ahead of us; the
  // fallback would have PUSHED "/" onto the end of the stack, with nothing
  // forward to return to.
  await page.goForward();
  await expect(page).toHaveURL(/\/explore\/mvs$/);
});

test("Q6 back: the back control is a real link, not a bare clickable", async ({ page }) => {
  // The href is what makes middle-click and "copy link address" work and what
  // lets axe see a destination — the click handler overrides it for plain clicks.
  await page.goto("/explore/mvs");
  await expect(page.locator(".detail-navbar__back")).toHaveAttribute("href", "/");
});

for (const width of [1440, 1000, 700]) {
  test(`R-2 hydration: /explore/mvs is clean at ${width}px`, async ({ page }) => {
    // 1000px is the width that made the Sidebar's version of this pattern throw:
    // wide enough that the media query disagrees with the server's assumption.
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(String(e)));

    await page.setViewportSize({ width, height: 900 });
    await page.goto("/explore/mvs");
    // Which grid it is depends on the width, and that is the point of running
    // this at three of them: drop 2 added a third layout below 768px, so 700
    // now renders `.mv-detail__mobile-grid` where it used to render
    // `.mv-detail__grid`. Asserting "a grid, painted" keeps this a hydration
    // test rather than quietly becoming a layout test.
    const grid = width < 768 ? ".mv-detail__mobile-grid" : ".mv-detail__grid";
    await expect(page.locator(grid).first()).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test("S15 gallery: the desktop grid justifies rows to the container width", async ({ page }) => {
  // The redesign's actual point. Below 1024 the layout falls back to a plain
  // wrapping grid, so assert the justified rows exist only above it.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/mvs");
  await expect(page.locator(".mv-detail__grid-row").first()).toBeVisible();
  await expect(page.locator(".mv-detail__grid--wrap")).toHaveCount(0);

  await page.setViewportSize({ width: 900, height: 900 });
  await expect(page.locator(".mv-detail__grid--wrap").first()).toBeVisible();
  await expect(page.locator(".mv-detail__grid-row")).toHaveCount(0);
});

test("R9 /explore/mvs: card and creator links carry the locale prefix", async ({ page }) => {
  // Same invisible-in-English failure as the sidebar test above, one screen down.
  await page.goto("/jpn/explore/mvs");
  const hrefs = await page
    .locator(".mv-detail__grid-item")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) expect(href).toMatch(/^\/jpn\/watch\?id=/);
  await expect(page.locator(".detail-navbar__back")).toHaveAttribute("href", "/jpn");
});

test("/explore/mvs: clicking a card NAVIGATES to /watch, it does not open a dialog", async ({
  page,
}) => {
  // Slice 3a kept WA's in-place `CommunityMvDialog` and this test asserted it,
  // with a note that a later slice moving to real navigation would be "a
  // deliberate decision — this test is where it should show up". It showed up on
  // 2026-08-06: DP's grid links at `/mv-detail?id=`, which is this app's
  // `/watch`, and the product owner reported the dialog as a DP mismatch.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/mvs");
  await page.locator(".mv-detail__grid-item").first().click();
  await page.waitForURL(/\/watch\?id=/);
  await expect(page.locator(".mv-player__stage")).toBeVisible();
  // And nothing modal is left behind on the way.
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("landing page: clicking a Trending MV lands on the same /watch screen", async ({ page }) => {
  // Item 7 of the same report. This route already navigated; the test exists so
  // that stays true — it and /explore/mvs must not drift into two behaviours.
  //
  // ── RE-POINTED WITH THE LANDING-PAGE MIGRATION (2026-08-07) ───────────────
  //
  // It used to drive `.marquee-animate button`, WA's own 45s infinite Trending
  // marquee — a rail DP does not have, deleted here on the product owner's
  // decision to follow DP. The RULE it guards outlived the rail, so the test was
  // re-pointed at `.new-mvs__item` (the "Trending Music Videos" row, which is
  // the surviving DP rail that reaches `/watch`) rather than deleted. The
  // `addStyleTag` that used to freeze the marquee animation went with the rail;
  // this row is a plain scroll container with nothing animating.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator(".new-mvs__item").first().click();
  await page.waitForURL(/\/watch\?id=/);
  await expect(page.locator(".mv-player__stage")).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// A4 — the navbar tabs row survives the mobile cutover
//
// This is the test that would have caught slice 2b. DP's AppLayout hides every
// navbar below 767px because MobileHeader/MobileTabBar replace them — correct
// for chrome, wrong for the tabs row, which is page content. Moving History's
// filters into `tabsSlot` therefore deleted them on phones: still in the DOM,
// display:none, no way to filter at all. Nothing failed; the 2b baselines were
// re-recorded at all six widths and accepted the loss.
//
// A visual test cannot catch this class of bug — it records whatever it sees.
// Asserting the control is USABLE is what makes it a regression test.
// ════════════════════════════════════════════════════════════════════════════

for (const width of [320, 375, 767, 768, 1440]) {
  test(`A4 /history: the filter tabs are usable at ${width}px`, async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/history");

    const tabs = page.locator(".tabs");
    await expect(tabs).toBeVisible();
    // Liked left My Creations for its own page, /liked (product owner,
    // 2026-12-29): My Creations holds only the user's own work.
    await expect(tabs.getByRole("button", { name: "Liked" })).toHaveCount(0);

    // Usable, not merely painted.
    await tabs.getByRole("button", { name: "Songs" }).click();
    await expect(tabs.getByRole("button", { name: "Songs" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
}

test("A4: the override restores the tabs row, and the navbar now carries the header too", async ({
  page,
}) => {
  // ── THIS TEST'S PREMISE WAS INVERTED BY A PRODUCT DECISION (2026-09-09) ────
  // It used to read: "the title/credits/Upgrade row must STAY hidden on phones
  // — MobileHeader carries those, and showing both would double them up."
  // That double-header was real, and on 2026-08-23 the product owner resolved
  // it the OTHER way round ("same div on both desktop and mobile"): /history
  // stopped mounting `MobileHeader` at all, and `.room-navbar__top` took over
  // its job through `mobileHeaderActions`. So the row that had to be hidden is
  // now the row that has to be THERE, and the element that had to be there is
  // gone. Measured at 375: tabs 360x42, `__top` 360x56, no `.mobile-header`.
  //
  // A4's own half is unchanged and still first: the override must restore the
  // TABS row, which DP's mobile rule deleted (slice 2b lost History's filter
  // tabs on phones and six re-recorded baselines absorbed it silently).
  await login(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/history");
  await expect(page.locator(".room-navbar__tabs")).toBeVisible();
  await expect(page.locator(".room-navbar__top")).toBeVisible();
  // Still exactly ONE header on a phone — the thing the old assertion was
  // protecting. It is just a different element now.
  await expect(page.locator(".mobile-header")).toHaveCount(0);
  await expect(page.locator(".room-navbar__mobile-actions")).toBeVisible();
});

test("A4: a navbar with no tabs stays hidden on mobile, exactly as DP intends", async ({
  page,
}) => {
  // /explore/mvs passes no tabsSlot, so its DetailNavbar is pure chrome and the
  // `:has()` scoping must leave DP's rule alone. That half is unchanged and is
  // what this test is for.
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/explore/mvs");
  await expect(page.locator(".detail-navbar")).toBeHidden();
  // Retargeted 2026-09-09: the second assertion said `.mobile-tabbar` is
  // visible here. The 2026-08-22 "layer 1" decision (product owner) replaced
  // the per-page `:has()` overrides with a general rule — the tab bar and the
  // generic header show ONLY on the routes `MobileTabBar` links to, and
  // `MOBILE_TAB_ROUTES` is Home + /history. Every other route hides both and
  // shows its own back+title bar instead, which for this screen is
  // `.mv-detail__mobile-header` (measured 360x50 at 375). So the tab bar being
  // ABSENT is now the rule, and the screen is still leavable — the A5 concern
  // the old comment flagged as unanswered has since been answered upstream.
  await expect(page.locator(".mobile-tabbar")).toHaveCount(0);
  await expect(page.locator(".mv-detail__mobile-header")).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3b — /explore/songs + /song/play, one migrated screen behind two URLs
//
// This slice changes BEHAVIOUR, not just markup, and A4 is the reason every one
// of those changes gets a test here instead of a screenshot: re-recording a
// visual baseline accepts whatever it sees, so slice 2b's baselines absorbed the
// total loss of History's mobile filter tabs without a single test going red.
//
// The changes, each asserted below:
//   · desktop: clicking a song swaps the right column and does NOT navigate
//   · mobile:  clicking a song opens the full-screen player, and Back returns
//   · cold `?id=` deep link: Back lands on /explore/songs, not outside the app
//   · `?tab=` selects that tab
//   · EXP-09 survives the merge: a `cps-*` id lists the creator's playlist
//   · EXP-06 survives: an unresolvable id is still a not-found state
//   · the Create gate (GL-02/EXP-02) survives
//   · no hydration failure from the phone-cutover media query (R-2)
//
// S3 (playback uncapped) is asserted with the G5-d #7 inversion further up.
// ════════════════════════════════════════════════════════════════════════════

// ── DROP 2 REVERSED 3b's DESKTOP DECISION, AND THESE TWO REPLACE ITS GUARD ──
//
// The test that was here asserted "clicking a song swaps the right column
// without navigating". It was correct for exactly one day. DP drop `2670ed2`
// deleted the desktop Now Playing column outright — 54 `.now-playing__*` rules
// down to 2 — so the column that assertion described no longer has a stylesheet
// behind it, and the product owner chose to adopt DP (2026-08-07).
//
// It is the error log's rule arriving on schedule: **a test can hold a decision
// in place after the decision is wrong.** The assertion moved with `AC-EXP-03`
// rather than being argued with.
//
// Two tests, not one, because drop 2 SPLIT the row's affordances — and
// conflating them is precisely the mistake that produced a confident, wrong
// reading of this drop earlier in the week.

test("drop 2 desktop: clicking a song navigates to its result screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs");

  const title = await page.locator(".top-song__title").nth(1).innerText();
  await page.locator(".top-song__title").nth(1).click();

  await expect(page).toHaveURL(/\/song\/result\?id=.*from=song-detail/);
  // Seeded, not bounced: SongResultView replaces to /song/create when SongFlow
  // is empty, which is what made this look like a bigger change than it is.
  await expect(page.locator(".song-result__title")).toHaveText(title);
});

test("drop 2 desktop: the album art previews in place without navigating", async ({ page }) => {
  // The other half. If this ever navigates, the bar has no reason to exist.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs");

  // ── PRESENCE IS NOT THE QUESTION ANY MORE (retargeted 2026-09-09) ─────────
  // This used `toHaveCount(0)` for "no bar". Product owner, 2026-08-14: the bar
  // is ALWAYS MOUNTED whenever there is an `activeSong` — `open` carries what
  // the old conditional did — so its own slide transition has something to
  // animate to and from in both directions (see SongDetailView.tsx's comment at
  // the mount site). Measured here at 1440: the count is 1 in all three states,
  // and "closed" means parked at `top: 900` on a 900px viewport, i.e. exactly
  // one viewport-height off the bottom.
  //
  // The old first assertion passed only by RACING HYDRATION — `toHaveCount(0)`
  // resolves the instant it is true, and straight after `goto` the bar has not
  // mounted yet. So it went green for a reason unrelated to what it claimed,
  // while the identical assertion after Close failed. Measure position, which
  // is what "previews in place" actually means, and which the 2026-09-01
  // deep-link test below already does for the same element and the same reason.
  const bar = page.locator(".song-bar");
  const parked = async (label: string) => {
    const box = await settledBox(bar);
    expect(box.y, `the bar should be parked off the bottom (${label})`).toBeGreaterThanOrEqual(
      page.viewportSize()!.height - 1,
    );
  };

  await parked("cold");
  await page.locator(".top-song__album-art").nth(1).click();

  await expect(bar).toHaveClass(/song-bar--visible/);
  const raised = await settledBox(bar);
  expect(raised.y, "the bar should be raised into view").toBeLessThan(
    page.viewportSize()!.height - 1,
  );
  await expect(page).toHaveURL(/\/explore\/songs$/);

  // Closing it puts the page back, so the bar cannot strand the list.
  await page.getByRole("button", { name: "Close player" }).click();
  await expect(bar).not.toHaveClass(/song-bar--visible/);
  await parked("after Close player");
});

test("drop 2: a community song id deep-links into /song/result with no flow state", async ({
  page,
}) => {
  // The claim that adopting DP's routing required "turning /song/result into a
  // shared player" rested on this: SongResultView.tsx replaces to /song/create
  // whenever SongFlow is empty, so a community id bounced straight back out.
  // A cold goto has no seeding click in front of it — this is the real test.
  await page.goto("/song/result?id=sp-pop-anthem&from=song-detail");

  await expect(page).toHaveURL(/\/song\/result/);
  await expect(page.locator(".song-result__title")).toHaveText("Pop Anthem");
});

test("drop 2: a community song offers no Recreate and no Publish", async ({ page }) => {
  // Product owner, 2026-08-07. DP varies nothing but the rail here, and porting
  // it verbatim would charge COST_SONG_RECREATE to re-roll a stranger's track
  // into the signed-in user's own History.
  await login(page);
  await page.goto("/song/result?id=sp-pop-anthem&from=song-detail");
  await expect(page.locator(".song-result__title")).toBeVisible();

  await expect(page.getByRole("button", { name: /Recreate/ })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Publish to community" })).toHaveCount(0);
  // The rail swaps rather than disappearing, and what STAYS matters as much as
  // what goes: a community song is exactly what "Use in Music Video" is for.
  await expect(page.locator(".song-result__creations-title")).toHaveText("Newly Released Songs");
  await expect(page.getByRole("button", { name: /Use in Music Video/ })).toBeVisible();
});

test("drop 2: a CREATED song keeps Recreate and Publish", async ({ page }) => {
  // The other direction of the same guard — without this, deleting the controls
  // outright would pass the test above.
  await login(page);
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");
  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 20_000 });

  await expect(page.getByRole("button", { name: /Recreate/ })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Publish to community" })).toBeVisible();
  await expect(page.locator(".song-result__creations-title")).toHaveText("My Creations");
});

test("3b mobile: tapping a song opens the full-screen player, Back returns to the list", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/explore/songs");

  const player = page.locator(".song-detail-mobile-player");
  await expect(player).toBeHidden();

  await page.locator(".top-song__title").first().click();

  // A real route change (router.push), not DP's history.pushState.
  await expect(page).toHaveURL(/\/song\/play\?id=/);
  await expect(player).toBeVisible();

  // A5 does NOT block this screen precisely because this control exists.
  await player.locator(".song-detail-mobile-player__back").click();
  await expect(page).toHaveURL(/\/explore\/songs$/);
  await expect(player).toBeHidden();
});

test("3b mobile: a cold ?id= deep link's Back falls back into the app, not out of it", async ({
  page,
}) => {
  // Q6's fallback, on the screen where getting it wrong is most visible: a
  // shared link opened in a fresh tab has no in-app history, and `history.length`
  // would wrongly claim it does (see src/lib/navHistory.ts).
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/song/play?id=sp-chill-rnb");

  // DP's own rule: an explicit ?id= opens straight into the full-screen player.
  const player = page.locator(".song-detail-mobile-player");
  await expect(player).toBeVisible();

  await player.locator(".song-detail-mobile-player__back").click();
  await expect(page).toHaveURL(/\/explore\/songs$/);
  await expect(page.locator(".top-song").first()).toBeVisible(); // still inside the app
});

test("3b: ?tab= selects that tab, and Trending is not offered", async ({ page }) => {
  // Retargeted 2026-09-09. This asked for `?tab=New Releases`, which stopped
  // existing on 2026-09-01: the tab bar is now "All" + the nine creation
  // `GENRES` ("tag please match creation" — see the TABS comment in
  // SongDetailView.tsx and `specs/areas/04` EXP-P3-S1). The test was pinning
  // the pre-reversal tab set, so it named a button that is no longer rendered.
  // Both halves of the original intent survive unchanged: `?tab=` must select
  // that tab, and Trending must not be offered.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs?tab=Pop");

  // `exact` throughout: role-name matching is substring by default and every
  // row also renders "Pop Anthem" plus its Play/Like/Share controls, so a
  // loose "Pop" resolves to several elements and fails on strict mode.
  await expect(page.getByRole("button", { name: "Pop", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // DP ships four tabs and admits three are fake. Trending has no real data
  // behind it, so it was deliberately not built (DESIGNER-TODO A7).
  await expect(page.getByRole("button", { name: "Trending", exact: true })).toHaveCount(0);
});

test("3b: switching a browse filter does not change what is playing", async ({ page }) => {
  // Found by G7's independent review and then measured: the Now Playing default was
  // derived live from `displayedSongs[0]`, and WA's three tabs are three different
  // catalogs (DP's four are reorderings of one), so All -> New Releases moved Now
  // Playing from "Pop Anthem" to "Down the Memory Lane" and the load effect
  // restarted the audio. A filter must not touch playback.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs");

  // Retargeted 2026-08-07 onto the preview bar: drop 2 deleted the desktop Now
  // Playing column this used to read. The BUG it guards is unchanged — a live
  // `displayedSongs[0]` default moves when the tab moves — and the bar is now
  // the thing that says what is playing, so it has to be started first.
  await page.locator(".top-song__album-art").first().click();
  const nowPlaying = page.locator(".song-bar__title");
  await expect(nowPlaying).toBeVisible();
  const before = await nowPlaying.innerText();

  // No song clicked — only the filter changes. Retargeted 2026-09-09 from
  // "New Releases"/"Top Picks" onto two of the nine genre tabs that replaced
  // them on 2026-09-01; the bug guarded is identical, and a genre tab is a
  // STRONGER case for it than the old ones were — "Jazz" holds 2 of the
  // catalog's songs and need not contain what is currently playing at all.
  await page.getByRole("button", { name: "Pop", exact: true }).click();
  await expect(page.locator(".tabs__tab--active")).toHaveText("Pop");
  await expect(nowPlaying).toHaveText(before);

  await page.getByRole("button", { name: "Jazz", exact: true }).click();
  await expect(nowPlaying).toHaveText(before);
});

test("3b: a tab switch changes the list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs");
  const rows = page.locator(".top-song");
  const all = await rows.count();
  expect(all).toBeGreaterThan(2); // "All" is the whole catalog, so this is a real baseline

  // Retargeted 2026-09-09: "Top Picks" was replaced by the nine genre tabs on
  // 2026-09-01. "All" is now `ALL_COMMUNITY_SONGS` and a genre tab filters it
  // by `song.genre` (`songsForTab` in SongDetailView.tsx), so Jazz — the
  // smallest bucket at 2 songs — must be strictly fewer rows than All. Asserting
  // "fewer" rather than "different" is tighter than the original and still
  // fixture-order independent.
  await page.getByRole("button", { name: "Jazz", exact: true }).click();
  await expect(page.locator(".tabs__tab--active")).toHaveText("Jazz");
  expect(await rows.count()).toBeLessThan(all);
});

test("3b / EXP-09: a creator song id lists the creator's playlist", async ({ page }) => {
  // The merge could easily have dropped this: `cps-*` ids arrive from /creator
  // and belong to none of the three community tabs. Product owner decided
  // 2026-08-05 that the LIST follows the playlist, so the two agree.
  await page.setViewportSize({ width: 1440, height: 900 });
  const id = "cps-midnight-drive";
  await page.goto(`/song/play?id=${id}`);

  // The LIST is the assertion, not a player panel — that was always what EXP-09
  // is about, and it is the half drop 2 left untouched. The requested song has
  // to BE in it; asserting which row comes first only pins the fixture order.
  //
  // Retargeted 2026-09-09 off `getByRole("button", { name: <title> })`. That
  // stopped resolving on 2026-08-11, when the designer asked for a row-wide
  // click and `TopSongListItem`'s title became an unconditional `<p>` with the
  // click handler on the row (`.top-song--clickable`) — the same change that
  // stranded the landing-page New Songs test. A row's only `<button>`s are now
  // Play/Like/Share/Create, so a title never matches the button role. Reading
  // the title element directly is also closer to what EXP-09 means by "lists".
  const rowTitles = page.locator(".top-song__title");
  await expect(rowTitles.filter({ hasText: /^Midnight Drive$/ })).toHaveCount(1);
  // And it is the creator's playlist, not the community catalog behind it —
  // `cps-*` ids belong to none of the three tabs, which is the whole point.
  await expect(rowTitles.filter({ hasText: /^Golden Hour$/ })).toHaveCount(1);
  await expect(rowTitles.filter({ hasText: /^Pop Anthem$/ })).toHaveCount(0);
  // No tab drives this list, so none may claim to be selected.
  await expect(page.locator(".tabs__tab--active")).toHaveCount(0);

  // Clicking a tab switches back to the community catalog. Retargeted
  // 2026-09-09: "Top Picks" was replaced by the nine genre tabs on 2026-09-01.
  await page.getByRole("button", { name: "Pop", exact: true }).click();
  await expect(page.locator(".tabs__tab--active")).toHaveCount(1);
});

test("3b / EXP-06: an unresolvable id is still a not-found state", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/song/play?id=does-not-exist");
  await expect(page.getByRole("button", { name: "Explore Songs" })).toBeVisible();
  // The not-found state REPLACES the screen — no list behind it either.
  await expect(page.locator(".top-song")).toHaveCount(0);
});

test("3b / GL-02: Create still requires sign-in", async ({ page }) => {
  // NOT logged in. The gate is at the action, not the route.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/explore/songs");

  // The row's own Create, now that the panel-level CTA is gone. Same gate, same
  // GL-02 rule — this screen still must not reach /song/create logged out.
  await page.getByRole("button", { name: "Create" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/explore\/songs$/); // did not reach /song/create
});

test("3b / R9: the migrated links carry the locale prefix", async ({ page }) => {
  // Invisible in English, broken in the other 10 locales — the failure mode R-9
  // exists for. DP navigates by assigning to the document location.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jpn/explore/songs");

  // `evaluateAll` does NOT auto-wait — it resolves against whatever is in the DOM
  // at that instant, and returns [] rather than retrying. The `.top-song` rows are
  // server-rendered but the creator link inside them only exists after hydration
  // (measured: `.top-song` = 16 immediately, `.top-song__user-row` = 0 until ~100ms),
  // so this raced hydration and failed ~2 runs in 3. Anchor on the first link first;
  // `toBeAttached` is the assertion that retries.
  await expect(page.locator(".top-song__user-row").first()).toBeAttached();

  const hrefs = await page
    .locator(".top-song__user-row")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) expect(href).toBe("/jpn/creator");
});

for (const width of [1440, 1000, 700]) {
  test(`3b / R-2 hydration: the song screen is clean at ${width}px`, async ({ page }) => {
    // The screen reads the phone cutover through `useMediaQuery`, and it portals
    // the mobile player to <body>. DP's shapes of both are a hydration failure
    // and a BUILD failure respectively; neither shows up as a visual diff, and
    // one of them is a console error, so assert the console directly.
    const problems: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(m.text());
    });
    page.on("pageerror", (e) => problems.push(String(e)));

    await page.setViewportSize({ width, height: 900 });
    await page.goto("/song/play?id=sp-electronic");
    await expect(page.locator(".song-detail").first()).toBeVisible();
    expect(problems).toEqual([]);
  });
}

test("drop 2 / A4: the song screen trades its phone tabs for a phone back control", async ({
  page,
}) => {
  // ── THIS TEST ASSERTED THE OPPOSITE UNTIL 2026-08-07, AND THAT IS THE POINT ─
  //
  // It used to require the tab pills to be usable at 375px, which the A4
  // override kept alive by hiding `.detail-navbar__top`. Drop 2 (`2670ed2`)
  // answers A5 by putting the new mobile BACK control inside `__top` — the very
  // row the override hid — while separately hiding `.detail-navbar__tabs` on
  // phones on purpose. Both halves cancelled: `/explore/songs` measured 375x50
  // with neither tabs nor a way back, and six gates stayed green through it.
  //
  // Product owner decided 2026-08-06 to FOLLOW DP. The cost is real and is
  // recorded rather than hidden: WA's three tabs are three different catalogs,
  // so a phone user now reaches the "All" catalog only. Asserting the loss
  // deliberately is what stops it being re-"fixed" by the next session.
  // ── AND IT WAS REVERSED AGAIN ON 2026-08-19 (updated 2026-09-09) ──────────
  // The paragraph above is history now. `designer-overrides.css` records the
  // next turn: "the Top Picks rail and the heading+tabs block are no longer
  // mobile-hidden … the product owner has since asked for the SAME structure
  // (rail, heading, tabs, sticky behavior) at every width". The tabs also moved
  // out of `DetailNavbar`'s `tabsSlot` into the page body on 2026-08-18, so
  // `tabsSlot`'s "not designed for mobile yet" rule no longer reaches them.
  // So the documented cost — "a phone user reaches the All catalog only" — is
  // PAID BACK, and asserting `.tabs` hidden was pinning the middle state of a
  // three-step decision.
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/explore/songs");

  // Tabs are present on a phone, and in the page body rather than the navbar.
  await expect(page.locator(".song-detail-page__list-heading .tabs")).toBeVisible();
  // The navbar's own tabs slot stays empty/hidden — that half never changed.
  await expect(page.locator(".detail-navbar__tabs")).toHaveCount(0);

  // There IS a phone back here now, and the tab bar is gone — both because of
  // the 2026-08-22 "layer 1" decision (updated 2026-09-09). `MobileTabBar` was
  // cut to the routes it links to (`MOBILE_TAB_ROUTES` = Home + /history), and
  // every other route was given its own back+title bar instead; this screen
  // reuses `/explore/mvs`'s `.mv-detail__mobile-header` (measured 352x50 at
  // 375). The old assertion said the way out was the tab bar, which is exactly
  // what stopped being true — so assert the control that replaced it, or this
  // screen could lose its only exit with nothing going red.
  await expect(page.locator(".mobile-tabbar")).toHaveCount(0);
  await expect(page.locator(".mv-detail__mobile-header")).toBeVisible();
  await expect(page.locator(".mv-detail__mobile-back")).toBeVisible();

  // And the list itself must still be there — the failure mode this whole
  // family of tests exists for is chrome with nothing under it. `/explore/songs`
  // measured 375x50 with neither tabs nor content while six gates stayed green.
  await expect(page.locator(".top-song").first()).toBeVisible();
  await expect(page.locator(".top-song__title").first()).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3c — /profile + /settings migrated to DP's AccountPage
// ════════════════════════════════════════════════════════════════════════════

// A5's fix lives in DetailNavbar, so this sweep covers every route that renders
// one — and automatically covers each new migrated detail screen as it lands.
// DP used to hide `.detail-navbar` below 767px with no back in its MobileHeader,
// so the screens were enterable and not leavable on a phone. Measured on DP
// itself: 5 of its pages declared a back whose computed height was 0 at 375.
//
// The 2026-08-06 drop answers it upstream, and this test deliberately did NOT
// change with it. It asserts a usable back control exists at 375 — it never
// asserted WHICH element provides one — so the same assertions now cover DP's
// compact mobile bar instead of WA's deleted Tailwind row. A guard written
// against behaviour survives the implementation being replaced; one written
// against markup would have had to be rewritten, and a rewritten guard proves
// nothing about the migration it was meant to catch.
//
// Only the routes that NEED it: a screen the mobile tab bar can reach (Explore,
// Create, History) passes `hideMobileBar`, because back solves nothing there.
// Every migrated detail screen from here on gets it by default, so this list
// grows with the migration rather than being remembered.
const DETAIL_NAVBAR_ROUTES = ["/settings", "/watch"];

/**
 * A back control identified by its ACCESSIBLE NAME, not by its tag.
 *
 * These guards used to say `getByRole("button", { name: "Back" })`, which was
 * true of WA's own workaround and is not true of DP's — the 2026-08-06 drop's
 * control is an `<a>`, and R-9 requires it stay one. Widening the role is a
 * legitimate update; the assertion it feeds ("there is a usable way back at
 * 375px") has not moved an inch.
 *
 * Keeping the NAME half strict is the point. On a phone DP hides the visible
 * word "Back", so an unlabelled anchor computes to an empty accessible name and
 * this query finds nothing — which is exactly what happened on the first run of
 * the re-sync and is why `DetailNavbar` now labels the anchor unconditionally.
 * A `.detail-navbar__back` CSS selector would have passed straight through that.
 */
function backControl(page: import("@playwright/test").Page) {
  return page
    .getByRole(/* button or link */ "link", { name: "Back" })
    .or(page.getByRole("button", { name: "Back" }));
}

for (const route of DETAIL_NAVBAR_ROUTES) {
  test(`A5: ${route} has a working back control at 375px`, async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(route);

    const back = backControl(page);
    await expect(back).toBeVisible();
    const box = await back.boundingBox();
    expect(box, `${route}: Back must have a real hit area, not a 0-height ghost`).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(24);
  });
}

test("A5: a mobile tab-bar destination does NOT get a phone back row", async ({ page }) => {
  // The opt-out has to be real, or a screen the bottom bar already reaches
  // gains a useless row.
  //
  // Retargeted 2026-09-09 from /explore/mvs to /history, because the SET of
  // mobile tab-bar destinations changed under it. The 2026-08-22 "layer 1"
  // decision cut `MobileTabBar` down to the routes it actually links to
  // (`MOBILE_TAB_ROUTES` = Home + /history) and gave every OTHER route its own
  // back+title bar on purpose — so /explore/mvs now correctly HAS a back
  // control (measured: 1 at 375, in `.mv-detail__mobile-header`) and is no
  // longer an example of this rule at all. /history is: it is a genuine tab-bar
  // destination, and it has no back control (measured: 0).
  await login(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/history");
  await expect(page.locator(".mobile-tabbar")).toBeVisible(); // it really is a tab-bar destination
  await expect(backControl(page)).toHaveCount(0);
});

test("A5: the phone back control is NOT duplicated on desktop", async ({ page }) => {
  // The DP navbar carries its own back at >=768; showing both would be a defect.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Back" })).toBeHidden();
  await expect(page.locator(".detail-navbar__back")).toBeVisible();
});

test("3c / A5: /settings still has a reachable back control on a phone", async ({ page }) => {
  // THE test for this slice. DP puts Back in DetailNavbar, which AppLayout.css
  // hides below 767px — measured on DP itself: height 0 at 375px. WA's
  // pre-migration /settings had a working Back at every width, so porting DP
  // verbatim would have deleted it on phones and no screenshot would have
  // complained (A4's lesson). If this goes red, that regression is back.
  await login(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/settings");

  const back = backControl(page);
  await expect(back).toBeVisible();
  const box = await back.boundingBox();
  expect(box, "Back must have a real hit area, not a 0-height ghost").not.toBeNull();
  expect(box!.height).toBeGreaterThan(0);

  await back.click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/profile");
});

test("3c: the Credits stat reaches /profile/credits, locale prefix intact", async ({ page }) => {
  // REWRITTEN 2026-08-19. The original assertion ("opens a dialog and stays on
  // /profile") was written when Credits was a modal and WA had no /credits
  // route. The designer request of 2026-08-11 made it a REAL route, and this
  // test was never updated — so it sat red until the spec audit ran it.
  //
  // What is worth guarding now is not "button vs link" but the navigation
  // itself, and specifically that it goes through `localePath()`. The tile is
  // still a <button> doing `router.push(localePath(...))` while its two
  // siblings are <Link>s, so it is the one stat that could silently lose the
  // locale prefix — R-9's failure mode, invisible in English.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Scoped to the stats row: the header's credit pill carries aria-label
  // "Credits" too, so an unscoped role query is a strict-mode violation.
  const statCredits = page.locator(".account-page__stats").getByRole("button", { name: /Credits/ });

  await page.goto("/profile");
  await statCredits.click();
  await page.waitForURL("**/profile/credits");

  // The half a grep cannot see: same control, non-default locale.
  await page.goto("/jpn/profile");
  await statCredits.click();
  await page.waitForURL("**/jpn/profile/credits");
});

test("3c / R-8: the migrated profile still renders through useT()", async ({ page }) => {
  // /profile is one of only two real useT() consumers. DP hardcodes English, so
  // the failure mode here is invisible in English: the screen would look perfect
  // and the other 10 locales would silently lose their dictionary. Asserting the
  // locale-prefixed tree renders and keeps its prefix is the cheap proxy.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jpn/profile");
  // Scoped to the account rows — the Sidebar has its own My Creations link, so
  // an unscoped match is a strict-mode violation rather than a real assertion.
  // The row was "History" until 2026-12-29 (Home PRD NAV-1 / NAV-11).
  await expect(
    page.locator(".account-page__rows").getByRole("link", { name: /My Creations/ }),
  ).toHaveAttribute("href", "/jpn/history");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/jpn/settings");
});

test("3c: /profile has NO Notifications row — removed on purpose", async ({ page }) => {
  // INVERTED 2026-08-19. This used to assert the notification switch survived
  // the migration. The product owner then removed the row entirely on
  // 2026-08-14 (`ProfileView.tsx:240` — the web has no push/permission flow
  // behind it, so the control was local demo state that toggled a subtitle),
  // and nobody updated the test, so it sat red until the spec audit ran it.
  //
  // Kept rather than deleted, and inverted, for the reason this repo keeps
  // relearning: a deliberate ABSENCE that nothing asserts gets "fixed" back in
  // by the next person who reads the old spec. Same pattern as A19/A20.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/profile");

  // The rows that ARE meant to be there, so this cannot pass on a blank page.
  await expect(page.getByRole("button", { name: /Language/i })).toBeVisible();
  await expect(page.getByRole("switch", { name: /Notifications/i })).toHaveCount(0);
  await expect(page.getByText(/Notifications/i)).toHaveCount(0);
});

test("3c / G7-1: the Muse Pro row keeps a visible Subscribe CTA, not just a chevron", async ({
  page,
}) => {
  // G7 found this: the migration kept the click target and dropped the pill, so
  // the only purchase entry point on the screen looked identical to Notifications
  // and Language. The action working is not the same as the affordance existing.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/profile");

  // Retargeted 2026-09-09. G7's finding still stands — the row must not be a
  // bare chevron indistinguishable from Language — but the product owner
  // replaced the control on 2026-08-14 (ProfileView.tsx documents it at the
  // render site): the subtle `badge--purple` "Subscribe"/"Manage" pill is gone,
  // and a not-yet-subscribed user now gets a solid white "Upgrade" pill
  // (`.button--secondary`, matching Sidebar's own Upgrade). A subscribed user
  // gets NO pill, deliberately — the row itself is still the click target — so
  // this test only describes the signed-in-but-free state `login()` produces.
  // The old `.badge` locator therefore matched nothing.
  const pill = page.locator(".account-page__rows .button--secondary").first();
  await expect(pill).toBeVisible();
  await expect(pill).toHaveText("Upgrade");

  // An invented modifier would still render — assert it actually picked up
  // styling. Unchanged in spirit: a transparent pill is the failure this
  // catches, whichever class provides the fill.
  const bg = await pill.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg, "the pill must resolve to a real button modifier").not.toBe("rgba(0, 0, 0, 0)");
});

test("3c / G7-2: every control on the account screens meets the 24x24 AA floor", async ({
  page,
}) => {
  // WCAG 2.5.8. The edit-profile button arrived at 20x20 from DP's size="XSmall",
  // a regression from WA's pre-migration 32x32 that only a measurement catches.
  await login(page);
  for (const route of ["/profile", "/settings"]) {
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);
      const small = await page
        .locator(".account-page button, .account-page a[href]")
        .evaluateAll((els) =>
          els
            .map((el) => {
              const r = el.getBoundingClientRect();
              return {
                cls: (el.className || "").toString().split(" ")[0],
                w: r.width,
                h: r.height,
              };
            })
            .filter((m) => m.w > 0 && m.h > 0 && (m.w < 24 || m.h < 24)),
        );
      expect(small, `${route} @${width} has sub-24px targets`).toEqual([]);
    }
  }
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3d — /watch migrated to DP's MVDetailPage player half
// ════════════════════════════════════════════════════════════════════════════

/**
 * `:not([aria-hidden])` is what picks the CURRENT video, and every assertion
 * below needs it: the three-slot swipe track means a bare `.mv-player__video`
 * matches THREE elements, two of them the off-screen neighbours, which are
 * muted by design. The pre-2026-09-09 form of the mute assertion used the bare
 * selector and so could not tell "the MV is muted" from "a neighbour is".
 */
const CURRENT_MV_VIDEO = ".mv-player__video:not([aria-hidden])";

test("3d / AC-EXP-04: /watch exposes play/pause, mute, Like, Share and Create", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/watch");

  // Element state, not pixels — headless chromium has no H.264 decoder and
  // paints the stage black (see AGENTS.md).
  await expect(page.locator(CURRENT_MV_VIDEO)).toHaveJSProperty("paused", false);

  await expect(page.getByRole("button", { name: /Pause|Play/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mute|Unmute/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Like" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Create MV/ })).toBeVisible();
});

/**
 * The SOUND-ON DEFAULT half of AC-EXP-04 is asserted in
 * `e2e/watch-autoplay-sound.spec.ts`, not here, and the reason is a Playwright
 * constraint rather than a preference: proving it needs a browser launched with
 * `--autoplay-policy=no-user-gesture-required`, and `test.use({ launchOptions })`
 * is only legal at the top level of a spec FILE — "it forces a new worker".
 * Every other test in this file should keep the strict default, because that is
 * the state the muted fallback below exists for.
 */
test("YMW260902P0002: when autoplay-with-sound is REFUSED, the MV still plays", async ({
  page,
}) => {
  // The other half of AC-EXP-04, in the default (strict) browser: this file
  // sets no autoplay flag, so Chromium blocks the unmuted `play()` and
  // `startPlayback`'s fallback is what is being measured here.
  //
  // Two things have to hold, and only together — either alone is satisfiable
  // by a bug. The video must be PLAYING (a paused first frame is worse than
  // the silent playback the bug reported), and the mute button must AGREE with
  // the element, so the control never claims sound is on when it is not.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/watch");

  const video = page.locator(CURRENT_MV_VIDEO);
  await expect(video).toHaveJSProperty("paused", false);
  const muted = await video.evaluate((v: HTMLVideoElement) => v.muted);
  await expect(page.getByRole("button", { name: muted ? "Unmute" : "Mute" }).first()).toBeVisible();

  // And a real user gesture gets the sound the default was asking for — which
  // is the escape hatch that makes the fallback acceptable rather than a
  // second silent failure.
  if (muted) {
    await page.getByRole("button", { name: "Unmute" }).first().click();
    await expect(video).toHaveJSProperty("muted", false);
    await expect(video).toHaveJSProperty("paused", false);
  }
});

test("3d: the seek bar is operable by keyboard, not just pointer", async ({ page }) => {
  // DP's seek bar is a bare div with onPointerDown — the exact WCAG 2.1.1 defect
  // G7 logged against the song player (TODO.md #5). /watch got SeekBar instead,
  // so this asserts the thing that made it worth extracting.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/watch");

  const slider = page.getByRole("slider", { name: "Seek" });
  await expect(slider).toBeVisible();
  await expect(slider).toHaveAttribute("aria-valuenow", /\d+/);
  await slider.focus();
  await expect(slider).toBeFocused();
});

test("TODO#5: every ported seek bar is a keyboard-operable slider, not a bare div", async ({
  page,
}) => {
  // TODO.md #5 closed 2026-08-12. `/watch` (above) already used `SeekBar`; these are
  // the five that were still bare `<div onPointerDown>` — a Serious WCAG 2.1.1 failure.
  // Asserting the ROLE, not the class, is the point: the markup and class names were
  // deliberately unchanged by the swap, so only the a11y contract can prove it happened.
  //
  // `SongPlayBar` is here because it was the FIFTH — it arrived with the drop-2
  // re-sync after TODO #5 was written, carrying the same defect, and was on no list.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  // /mv/edit — reachable with flow state seeded the way /history rows do it.
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page.getByPlaceholder(/A bittersweet love song/).fill("A slow piano ballad.");
  await page.getByRole("button", { name: /Create Song/i }).click();
  await page.waitForURL(/\/song\/(creating|result)/);
  await page.waitForURL(/\/song\/result/, { timeout: 30_000 });

  // Scope by name: the transport also has a volume <input type="range">, which is
  // ALSO role=slider and comes first in the DOM.
  const slider = page.getByRole("slider", { name: "Seek within the song" });
  await expect(slider).toBeVisible();
  await expect(slider).toHaveAttribute("aria-valuenow", /\d+/);
  await expect(slider).toHaveAttribute("tabindex", "0");
  await slider.focus();
  await expect(slider).toBeFocused();
});

test("3d / EXP-06: an unresolvable /watch id is a not-found state", async ({ page }) => {
  await login(page);
  await page.goto("/watch?id=does-not-exist");
  await expect(page.getByRole("button", { name: "Explore Music Videos" })).toBeVisible();
});

test("YMW260910P0008: Create MV from /watch carries prompt + type ONLY, and the CTA is disabled", async ({
  page,
}) => {
  // Product owner, 2026-09-22: V1 must NOT carry the community MV's matched song
  // into a new creation — that track is licensed, and reusing it is a music-rights
  // problem. Official music in the composer is a next-version feature.
  //
  // This needs a behaviour test precisely because the removal is invisible: the
  // handoff seeded `song` and `settings.title` from 2026-08-05 until now, NO test
  // ever asserted it, and the spec spent ten days recording the divergence as
  // known-and-accepted. Nothing would have gone red either when it was added or
  // when it was taken away.
  //
  // The disabled CTA is asserted as a REQUIREMENT, not tolerated as a side effect:
  // `isComposeReady` needs a song, so "prompt-only prefill" and "CTA enabled"
  // cannot both hold. Re-adding a song to make the button light up is the
  // licensing bug coming back.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/watch?id=trend-adventurous-echoes");
  await page.getByRole("button", { name: /Create MV/ }).click();
  await page.waitForURL("**/mv/room");

  // The prompt DID come across — this is not "the handoff stopped working".
  await expect(page.locator("textarea").first()).not.toHaveValue("");
  // The song did not, so the room is still asking for one.
  await expect(page.getByRole("button", { name: "Create Music Video" })).toBeDisabled();
});

test("3d / GL-02: Create MV from /watch requires sign-in", async ({ page }) => {
  // NOT logged in — the gate is at the action, not the route.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/watch");
  await page.getByRole("button", { name: /Create MV/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/watch$/);
});

test("3d / R9: the creator link carries the locale prefix", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jpn/watch");
  await expect(page.locator(".mv-player__user")).toHaveAttribute("href", "/jpn/creator");
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3e — /creator migrated to DP's CommunityProfilePage
// ════════════════════════════════════════════════════════════════════════════

test("3e: all six options-menu actions exist and none of them is dead", async ({ page }) => {
  // The handoff flagged this screen because DP's own Download and Delete only
  // close the menu. The decision was to port all six and wire every one, so the
  // regression to guard is "a control is present but does nothing" — which no
  // screenshot and no render test can see. Each assertion below drives the
  // action and checks the state it is supposed to change.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  // `tab=songs`: the MV tab (default since the duration-tabs slice) renders
  // `MvPreviewCard`, not `.community-profile__item` — only the Songs tab
  // still uses this small row.
  await page.goto("/creator?self=1&tab=songs");

  const firstRow = page.locator(".community-profile__item").first();
  const title = await firstRow.locator(".community-profile__copy > strong").innerText();

  await firstRow.getByRole("button", { name: "More" }).click();
  // Synced onto History's own menu (product owner, 2026-08-31): always
  // mounted, one portal per row, `inert` while closed — `.history-card__menu`
  // alone matches all N (7 for this tab) regardless of which is open, and
  // Playwright's `getByRole("menu")` resolves all of them too (it does not
  // honour `inert` here). `--visible` is the one class only the open menu
  // carries.
  const menu = page.locator(".history-card__menu--visible");
  await expect(menu).toBeVisible();

  // All six are present. "Create MV", not "Edit" — synced onto History's own
  // menu (product owner, 2026-08-31): a song has no "Edit" here, it spins
  // off a new MV instead.
  await expect(menu.getByRole("menuitem", { name: "Create MV" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /^(Like|Unlike)$/ })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Share" })).toBeVisible();
  await expect(menu.getByRole("switch")).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Download" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeVisible();

  // Publish (product owner, 2026-10-05): this is the creator's PUBLIC page, so
  // it lists published works only — the switch starts ON, and turning it off
  // takes the row off the page (it stays in /history). This used to drive the
  // OFF -> confirm -> "Published success" path, which no longer exists here.
  const rowsBefore = await page.locator(".community-profile__item").count();
  await expect(menu.getByRole("switch")).toBeChecked();
  await menu.getByRole("switch").click();
  await expect(page.getByText("Unpublished success")).toBeVisible();
  await expect(page.locator(".community-profile__item")).toHaveCount(rowsBefore - 1);
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);

  // Delete: confirms, then the row actually leaves the list.
  const before = await page.locator(".community-profile__item").count();
  const deleted = await firstRow.locator(".community-profile__copy > strong").innerText();
  await firstRow.getByRole("button", { name: "More" }).click();
  await menu.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("dialog", { name: "Delete" })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".community-profile__item")).toHaveCount(before - 1);
  await expect(page.getByText(deleted, { exact: true })).toHaveCount(0);
});

test("3e: Download triggers a real download, not a menu close", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/creator?self=1&tab=songs");

  const firstRow = page.locator(".community-profile__item").first();
  await firstRow.getByRole("button", { name: "More" }).click();

  const download = page.waitForEvent("download");
  // `--visible`, not a bare `.history-card__menu`: every row's menu is always
  // mounted (`inert` while closed), so a plain class selector — and even
  // `getByRole("menu")` — matches all of them, not just the open one.
  await page
    .locator(".history-card__menu--visible")
    .getByRole("menuitem", { name: "Download" })
    .click();
  expect((await download).suggestedFilename()).toMatch(/\.(mp4|mp3)$/);
});

test("3e: switching tabs does NOT write the URL", async ({ page }) => {
  // 3b's lesson: a URL write is a page jump even with `replace`. DP changes tabs
  // with history.replaceState; porting that would turn /creator into a navigation.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/creator?self=1");

  await page.getByRole("button", { name: "Songs" }).click();
  await expect(page.locator(".community-profile__item").first()).toBeVisible();
  await expect(page).toHaveURL(/\/creator\?self=1$/);
});

test("3e: someone else's profile has no owner menu", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/creator?tab=songs");
  await expect(page.locator(".community-profile__item").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "More" })).toHaveCount(0);
  // Like and Share stay — they are public actions.
  await expect(page.getByRole("button", { name: "Like" }).first()).toBeVisible();
});

test("3e / A5: /creator has a working back control at 375px", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/creator?self=1");
  const back = backControl(page);
  await expect(back).toBeVisible();
  const box = await back.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(0);
});

test("3e / R9: row links carry the locale prefix", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jpn/creator?self=1&tab=songs");
  await expect(page.locator(".community-profile__item-main").first()).toHaveAttribute(
    "href",
    /^\/jpn\//,
  );
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3f — Credits IAP migrated to DP's CreditsDialog / UpgradeDialog / CreditsPage
// ════════════════════════════════════════════════════════════════════════════

/** Open Credits Detail from the Profile screen's Credits stat. */
async function openCreditsDetail(page: Page) {
  await page.goto("/profile");
  await page.getByText("Credits", { exact: true }).first().click();
  await expect(page.locator(".credits-page__balance")).toBeVisible();
}

test("3f / S20: the plan prices are WA's, not DP's — including the period suffix", async ({
  page,
}) => {
  // DP hardcodes $9.99 for Weekly and renders a literal "/ week" on ALL THREE
  // cards, Yearly included. Porting its markup verbatim would have shipped a
  // $59.99-per-week plan. This is the assertion that would have caught it.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openCreditsDetail(page);
  await page.getByRole("button", { name: /Get Muse Pro|Buy More/ }).click();

  // ── REWRITTEN 2026-09-09: THE PLAN MODEL CHANGED UNDER THIS TEST ──────────
  // It asserted three cards at once — $19.99/wk, $29.99/wk, $59.99/yr — and
  // that "$9.99" appears nowhere. All three assumptions are now wrong:
  //   · `SUBSCRIPTION_PLANS` holds SIX plans, three cadences x two tiers, and
  //     the dialog shows only `plansForDuration` behind a `DurationTabs`
  //     tablist. So the visible count is 2, never 3.
  //   · $9.99 is now WA's own Weekly Basic price, not DP's error. Asserting it
  //     is absent would fail on correct data.
  //   · $19.99 is not a price in the table at all any more.
  // What S20 is actually FOR survives all of that: DP hardcodes one price and
  // renders a literal "/ week" on every card, Yearly included. So drive the
  // cadence tabs and check every visible card against `SUBSCRIPTION_PLANS`
  // itself — that catches a hardcoded period on any cadence, and cannot go
  // stale the next time a price moves.
  const tabs = page.getByRole("tablist", { name: "Billing period" });
  await expect(tabs).toBeVisible();

  for (const cadence of ["Weekly", "Monthly", "Yearly"] as const) {
    await tabs.getByRole("tab", { name: cadence, exact: true }).click();
    const expected = SUBSCRIPTION_PLANS.filter((p) => p.cadence === cadence);
    expect(expected.length, `${cadence} must have plans to show`).toBeGreaterThan(0);

    // `--plans` is the multi-card grid; the already-subscribed branch has its
    // own single-card `.upgrade-dialog__cards`, which this state never renders.
    const cards = page.locator(".upgrade-dialog__cards--plans .upgrade-dialog__card");
    await expect(cards).toHaveCount(expected.length);

    for (const [i, plan] of expected.entries()) {
      await expect(cards.nth(i).locator(".upgrade-dialog__price")).toContainText(plan.price);
      // The DP bug in one assertion: the suffix has to be THIS plan's period.
      await expect(cards.nth(i).locator(".upgrade-dialog__price-period")).toHaveText(
        `/ ${plan.per}`,
      );
    }
  }

  // The specific shape of DP's defect: no card may say "week" on a yearly plan.
  await tabs.getByRole("tab", { name: "Yearly", exact: true }).click();
  await expect(page.locator(".upgrade-dialog__cards--plans")).not.toContainText("/ week");
});

test("3f / CR-06: a free account cannot reach Buy Credits", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openCreditsDetail(page);
  // The gate is on the button's own label, and on what it opens.
  await page.getByRole("button", { name: "Get Muse Pro" }).click();
  await expect(page.getByRole("dialog", { name: "Upgrade Your Plan" })).toBeVisible();
  await expect(page.locator(".credits-dialog__pack")).toHaveCount(0);
});

test("3f: subscribing from a card grants that plan's credits", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/profile");
  const before = await balance(page);

  await page.getByText("Credits", { exact: true }).first().click();
  await page.getByRole("button", { name: "Get Muse Pro" }).click();
  // DP's model is one Subscribe per card, not a shared selection — so which
  // card is clicked has to decide which plan is bought.
  await page
    .locator(".upgrade-dialog__card--featured")
    .getByRole("button", { name: "Subscribe" })
    .click();

  // Weekly Pro = 1,000 credits.
  await expect.poll(() => balance(page)).toBe(before + 1000);
});

test("3f: buying a pack adds exactly that pack's credits", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/profile");

  // Subscribe first — CR-06 means Buy Credits is unreachable otherwise.
  await page.getByText("Credits", { exact: true }).first().click();
  await page.getByRole("button", { name: "Get Muse Pro" }).click();
  await page
    .locator(".upgrade-dialog__card--featured")
    .getByRole("button", { name: "Subscribe" })
    .click();

  const before = await balance(page);
  await page.getByText("Credits", { exact: true }).first().click();
  await page.getByRole("button", { name: "Buy More" }).click();
  await expect(page.getByRole("dialog", { name: "Buy Credits" })).toBeVisible();

  // Default selection is the BEST VALUE pack (2,000).
  await page.getByRole("button", { name: /Buy Now/ }).click();
  await expect.poll(() => balance(page)).toBe(before + 2000);
});

test("3f: a closed dialog is not in the tab order", async ({ page }) => {
  // The `opacity: 0; pointer-events: none` trap G7 found on the lyrics overlay.
  // DP's dialog overlays have exactly that closed state, so if these were
  // always-mounted every page would carry six invisible pack buttons.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/profile");

  const focusable = await page.evaluate(
    () =>
      [...document.querySelectorAll(".credits-dialog button, .upgrade-dialog button")].filter(
        (el) => !el.closest("[inert]"),
      ).length,
  );
  expect(focusable).toBe(0);
});

test("3f: Escape closes the dialog", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openCreditsDetail(page);
  await page.getByRole("button", { name: "Get Muse Pro" }).click();
  await expect(page.getByRole("dialog", { name: "Upgrade Your Plan" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Upgrade Your Plan" })).toHaveCount(0);
});

test("2026-09-01: web has NO Restore Purchases, and the footer is real legal links", async ({
  page,
}) => {
  // ── THIS TEST REPLACES ITS OWN OPPOSITE ────────────────────────────────────
  // It used to be "3f: CR-05 Restore Purchases survived DP's footer", asserting
  // that a Restore Purchases button existed and toasted "No previous purchases
  // found on this account." The product owner removed the affordance on
  // 2026-09-01: **the website does not support Restore Purchases at all — it is
  // app-only.** The old test was therefore pinning a decision that had been
  // reversed, and would have gone red on the next full run.
  //
  // It is REPLACED rather than deleted, because "we removed a control" is
  // exactly the kind of change this repo has repeatedly lost track of (the A4 /
  // G7 affordance lesson in AGENTS.md: a migrated row loses a trailing control,
  // the behaviour survives, and the affordance dies silently). Guarding the
  // ABSENCE keeps the removal deliberate — if a future designer drop or a
  // re-port puts Restore back, this fails and someone has to re-decide.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openCreditsDetail(page);
  await page.getByRole("button", { name: "Get Muse Pro" }).click();

  const dialog = page.getByRole("dialog", { name: "Upgrade Your Plan" });
  await expect(dialog).toBeVisible();

  // The affordance is gone: no control, and no trace of its copy.
  await expect(dialog.getByRole("button", { name: /Restore Purchases/i })).toHaveCount(0);
  await expect(dialog.getByText(/No previous purchases found/i)).toHaveCount(0);

  // What took the slot: two REAL legal links (not DP's dead `#` hrefs).
  const terms = dialog.getByRole("link", { name: "Terms of Use" });
  const privacy = dialog.getByRole("link", { name: "Privacy Policy" });
  await expect(terms).toBeVisible();
  await expect(privacy).toBeVisible();
  for (const link of [terms, privacy]) {
    const href = await link.getAttribute("href");
    expect(href, "footer legal links must be real URLs, not dead `#` hrefs").toMatch(
      /^https?:\/\//,
    );
  }
});

test("3f: the credit pill's coin icon actually paints", async ({ page }) => {
  // `.credit-balance img` is an ELEMENT selector with no mask treatment, so the
  // `<span className="credit-balance__icon">` this was ported as matched no rule
  // at all — 0x0 and transparent on every migrated screen since slice 2b. A mask
  // with nothing to clip is invisible without erroring, so nothing went red.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/watch");

  const box = await page.locator(".credit-balance img").first().boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(0);
  expect(box?.height ?? 0).toBeGreaterThan(0);
});

/**
 * Sweep whatever is on screen right now for mask icons that paint nothing. A
 * `mask-image` on an element with no background clips nothing; a mask sized by
 * an ELEMENT selector the port did not use is 0x0. Both are silent — no error,
 * and not reliably visible in a screenshot diff.
 *
 * Extracted from the 3f route sweep when 3g-2 needed to run it against overlays
 * that only exist while open, which no `page.goto()` can reach.
 */
async function invisibleMaskIcons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const hidden = (el: Element) => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.display === "none" || s.visibility === "hidden") return true;
      }
      return false;
    };
    return [...document.querySelectorAll("span, i")]
      .filter((el) => {
        const s = getComputedStyle(el);
        const mask = s.maskImage !== "none" ? s.maskImage : s.webkitMaskImage;
        if (!mask || mask === "none" || hidden(el)) return false;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return true;
        return (
          s.backgroundColor === "rgba(0, 0, 0, 0)" &&
          (!s.backgroundImage || s.backgroundImage === "none")
        );
      })
      .map((el) => el.className || el.tagName);
  });
}

test("3f: every mask icon on a migrated screen has something to clip", async ({ page }) => {
  // The general form of the two bugs above. Add each newly-migrated route here.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  for (const route of [
    "/watch",
    "/creator?self=1",
    "/profile",
    "/history",
    "/explore/mvs",
    "/mv/room", // slice 3g
    "/mv", // AI Music Video landing, 2026-12-29
    "/", // the landing page, migrated 2026-08-07
    "/faq", // new screen, 2026-09-07 — three DpIcon masks (chevron-down on all
    //         31 rows, chevron-left in the phone bar, close in the search field)
  ]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    expect(await invisibleMaskIcons(page), `invisible mask icons on ${route}`).toEqual([]);
  }
});

test("drop 2: SongPlayBar's icons have something to clip", async ({ page }) => {
  // The sweep above cold-`goto`s each route, and this bar does not exist until a
  // row's album art is clicked — so it would never be reached. Its own screen is
  // in the list; the bar is not, and a mask icon fails silently in two different
  // ways. `.song-bar__cover` is the one that must NOT be a mask: DP sizes it with
  // `width`/`height` and no `mask-*`, so a DpIcon there clips nothing.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/explore/songs");
  await page.locator(".top-song__album-art").first().click();
  await expect(page.locator(".song-bar")).toBeVisible();

  expect(await invisibleMaskIcons(page), "invisible mask icons on the song bar").toEqual([]);
  await expect(page.locator("img.song-bar__cover")).toBeVisible();
});

test("drop 2: /explore/mvs still has a grid on a phone", async ({ page }) => {
  // ── THE FAILURE THIS EXISTS FOR SHIPPED SIX GREEN GATES ────────────────────
  //
  // Drop 2's `MVDetailPage.css` hides every `.mv-detail__grid-section` below
  // 768px and expects `.mv-detail__mobile-grid` to take over. Re-copying it
  // verbatim — which G2-b requires — therefore rendered this screen BLANK on
  // phones: the grid still in the DOM, `display: none`, nothing painted.
  // typecheck, lint, vitest, build, guard-greps and designer-css were all green
  // through it, because a verbatim-copy gate cannot see markup two files away.
  //
  // ── REVERSED, 2026-09-11 (product owner, Figma node 3940:150442) ───────────
  //
  // "Newly Released Music Videos" (the non-`--primary` section) used to be
  // hidden below 768px by deliberate 2026-08-07 decision — DP hides every
  // non-primary `.mv-detail__grid-section` on phones, and the product owner
  // chose to follow DP rather than diverge. That decision is now reversed:
  // Figma's phone frame for this exact screen shows BOTH sections stacked
  // (Trending MV as a horizontal-scroll row, Newly Released MV as the same
  // two-column masonry below), so `designer-overrides.css` un-hides the
  // second section again. This test used to assert the hidden state as "the
  // accepted loss" — it now asserts the opposite, on purpose, not a silent
  // regression.
  for (const width of [320, 375, 767]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/explore/mvs");

    // Primary section ("Trending MV"): a horizontal-scroll row, not the
    // two-column masonry other widths and the OTHER section still use here —
    // `MvGridSections.tsx`'s `asRow` opt-in, extended to phone the same day
    // as the un-hide above.
    const primaryHeader = page.locator(
      ".mv-detail__grid-section--primary .section-header__title--mobile",
    );
    await expect(primaryHeader, `primary section title at ${width}px`).toHaveText("Trending MV");
    const row = page.locator(".mv-detail__grid-section--primary .mv-top-picks-row");
    await expect(row, `Trending MV row at ${width}px`).toBeVisible();
    await expect(row.locator(".mv-top-picks-item").first()).toBeVisible();

    // Secondary section ("Newly Released MV"): the same two-column masonry
    // the primary section used to be the only one to render, now visible and
    // painted with real height, not merely present in the DOM at `display:
    // none` (the drop-2 failure this test was written for, one section over).
    const secondary = page.locator(
      ".mv-detail__grid-section:not(.mv-detail__grid-section--primary)",
    );
    const secondaryHeader = secondary.locator(".section-header__title--mobile");
    await expect(secondaryHeader, `secondary section title at ${width}px`).toHaveText(
      "Newly Released MV",
    );
    const grid = secondary.locator(".mv-detail__mobile-grid");
    await expect(grid, `mobile grid at ${width}px`).toBeVisible();
    const box = await grid.boundingBox();
    expect(box!.height, `mobile grid must have real height at ${width}px`).toBeGreaterThan(100);
    await expect(grid.locator(".mv-detail__mobile-column")).toHaveCount(2);
    await expect(grid.locator(".card--video").first()).toBeVisible();
  }
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3g — /mv/room page body migrated to DP's MVCreatePage
// ════════════════════════════════════════════════════════════════════════════

test("3g: the page renders DP's blocks, not the old Tailwind layout", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mv/room");
  await expect(page.locator(".mv-create__panel")).toBeVisible();
  await expect(page.locator(".mv-create__section")).toHaveCount(5);
  await expect(page.locator(".mv-create__side")).toBeVisible();
});

test("3g: the CTA docks to the viewport bottom and tracks its column", async ({ page }) => {
  // FloatingCTA is `position: fixed` and publishes its parent's geometry as
  // custom properties. If that effect stops running the bar silently falls back
  // to full viewport width — which a fullPage screenshot cannot show, because
  // fixed elements are captured at scroll 0 wherever the viewport happens to be.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mv/room");

  const cta = page.locator(".floating-cta");
  await expect(cta).toBeVisible();
  const box = await cta.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(901);
  // Aligned to the panel column, not the whole window.
  expect(box!.width).toBeLessThan(1440);
  expect(box!.x).toBeGreaterThan(0);
});

test("3g: the character photo name is editable (DP-only affordance)", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mv/room");

  // Add a photo via a sample face so a filled slot exists.
  await page.getByRole("button", { name: "Use sample photo" }).first().click();
  await expect(page.locator(".mv-create__photo-filled")).toHaveCount(1);
  await expect(page.locator(".mv-create__photo-name")).toHaveText("Name");

  await page.getByRole("button", { name: "Edit name" }).click();
  await page.locator(".mv-create__photo-name-input").fill("Ada");
  await page.keyboard.press("Enter");
  await expect(page.locator(".mv-create__photo-name")).toHaveText("Ada");
});

test("3g / S2: the trim entry point survived the migration", async ({ page }) => {
  // DP's song row has ONE control where WA has two (Edit trim vs Change song).
  // Collapsing them to DP's single button would have deleted the only way back
  // into the trim editor, and with it the only surface that enforces the 30s
  // floor — behaviour that stays green while the affordance disappears.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mv/room");

  await composeMv(page);

  await expect(page.locator(".mv-create__song-added")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit trim" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove song" })).toBeVisible();
});

test("2026-12-03: /mv/room's desktop rail is the template picker", async ({ page }) => {
  // Product owner: the templates moved to the right rail on desktop, replacing My
  // Creations (which `/history` lists), and the panel's order became MV type →
  // Song → Idea → Characters (four slots) → Style Reference → Settings. Below
  // 1024px the rail is hidden and the panel keeps its own template row.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/mv/room");

  const rail = page.locator(".mv-tpl-rail");
  await expect(rail.locator(".mv-create__side-title")).toHaveText("Templates");
  await expect(page.locator(".mv-create__side-item")).toHaveCount(0);
  await expect(page.locator(".mv-create__section--template")).toBeHidden();
  await expect(page.locator(".mv-create__panel .mv-create__label:visible")).toHaveText([
    "SELECT MV TYPE",
    /^CHOOSE A SONG/,
    /^DESCRIBE YOUR VIDEO IDEA/,
    /^CHARACTER PHOTOS/,
    /^STYLE REFERENCE/,
    "SETTINGS",
  ]);
  await expect(page.locator(".mv-create__photo-slot")).toHaveCount(4);

  // A tile applies (fills the Idea); a second click on it unselects.
  const tile = rail.locator(".mv-create__tpl").nth(1);
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".mv-create__textarea")).not.toHaveValue("");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".mv-create__textarea")).toHaveValue("");

  // Below desktop: no rail, the panel's row is back, right under the Idea.
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(rail).toBeHidden();
  await expect(page.locator(".mv-create__section--template")).toBeVisible();
  await expect(page.locator(".mv-create__panel .mv-create__label:visible")).toHaveText([
    "SELECT MV TYPE",
    /^CHOOSE A SONG/,
    /^DESCRIBE YOUR VIDEO IDEA/,
    /^START FROM A TEMPLATE/,
    /^CHARACTER PHOTOS/,
    /^STYLE REFERENCE/,
    "SETTINGS",
  ]);
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3g-2 — /mv/room's six overlays migrated to DP's sheets
// ════════════════════════════════════════════════════════════════════════════

/**
 * Wait out the sheet's own fade before measuring anything about opacity.
 *
 * `toBeVisible()` is not enough and the first version of these tests learned it
 * the hard way: Playwright treats `opacity: 0` as visible, and DP's overlay
 * animates opacity over 300ms, so `getComputedStyle` right after the assertion
 * returns an INTERPOLATED value near 0 for every control in the sheet. The
 * failure looked exactly like the bug being guarded against.
 *
 * It also has to wait for the PREVIOUS sheet to leave. Choosing a song opens
 * Trim and closes Choose Song in the same commit, so for 300ms two sheets are
 * mounted — and the outgoing one is still near opacity 1 at the instant the
 * incoming one is still near 0. A naive "first overlay reads 1" check passes
 * immediately against the wrong sheet, then measures its controls as they fade.
 * So: settled means exactly one sheet in the DOM, at full opacity.
 */
async function sheetSettled(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const sheets = document.querySelectorAll(".mv-sheet, .face-picker");
        if (sheets.length !== 1) return -1;
        const overlay = sheets[0].closest(".mv-sheet-overlay, .face-picker-overlay");
        return overlay ? Number(getComputedStyle(overlay).opacity) : -1;
      }),
    )
    .toBe(1);
}

/** Open each of the overlays in turn and run `fn` while it is on screen and settled. */
async function forEachSheet(page: Page, fn: (name: string) => Promise<void>) {
  // Choose Song -> Trim Audio (the trim sheet is only reachable through it).
  await page.getByRole("button", { name: "Song Library" }).click();
  await expect(page.getByRole("dialog", { name: "Choose Song" })).toBeVisible();
  await sheetSettled(page);
  await fn("Choose Song");

  const songRow = page
    .getByRole("dialog", { name: "Choose Song" })
    .locator(".mv-song-picker__row")
    .first();
  await songRow.hover();
  await songRow.getByRole("button", { name: "Use", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Trim Audio" })).toBeVisible();
  await sheetSettled(page);
  await fn("Trim Audio");
  await trimConfirm(page).click();

  await page.getByRole("button", { name: "Open MV settings" }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await sheetSettled(page);
  await fn("Settings");
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Cancel" })
    .click();

  // The room's Templates sheet — on desktop (every caller runs at 1440) it opens
  // from the template rail's "See all" (2026-12-03).
  await page.locator(".mv-tpl-rail").getByRole("button", { name: "See all" }).click();
  await expect(page.getByRole("dialog", { name: "All templates" })).toBeVisible();
  await sheetSettled(page);
  await fn("All templates");
  await page
    .getByRole("dialog", { name: "All templates" })
    .getByRole("button", { name: "Close" })
    .click();

  // Face Picker: a sample photo skips the file input, which Playwright cannot fill.
  // It goes straight into a filled slot, so the picker is exercised on its own below.

  await page
    .getByPlaceholder("Describe your video to help AI create a more compelling story.")
    .fill(MV_DESCRIPTION);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await expect(page.getByRole("dialog", { name: /How would you like to create/ })).toBeVisible();
  await sheetSettled(page);
  await fn("Mode");
}

test("3g-2: every mask icon inside the migrated sheets has something to clip", async ({ page }) => {
  // The 3f sweep can only see what a `goto` renders. These five only exist while
  // open, and every one of them carries masks DP paints as `<img>` somewhere else
  // on the same screen — the exact confusion that shipped `.{block}__close-icon`
  // and `.button__icon` blank.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await forEachSheet(page, async (name) => {
    expect(await invisibleMaskIcons(page), `invisible mask icons in the ${name} sheet`).toEqual([]);
  });
});

test("3g-2: every control a sheet puts in the tab order is visible once focused", async ({
  page,
}) => {
  test.slow(); // focuses every control in five sheets and waits out each transition

  // DP hides the header check at >=768px with `opacity: 0; pointer-events: none`,
  // which is invisible to the eye and the mouse but NOT to the keyboard — the
  // defect G7 found on `.now-playing__lyrics-overlay`. `MvSheet` renders that
  // check only when the phone query matches, so on desktop it must not exist.
  //
  // WHY THE ASSERTION IS "VISIBLE WHEN FOCUSED", NOT "NEVER AT ZERO OPACITY".
  // A static sweep for opacity-0 focusables cannot express this screen: DP's
  // `.mv-song-picker__use` is DESIGNED to sit at zero until its row is active,
  // and the port makes focus one of the things that activates it. The invariant
  // that distinguishes the design from the defect is what happens on focus — so
  // this focuses each control in turn and requires it to be painted by then.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await forEachSheet(page, async (name) => {
    const ghosts = await page.evaluate(async () => {
      const root = document.querySelector(".mv-sheet, .face-picker");
      if (!root) return ["NO SHEET IN THE DOM"];
      const sel = "a[href], button:not([disabled]), input, select, textarea, [tabindex]";
      const bad: string[] = [];
      for (const el of [...root.querySelectorAll(sel)] as HTMLElement[]) {
        el.focus();
        // Longest opacity transition on this screen is 300ms (the overlay);
        // the pill's own is 150ms.
        await new Promise((r) => setTimeout(r, 320));
        // Opacity multiplies down the tree, so an ancestor at 0 hides the subtree.
        let painted = 1;
        for (let n: Element | null = el; n; n = n.parentElement) {
          painted *= Number(getComputedStyle(n).opacity);
        }
        if (painted === 0) bad.push(el.className || el.tagName);
      }
      return bad;
    });
    expect(ghosts, `focusable but unpainted controls in the ${name} sheet`).toEqual([]);
  });
});

test("3g-2 / S2: the 30s floor blocks DP's footer Confirm, not just WA's old button", async ({
  page,
}) => {
  // The floor moved from a WA-authored button to DP's Cancel/Confirm footer. The
  // rule is only enforced if the NEW control is the one that goes disabled — a
  // port that styled the footer but left the guard on the old element would look
  // right and charge for a 4-second MV.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await page.getByRole("button", { name: "Song Library" }).click();
  const songRow = page
    .getByRole("dialog", { name: "Choose Song" })
    .locator(".mv-song-picker__row")
    .first();
  await songRow.hover();
  await songRow.getByRole("button", { name: "Use", exact: true }).click();

  const sheet = page.getByRole("dialog", { name: "Trim Audio" });
  await expect(sheet.locator(".mv-trim-sheet__waveform")).toBeVisible();
  // Same reason as the older S2 test: measure only after the scale-in finishes.
  await sheetSettled(page);
  await expect(trimConfirm(page)).toBeEnabled();

  const endHandle = page.getByRole("slider", { name: "Trim end" });
  const startBox = (await page.getByRole("slider", { name: "Trim start" }).boundingBox())!;
  const endBox = (await endHandle.boundingBox())!;
  const startCentre = startBox.x + startBox.width / 2;
  const endCentre = endBox.x + endBox.width / 2;
  const trackWidth = (endCentre - startCentre) / 0.55;
  const y = endBox.y + endBox.height / 2;

  await page.mouse.move(endCentre, y);
  await page.mouse.down();
  await page.mouse.move(startCentre - 0.15 * trackWidth + 0.25 * trackWidth, y, { steps: 12 });
  await page.mouse.up();

  await expect(trimConfirm(page)).toBeDisabled();
  await expect(sheet.getByText(/minimum 30s/)).toBeVisible();
});

test("3g-2: the Choose Song 'Use' pill is reachable by keyboard, not hover only", async ({
  page,
}) => {
  // DP ships `.mv-song-picker__use` at `opacity: 0; pointer-events: none`,
  // revealed by `:hover`. Ported as designed that leaves one invisible, unusable
  // but FOCUSABLE pill per row. The port makes focus inside a row count as
  // active, which needs no new CSS — the designer stylesheets are gated verbatim.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await page.getByRole("button", { name: "Song Library" }).click();
  const use = page
    .getByRole("dialog", { name: "Choose Song" })
    .locator(".mv-song-picker__row")
    .first()
    .getByRole("button", { name: "Use", exact: true });

  // Before focus: DP's hidden state. Focus alone must reveal AND enable it.
  await sheetSettled(page);
  expect(await use.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await use.focus();
  await expect(use).toBeFocused();
  // `opacity` is animated over 150ms, so poll rather than read once — the first
  // version of this test read an interpolated 0 and failed for the wrong reason.
  await expect.poll(() => use.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
  expect(await use.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("auto");

  // And it actually works from the keyboard.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Trim Audio" })).toBeVisible();
});

test("3g-2: DP's sheet chrome replaced WA's Modal on every overlay", async ({ page }) => {
  // A shape check, so a half-migrated overlay cannot hide behind green behaviour
  // tests: each one must be a `.mv-sheet` (or the face picker's own DP block),
  // and none of them WA's old `Modal`.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  await forEachSheet(page, async (name) => {
    await expect(page.locator(".mv-sheet"), `${name} should be the only DP sheet`).toHaveCount(1);
    await expect(page.locator(".mv-sheet__footer-btn--confirm")).toHaveCount(
      name === "Choose Song" || name === "Mode" ? 0 : 1,
    );
  });
});

test("3g-2: the face picker wears DP's block and still crops the real upload", async ({ page }) => {
  // DP's face picker is a canned demo over one bundled group photo. WA's takes
  // the user's own file. The port keeps WA's crop inside DP's shell, so both the
  // block AND the real controls have to be present.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  // Prefix selector, for the reason the picker spy above carries: `5b26403`
  // narrowed this input to `accept="image/jpeg,image/png"`, and an equality
  // match on `image/*` silently stopped resolving — which surfaces as
  // `setInputFiles` timing out and reads exactly like a broken face picker.
  await page.locator('input[type="file"][accept^="image/"]').setInputFiles({
    name: "face.png",
    mimeType: "image/png",
    // 1x1 PNG — enough for the canvas crop to succeed.
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });

  const picker = page.getByRole("dialog", { name: "Select a Face" });
  await expect(picker).toBeVisible();
  await expect(page.locator(".face-picker__preview")).toBeVisible();
  await expect(page.getByRole("slider", { name: "Crop size" })).toBeVisible();

  await page.getByRole("button", { name: "Use This Face", exact: true }).click();
  await expect(page.locator(".mv-create__photo-filled")).toHaveCount(1);
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3h — /mv/thinking + /mv/storyboard (one DP file, two stages)
// ════════════════════════════════════════════════════════════════════════════

test("3h: both stages render DP's blocks, not the old Tailwind layout", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");
  await fundAccount(page);
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();

  // Stage 1 — processing. Caught before it completes; the mock job takes seconds.
  await expect(page.locator(".mv-storyboard--processing")).toBeVisible();
  await expect(page.locator(".mv-storyboard-processing__card")).toBeVisible();
  await expect(page.locator(".mv-storyboard-processing__progress-fill")).toBeVisible();

  // Stage 2 — edit.
  await page.waitForURL("**/mv/storyboard");
  await expect(page.locator(".mv-storyboard__panel")).toBeVisible();
  await expect(page.locator(".mv-storyboard__side")).toBeVisible();
  // The six sections DP's phone reorder addresses by class. A missing modifier
  // does not break the desktop layout at all — it silently drops that section to
  // the end of the single-column phone sequence, which is invisible at 1440.
  // FIVE, not six, since 2026-08-14: the product owner moved the character
  // reference photo INTO Visual Style (one Figma "VISUAL STYLE" label covering
  // both, node 1344:26880), so `.mv-storyboard__section--char-image` no longer
  // exists — StoryboardEditor.tsx says so at the top. The test still listed it
  // and so failed on the one modifier that was deliberately deleted.
  for (const mod of ["visual-style", "story", "story-line", "mv-song", "lyrics"]) {
    await expect(
      page.locator(`.mv-storyboard__section--${mod}`),
      `section modifier --${mod} must survive the port`,
    ).toHaveCount(1);
  }
  // The deletion is only safe because the photo box itself moved rather than
  // going away — assert where it landed, or "five sections" would also pass if
  // the character image had simply been dropped.
  await expect(page.locator(".mv-storyboard__section--char-image")).toHaveCount(0);
  await expect(
    page.locator(".mv-storyboard__section--visual-style .mv-storyboard__char-image"),
  ).toHaveCount(1);
});

test("3h: every mask icon on both storyboard stages has something to clip", async ({ page }) => {
  // Neither stage is reachable by `goto` — both guard on flow state — so the 3f
  // route sweep structurally cannot cover them.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");
  // Same `DEFAULT_CREDITS` 390 → 10 gap as `renderToResult` (see its comment):
  // a storyboard is `COST_STORYBOARD` 20, so without this the CTA routes to the
  // IAP upsell and neither stage is ever reached. Added 2026-09-09.
  await fundAccount(page);
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();

  await expect(page.locator(".mv-storyboard-processing__card")).toBeVisible();
  expect(await invisibleMaskIcons(page), "invisible mask icons on /mv/thinking").toEqual([]);

  await page.waitForURL("**/mv/storyboard");
  await expect(page.locator(".mv-storyboard__panel")).toBeVisible();
  expect(await invisibleMaskIcons(page), "invisible mask icons on /mv/storyboard").toEqual([]);
});

test("3h: the character image's Download and Expand survived, and Expand really opens", async ({
  page,
}) => {
  // Both are DP-only affordances this slice ADDED, and both are the icon shape
  // that fails silently: `.mv-storyboard__char-download img` is an ELEMENT
  // selector setting width/height only, so porting them as `DpIcon` spans would
  // give two 0x0 holes inside two visible circles.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");
  await fundAccount(page);
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();
  await page.waitForURL("**/mv/storyboard");

  for (const label of ["Download character image", "Expand character image"]) {
    const box = await page.getByRole("button", { name: label }).locator("img").boundingBox();
    expect(box?.width ?? 0, `${label} icon must have a size`).toBeGreaterThan(0);
  }

  await page.getByRole("button", { name: "Expand character image" }).click();
  const preview = page.getByRole("dialog", { name: "Character image preview" });
  await expect(preview).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
});

test("3h: STORY LINE collapses, and the scenes are the job's, not DP's mock", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");
  await fundAccount(page); // COST_STORYBOARD 20 > DEFAULT_CREDITS 10 — see renderToResult
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();
  await page.waitForURL("**/mv/storyboard");

  // DP hardcodes exactly four `MOCK_SCENES`; these come from the storyboard the
  // mock backend generated, so the count tracks the job rather than the design.
  const scenes = page.locator(".mv-storyboard__scene");
  const count = await scenes.count();
  expect(count).toBeGreaterThan(0);

  const toggle = page.getByRole("button", { name: /STORY LINE/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(scenes).toHaveCount(0);
  await toggle.click();
  await expect(scenes).toHaveCount(count);
});

test("3h / GL-01: the storyboard CTA still states its cost and still gates on it", async ({
  page,
}) => {
  // DP's CTA reads "Create MV", navigates unconditionally, and never says what
  // it costs. This is the second place a 200-credit charge can start, so both
  // the number and the gate have to survive the reskin.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");
  await fundAccount(page);
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create Storyboard First").click();
  await page.waitForURL("**/mv/storyboard");

  // ── TWO THINGS MOVED UNDER THIS TEST (retargeted 2026-09-09) ──────────────
  // 1. `.mv-storyboard__cta` resolves to TWO elements now, so the bare locator
  //    was a strict-mode violation. That is by design: `FloatingCTA` in
  //    `adaptive` mode (opted into 2026-08-14) always renders an inline copy of
  //    its children to MEASURE, plus the floating copy — the inline one is
  //    `visibility: hidden` + `aria-hidden` + `inert` while floating. Querying
  //    by ROLE picks exactly the user-facing one, because `aria-hidden` removes
  //    the measuring copy from the accessibility tree.
  // 2. The cost is no longer 200. Spec 11 §3.4 prices this route as
  //    `COST_FROM_SCRIPT` 35 + a per-SECOND rate over the trimmed song, and
  //    StoryboardEditor.tsx spells out "it is not a constant". The fixture song
  //    is minutes long, so the CTA reads 475 here — pinning 200 was asserting a
  //    price the product had deliberately replaced.
  const cta = page.getByRole("button", { name: /Create MV/ });
  await expect(cta).toHaveCount(1);
  await expect(cta).toContainText("Create MV");

  // What DP actually lacks — and therefore what is worth guarding — is that the
  // CTA states a price AT ALL. Assert a real number rather than a literal, so
  // this keeps holding when the per-second rate or the fixture length changes.
  const shown = ((await cta.innerText()).match(/\d+/) ?? [])[0];
  expect(shown, "the CTA must state its credit cost").toBeTruthy();
  expect(
    Number(shown),
    "and it must include the per-second component, not just the 35 base",
  ).toBeGreaterThan(COST_FROM_SCRIPT);
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3i — /mv/result migrated to DP's MVResultPage
// ════════════════════════════════════════════════════════════════════════════

/** Compose an MV and take the direct-render path all the way to /mv/result. */
async function renderToResult(page: Page) {
  await page.goto("/mv/room");
  // Fund BEFORE composing. `DEFAULT_CREDITS` dropped 390 → 10 on 2026-08-12
  // (`TBD-CR-06a`) and a direct render is `COST_RENDER` 200, so from that day
  // this helper stopped at the IAP upsell and every one of its six callers died
  // on `waitForURL("**/mv/result")` after the full 60s — a timeout that reads
  // like a broken render pipeline and is really the paywall doing its job.
  // `mv-flow.spec.ts` was fixed for exactly this and says so in its own comment;
  // this helper was missed. Must be after the `goto` and before any navigation:
  // the balance is in-memory React state, so a page load resets it to 10 (see
  // `fundAccount`'s own doc comment).
  await fundAccount(page);
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create MV Directly").click();
  await page.waitForURL("**/mv/result", { timeout: 60_000 });
  await expect(page.locator(".mv-result__player")).toBeVisible();
}

/**
 * Take an already-open `/mv/result` from unpublished to live.
 *
 * Needed by two tests since `5b26403` (YMW260916P0013) gated the Share quick
 * action behind `published` — before that Share was unconditional and both
 * tests found it on arrival. `MvResult`'s `published` is component state that
 * always starts `false` (it does NOT read the History row's flag), so
 * publishing is the only way to reach that control, and it has to go through
 * the confirm dialog and then the `PUBLISH_REVIEW_DELAY_MS` (2500ms) review
 * phase. The `aria-checked` wait is what spans that delay — `toHaveAttribute`
 * retries for the 20s expect timeout, so it does not need a sleep.
 */
async function publishFromMvResult(page: Page) {
  const toggle = page.getByRole("switch", { name: "Publish to community" });
  await toggle.click();
  await page
    .getByRole("dialog", { name: "Ready to Go Public?" })
    .getByRole("button", { name: "Confirm" })
    .click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
}

test("3i: the result page renders DP's blocks and picks a layout from the aspect", async ({
  page,
}) => {
  test.slow(); // a full mock render
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  await expect(page.locator(".mv-result__panel")).toBeVisible();
  await expect(page.locator(".mv-result__side")).toBeVisible();
  // DEFAULT_SETTINGS.ratio is 16:9, so the desktop-first landscape treatment
  // must be used without the portrait-only blurred backdrop.
  await expect(page.locator(".mv-result__player--portrait")).toHaveCount(0);
  await expect(page.locator(".mv-result__bg")).toHaveCount(0);
});

test("3i: every mask icon on the result page has something to clip", async ({ page }) => {
  // /mv/result guards on flow state, so the 3f route sweep cannot reach it. This
  // screen also mixes both icon kinds one line apart — `.mv-result__action img`
  // is a real <img>, the control/reaction/publish icons are masks.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  expect(await invisibleMaskIcons(page), "invisible mask icons on /mv/result").toEqual([]);

  // And the other half of the trap: the quick-action icons must have a size.
  // The four are NOT all on screen at once any more, so this loop over a fixed
  // four-label list hung for the full timeout waiting on a Share that was never
  // going to render: `5b26403` (YMW260916P0013) hides Share until published,
  // and 2026-08-28 hides Edit MV once published or in review. They are mutually
  // exclusive by design. Sweep BOTH states instead of dropping a label — that
  // keeps all four covered and additionally pins the gating rule itself.
  const iconWidth = async (label: string) => {
    const box = await page
      .getByRole("button", { name: label, exact: true })
      .locator("img")
      .boundingBox();
    return box?.width ?? 0;
  };

  await expect(page.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  for (const label of ["Download", "Edit MV", "Recreate"]) {
    expect(await iconWidth(label), `${label} icon must have a size`).toBeGreaterThan(0);
  }

  await publishFromMvResult(page);

  await expect(page.getByRole("button", { name: "Edit MV", exact: true })).toHaveCount(0);
  for (const label of ["Download", "Share", "Recreate"]) {
    expect(await iconWidth(label), `${label} icon must have a size once live`).toBeGreaterThan(0);
  }

  // Sweep the masks again: publishing swaps the action row and rewrites the
  // publish-status line, so the first sweep above never saw this state.
  expect(await invisibleMaskIcons(page), "invisible mask icons on a live /mv/result").toEqual([]);
});

test("3i / MV-12 + MV-13: publish confirms first, and blocks Edit until unpublished", async ({
  page,
}) => {
  // DP's Publish toggle flips with no confirmation and its Edit MV is an
  // unconditional link, so both rules are WA-only and both are the kind that
  // survive a reskin as dead state.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  await expect(page.getByRole("button", { name: "Edit MV", exact: true })).toBeVisible();

  // MV-12: turning it ON asks first, and cancelling leaves it off.
  await page.getByRole("switch", { name: "Publish to community" }).click();
  const confirm = page.getByRole("dialog", { name: "Ready to Go Public?" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("switch", { name: "Publish to community" })).toHaveAttribute(
    "aria-checked",
    "false",
  );

  await page.getByRole("switch", { name: "Publish to community" }).click();
  await page
    .getByRole("dialog", { name: "Ready to Go Public?" })
    .getByRole("button", {
      name: "Confirm",
    })
    .click();
  await expect(page.getByRole("switch", { name: "Publish to community" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  // ── MV-13, REWRITTEN 2026-09-09, SPEC SYNCED 2026-09-10 ───────────────────
  // This asserted the Edit slot becomes an "Unpublish to edit" button. The
  // product owner changed that on 2026-08-28: MV-13 still holds (you cannot
  // edit while under review or live) but "the control now DISAPPEARS instead of
  // becoming 'Unpublish to edit'. The ONLY way back to editable is the Publish
  // toggle itself" — MvResult.tsx says so at the render site, and there is no
  // such button anywhere in `src/` any more. So the test was holding a decision
  // that had already been reversed, which is the failure mode this repo's error
  // log records three times.
  //
  // The spec disagreed with the code for ~2 weeks after that (five locations in
  // areas 02 and 05). Product owner ruled on 2026-09-10 that the CODE is right;
  // `specs/areas/02-mv-creation.md` (MV-P4-S4, MV-E7, AC-MV-10, MV-P4) and
  // `specs/areas/05-history.md` now say "removed", and `specs/CHANGELOG-SPEC.md`
  // carries the row. History's menu implements the same rule
  // (`HistoryView.tsx`: `isMv && !p.published && !p.reviewing`). The storyboard
  // specs are knowingly still stale — see CHANGELOG-SPEC and PLAN.md.
  await expect(page.getByRole("button", { name: "Edit MV", exact: true })).toHaveCount(0);
  // Pin the reversal itself, so re-introducing the old control is also a
  // failure and not a silent "fix".
  await expect(page.getByRole("button", { name: "Unpublish to edit" })).toHaveCount(0);

  // Unpublishing is immediate — no second confirm — and Edit comes back. The
  // toggle is now the only route back, which is exactly what makes it worth
  // asserting here.
  await page.getByRole("switch", { name: "Publish to community" }).click();
  await expect(page.getByRole("switch", { name: "Publish to community" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByRole("button", { name: "Edit MV", exact: true })).toBeVisible();
});

test("3i: the DETAIL list kept the three rows DP dropped", async ({ page }) => {
  // DP's DETAIL has six rows and none of them is Music, Scenes or Character.
  // Those came from WA's `MvDetail`, and dropping them is exactly the silent
  // information loss the /watch migration was pulled up on (DESIGNER-TODO A14).
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  const detail = page.locator(".mv-result__section").last();
  for (const key of [
    "Author",
    "MV Type",
    "Music",
    "Aspect Ratio",
    "Quality",
    "Scenes",
    "Character",
    "Subtitle",
    "Watermark",
  ]) {
    await expect(detail.getByText(key, { exact: true }), `DETAIL row "${key}"`).toBeVisible();
  }
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3j — /song/create + /song/creating + /song/result (one DP file, 3 stages)
// ════════════════════════════════════════════════════════════════════════════

test("3j: all three song stages render DP's blocks", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");

  await expect(page.locator(".song-create__panel")).toBeVisible();
  await expect(page.locator(".song-create__side")).toBeVisible();

  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");
  await page.getByRole("button", { name: /Create Song/ }).click();

  await expect(page.locator(".song-processing__wave")).toBeVisible();
  await expect(page.locator(".song-processing__progress-fill")).toBeVisible();
  // YMW260908P0016: the process page needs a desktop back affordance too;
  // RoomNavbar's back variant only exists below 768px.
  await expect(page.locator(".detail-navbar__back")).toBeVisible();
  await expect(page.locator(".detail-navbar__back")).toHaveAttribute("href", "/song/create");

  await page.waitForURL("**/song/result", { timeout: 30_000 });
  await expect(page.locator(".song-result__player")).toBeVisible();
  await expect(page.locator(".song-result__creations")).toBeVisible();
});

test("3j: every mask icon on the migrated song stages has something to clip", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  await page.goto("/song/create");
  await page.waitForLoadState("networkidle");
  expect(await invisibleMaskIcons(page), "invisible mask icons on /song/create").toEqual([]);

  // Custom mode has a different control set (info button, Lyrics idea button).
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await expect(page.locator(".song-create__style")).toBeVisible();
  expect(await invisibleMaskIcons(page), "invisible mask icons on /song/create custom").toEqual([]);

  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");
  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 30_000 });
  await expect(page.locator(".song-result__player")).toBeVisible();
  expect(await invisibleMaskIcons(page), "invisible mask icons on /song/result").toEqual([]);
});

test("3j / S4: the Tempo and Key CONTROLS are gone; the contract fields are not", async ({
  page,
}) => {
  // S4 removes BPM/Key from this form. §11 says removing the FIELDS is a C8
  // change needing its own PR, so this slice removes only the controls — the
  // distinction is the whole point, and a later session must not "finish the
  // job" here by accident.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.getByRole("button", { name: "Custom", exact: true }).click();

  await expect(page.getByRole("slider", { name: "Tempo (BPM)" })).toHaveCount(0);
  await expect(page.getByText(/\d+ BPM/)).toHaveCount(0);
  // Genre / Mood / Vocal are the three chip groups that DO survive.
  await expect(page.locator(".song-create__chip-group")).toHaveCount(3);
});

test("3j / 2026-08-24: an Idea fill in both tabs, and Custom keeps a separate Lyrics fill", async ({
  page,
}) => {
  // These buttons were REMOVED on 2026-08-06 and restored on 2026-08-24 with the
  // product owner's own copy behind them (`src/lib/mv/songIdeas.ts`). Both halves
  // are worth pinning: a drop that re-applies the old "re-remove Idea" note would
  // delete a requested control, and a fill that silently repeats what is already in
  // the box looks like a dead button.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();

  const describe = page.getByPlaceholder(/A bittersweet love song/);
  const idea = page.getByRole("button", { name: "Idea", exact: true });

  await idea.click();
  const first = await describe.inputValue();
  expect(SONG_IDEA_PROMPTS).toContain(first);
  // Simple's CTA is gated on `describe`, so the fill has to unlock it (AC-SONG-01).
  await expect(page.getByRole("button", { name: /Create Song/ })).toBeEnabled();
  // Random, but never the string already there — a no-op click reads as broken.
  await idea.click();
  expect(await describe.inputValue()).not.toBe(first);

  await page.getByRole("button", { name: "Custom", exact: true }).click();
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });

  await page.getByRole("button", { name: "Lyrics", exact: true }).click();
  const sheet = await lyrics.inputValue();
  expect(LYRIC_PRESETS).toContain(sheet);
  expect(sheet).toContain("[chorus]"); // the format is the point of that control

  // Same box, other pool: Custom's Idea writes a brief, not a lyric sheet.
  await page.getByRole("button", { name: "Idea", exact: true }).click();
  expect(SONG_IDEA_PROMPTS).toContain(await lyrics.inputValue());

  // Instrumental: Lyrics goes with the other lyric-only controls, Idea stays.
  await page.getByRole("switch", { name: "Instrumental" }).click();
  await expect(page.getByRole("button", { name: "Lyrics", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Idea", exact: true })).toBeVisible();
});

test("3j / SONG-03: Recreate names its price and gates on the balance", async ({ page }) => {
  // DP's Recreate is free and just returns to the form. WA's is a paid re-roll,
  // which is exactly the kind of rule a reskin drops without anything going red.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");
  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 30_000 });

  const recreate = page.locator(".song-result__cta-secondary");
  await expect(recreate).toContainText("Recreate");

  // ⚠️ This used to assert the button also showed "50". It NEVER passed:
  // `.song-result__cta-secondary` renders an icon + the word "Recreate" and no
  // price — verified 2026-08-12 by reading the received text ("Recreate"), and the
  // markup is unchanged since the 3j migration. AC-SONG-12 only requires the charge
  // and the gate, not a label, so the assertion over-reached the spec.
  //
  // What IS the rule, and what this now guards: a Recreate is a PAID re-roll, and
  // below the price it must route to IAP instead of regenerating. Since 2026-08-12
  // that price is one normal generation (6 vocal / 12 instrumental), not a flat 50.
  // The account starts on 10 and this song cost 6, leaving 4 — under the 6 needed.
  await expect(page.getByTestId("credit-balance").first()).toContainText("4");
  await recreate.click();
  await expect(
    page.getByRole("dialog", { name: /Upgrade Your Plan|Muse Pro|Buy Credits/i }),
  ).toBeVisible();

  // The missing price LABEL is a real affordance gap (a paid action with no warning)
  // — raised as DESIGNER-TODO A23, not silently accepted here.
});

test("3j: the result still says what was generated, not just its title", async ({ page }) => {
  // DP's `.song-result__meta` holds the title alone. Genre/mood is the only
  // description of the generated track on this screen — the A14 loss shape.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");

  // 2026-09-01: GENRE and MOOD start EMPTY now, so this guard has to PICK them
  // before it can assert the line reports them. That is the point — the A14
  // loss it protects against is "the result screen says nothing about what was
  // generated", and the line is only owed when there is something to say.
  // Switching to Custom is what reveals the STYLE section.
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await page.getByRole("button", { name: "R&B", exact: true }).click();
  await page.getByRole("button", { name: "Energetic", exact: true }).click();

  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 30_000 });

  await expect(page.locator(".song-result__meta")).toContainText(/R&B · Energetic/);
});

// ════════════════════════════════════════════════════════════════════════════
// Slice 3k — /mv/edit, the last route (A12 closed)
// ════════════════════════════════════════════════════════════════════════════

/** Compose an MV, render it directly, and open the editor from the result. */
async function openEditor(page: Page) {
  await page.goto("/mv/room");
  // Weekly Pro (1,000), not Weekly (200). Until 2026-08-19 a direct render was a
  // flat 200 and Weekly's 210 was chosen so the leftover balance would sit UNDER
  // the scene-recreate cost. Spec 11 §3.2 prices the render per second now — the
  // fixture song is minutes long, so 200 no longer even covers the render and
  // the flow stopped at the IAP instead of reaching the editor. The downstream
  // test reads the recreate price off its own button rather than assuming a
  // leftover, so overshooting here is safe.
  await fundAccount(page, "weekly_pro");
  await composeMv(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  await page.getByText("Create MV Directly").click();
  await page.waitForURL("**/mv/result", { timeout: 60_000 });
  await page.getByRole("button", { name: "Edit MV", exact: true }).click();
  // `**` after: Edit MV now carries the new MV's History id (`?id=`,
  // YMW260917P0008), and a bare `**/mv/edit` glob does not match a query.
  await page.waitForURL("**/mv/edit**", { timeout: 20_000 });
  await expect(page.locator(".mv-edit__panel")).toBeVisible();
}

test("3k: /mv/edit renders DP's blocks, and the scene editor is its own section", async ({
  page,
}) => {
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);

  await expect(page.locator(".mv-edit__side")).toBeVisible();
  await expect(page.locator(".mv-edit__preview")).toBeVisible();
  // `.mv-edit__section--scene-editor` is `display: none` below 768px and
  // `MobileSceneDetail` replaces it. Nesting it inside --storyboard (which was
  // the first attempt) makes that rule match nothing and leaks the desktop
  // editor onto phones — invisible at 1440, wrong at 375.
  await expect(page.locator(".mv-edit__section--scene-editor")).toHaveCount(1);
  // The six sections DP's phone reorder addresses by class.
  for (const mod of ["storyboard", "scene-editor", "cover", "title", "author"]) {
    await expect(
      page.locator(`.mv-edit__section--${mod}`),
      `section modifier --${mod} must survive the port`,
    ).toHaveCount(1);
  }
});

test("3k: the desktop scene editor does not leak onto phones", async ({ page }) => {
  test.slow();
  await login(page);
  // ── DRIVE THE FLOW AT DESKTOP, THEN SHRINK (fixed 2026-09-09) ─────────────
  // This set 375 first, and `openEditor` -> `fundAccount` clicks
  // `getByRole("button", { name: "Upgrade" })`. /mv/room passes no
  // `mobileHeaderActions`, so at 375 its only "Upgrade" button is the DESKTOP
  // `.upgrade-button` inside `.room-navbar__actions`, which CSS hides below the
  // cutover — `.click()` then waited for a permanently invisible element and
  // burned the full 90s. Funding is a precondition, not the thing under test,
  // so take it at a width where the control exists and resize afterwards. The
  // phone layout here is CSS plus a `useMediaQuery` branch, and both re-evaluate
  // on resize, so the assertions below still describe a real 375px render.
  await openEditor(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await expect(page.locator(".mv-edit__panel")).toBeVisible();

  await expect(page.locator(".mv-edit__section--scene-editor")).toBeHidden();
  await expect(page.locator(".mv-edit__preview")).toBeHidden();

  // Tapping a clip opens DP's full-screen editor instead.
  await page.locator(".mv-edit__clip").first().click();
  const sheet = page.getByRole("dialog", { name: /Scene \d/ });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator(".mv-edit-mobile-scene__preview-video")).toBeVisible();
  await sheet.getByRole("button", { name: "Back" }).click();
  await expect(sheet).toHaveCount(0);
});

test("3k: every mask icon on /mv/edit has something to clip", async ({ page }) => {
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);
  expect(await invisibleMaskIcons(page), "invisible mask icons on /mv/edit").toEqual([]);

  // And the <img>-shaped rules on this screen, checked the other way round.
  // `.mv-edit__recreate-scene` is the shared Button component, whose coin is
  // `.button__icon` WITHOUT `--mask` — the modifier is what paints, so a mask
  // span there is the `/watch` arrow bug again.
  for (const sel of [
    ".mv-edit__merge-credits img",
    ".mv-edit__regen-credits img",
    ".mv-edit__recreate-scene .button__icon",
  ]) {
    const box = await page.locator(sel).first().boundingBox();
    expect(box?.width ?? 0, `${sel} must have a size`).toBeGreaterThan(0);
  }
});

test("3k / MV-08: Merge is inert until something is edited, then it costs", async ({ page }) => {
  // DP's Merge is always live and free. WA charges for it, so an always-enabled
  // Merge would let a user pay to re-render an unchanged video — the rule is
  // WA-only and exactly the kind a reskin drops silently. The price is spec 11
  // §3.6's flat `COST_MERGE`, no longer the full render cost.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);

  const merge = page.locator(".mv-edit__merge-btn");
  await expect(merge).toBeDisabled();
  await expect(merge).toContainText(String(COST_MERGE));

  // Any edit arms it — here, an output-settings change.
  await page.getByRole("switch", { name: "Show Watermark" }).click();
  await expect(merge).toBeEnabled();
});

test("3k / GL-01: Recreate routes to IAP when the balance cannot cover it", async ({ page }) => {
  // Two Recreates on this screen and DP charges for neither. Drain the balance
  // with two full generations, then check the gate. The scene price is now
  // per-shot (spec 11 §3.5, `recreate` 8 + per-second by shot kind), so it is
  // read off the button rather than compared to a constant.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);
  const before = await balance(page);

  // ⚠️ Recreate starts DISABLED and only enables once THIS scene's prompt has
  // actually been edited (designer request, 2026-08-11 — recreating an untouched
  // scene would spend COST_REGEN on a result the edit did not drive). The test
  // predates that rule and clicked the disabled button, so it could not pass in
  // either branch; edit the prompt first. Found 2026-08-12.
  await page
    .getByRole("textbox", { name: /^Scene / })
    .first()
    .fill("A neon alley in the rain.");
  const recreate = page.locator(".mv-edit__recreate-scene");
  await expect(recreate).toBeEnabled();

  // Whatever the button says is what must happen — refused below it, charged
  // exactly at or above it. Never less than the flat `recreate` component.
  const scenePrice = await shownCost(page, ".mv-edit__recreate-scene .button__credits-count");
  expect(
    scenePrice,
    "a shot recreate always includes the flat `recreate` 8",
  ).toBeGreaterThanOrEqual(COST_RECREATE);

  if (before < scenePrice) {
    await recreate.click();
    await expect(
      page.getByRole("dialog", { name: /Upgrade Your Plan|Muse Pro|Buy Credits/i }),
    ).toBeVisible();
    expect(await balance(page), "a refused recreate must not charge").toBe(before);
  } else {
    await recreate.click();
    await expect.poll(() => balance(page)).toBe(before - scenePrice);
  }
});

test("3k: Delete this Project confirms before discarding", async ({ page }) => {
  // DP ships this control with a dead handler. Per the /creator precedent it is
  // wired — to a confirm first, never to an invented backend delete. Confirming
  // deletes the MV the editor was opened for: here a freshly generated one,
  // which is already a live History entry (product owner, 2026-09-29,
  // YMW260917P0008).
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);
  const id = new URL(page.url()).searchParams.get("id");
  expect(id, "Edit MV must carry the new MV's History id").toBeTruthy();

  await page.locator(".mv-edit__delete-btn").click();
  const confirm = page.getByRole("dialog", { name: "Delete" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  expect(new URL(page.url()).pathname).toBe("/mv/edit");

  await page.locator(".mv-edit__delete-btn").click();
  await page
    .getByRole("dialog", { name: "Delete" })
    .getByRole("button", { name: "Delete" })
    .click();
  await page.waitForURL("**/history");
  await expect(page.locator(".history-card").first()).toBeVisible();
  await expect(page.locator(`.history-card a[href*="id=${id}"]`)).toHaveCount(0);
});

test("YMW260917P0008: History → Result → Edit MV → Delete this Project deletes that MV", async ({
  page,
}) => {
  // The card-menu "Edit MV" already passed `?id=`; the result page's own Edit MV
  // did not, so the path QA took (open the MV, then edit it) deleted nothing.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");
  const row = () => page.locator(".history-card").filter({ hasText: "Cinematic Night" });
  await expect(row()).toHaveCount(1);
  await row().getByRole("link", { name: "Cinematic Night" }).first().click();
  await page.waitForURL("**/mv/result?id=*");
  const id = new URL(page.url()).searchParams.get("id");

  await page.getByRole("button", { name: "Edit MV", exact: true }).click();
  await page.waitForURL("**/mv/edit?id=*");
  expect(new URL(page.url()).searchParams.get("id")).toBe(id);

  await page.locator(".mv-edit__delete-btn").click();
  await page
    .getByRole("dialog", { name: "Delete" })
    .getByRole("button", { name: "Delete" })
    .click();
  await page.waitForURL("**/history");
  await expect(row()).toHaveCount(0);
});

test("2026-09-29: Merge on a History MV re-renders THAT row in place, and Delete after it removes it", async ({
  page,
}) => {
  // Merge used to key off a stale job id: on a seed row it filed the render as a
  // SECOND History card and returned to a bare /mv/result, so a later Delete
  // this Project removed that copy and left the row the user opened. Product
  // owner, 2026-09-29: Merge replaces the row in place.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");
  const row = () => page.locator(".history-card").filter({ hasText: "Cinematic Night" });
  await expect(row()).toHaveCount(1);
  const total = await page.locator(".history-card").count();

  await row().getByRole("link", { name: "Cinematic Night" }).first().click();
  await page.waitForURL("**/mv/result?id=h-cinematic-night");
  await page.getByRole("button", { name: "Edit MV", exact: true }).click();
  await page.waitForURL("**/mv/edit?id=h-cinematic-night");

  await page.getByRole("switch", { name: "Show Watermark" }).click();
  await page.locator(".mv-edit__merge-btn").click();
  await page.waitForURL("**/mv/creating?id=h-cinematic-night");
  // The render screen hands the id on, so the result still knows which MV it is.
  await page.waitForURL("**/mv/result?id=h-cinematic-night", { timeout: 60_000 });

  await page.getByRole("button", { name: "Edit MV", exact: true }).click();
  await page.waitForURL("**/mv/edit?id=h-cinematic-night");
  await page.locator(".mv-edit__delete-btn").click();
  await page
    .getByRole("dialog", { name: "Delete" })
    .getByRole("button", { name: "Delete" })
    .click();
  await page.waitForURL("**/history");
  await expect(row()).toHaveCount(0);
  // One row gone, not one added and one removed.
  await expect(page.locator(".history-card")).toHaveCount(total - 1);

  // (/mv/room's My Creations rail, which this used to check too, became the
  // template picker on 2026-12-03.)
});

// ════════════════════════════════════════════════════════════════════════════
// G7 acceptance findings — affordances the migration lost, and their guards
//
// Every one of these shipped through typecheck, lint, vitest, e2e 150/150 and
// visual 115/115. They are affordances, not rules, and no gate looked at them
// until a reviewer diffed the migrated components control-by-control against
// the pre-migration code. These tests are what stops each one coming back.
// ════════════════════════════════════════════════════════════════════════════

test("G7 3i-1: the finished MV can be un-muted", async ({ page }) => {
  // Pre-migration this was a `<video controls>`, so volume came free with the
  // native bar. DP's bar is hand-built and has no volume control at all, so
  // porting it verbatim left the audio of a COST_RENDER render unreachable.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  const video = page.locator(".mv-result__video");
  await expect(video).toHaveJSProperty("muted", true);

  await page.getByRole("button", { name: "Unmute" }).click();
  await expect(video).toHaveJSProperty("muted", false);
  await page.getByRole("button", { name: "Mute" }).click();
  await expect(video).toHaveJSProperty("muted", true);
});

test("G7 3g2-1: the Settings sheet's Cancel actually cancels", async ({ page }) => {
  // Every control in this sheet commits on touch, so a Cancel wired to onClose
  // did exactly what Confirm did. The Cancel is the migration's own addition —
  // the pre-migration Modal had no footer — which is what made it easy to miss.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/mv/room");

  const chips = page.locator(".mv-create__settings-chips");
  await expect(chips).toContainText("16:9");

  await page.getByRole("button", { name: "Open MV settings" }).click();
  await sheetSettled(page);
  await page.getByRole("button", { name: "9:16" }).click();
  await page.locator(".mv-sheet__footer-btn--cancel").click();
  await expect(chips).toContainText("16:9");

  // ...and Confirm still keeps the change, or "Cancel reverts" would be
  // satisfied by a sheet that never commits anything at all.
  await page.getByRole("button", { name: "Open MV settings" }).click();
  await sheetSettled(page);
  await page.getByRole("button", { name: "9:16" }).click();
  await page.locator(".mv-sheet__footer-btn--confirm").click();
  await expect(chips).toContainText("9:16");
});

test("G7 3g-3: a rail titled for the user's own work does not show other people's", async ({
  page,
}) => {
  // Both create screens titled their rail "My Creations" when logged in while
  // rendering community fixtures with other creators' names underneath. Both
  // routes are auth-guarded, so the lying branch was the one almost every user
  // saw. The assertion is on the pairing, not on the wording: a rail may say
  // "My Creations" only if its items link into the user's own creations.
  //
  // 2026-08-06: the rail now has TWO modes again (items 4/5), so the pairing is
  // checked against the ITEM hrefs rather than "See all" — DP drops "See all"
  // entirely in the My Creations branch, so its absence is not evidence.
  //
  // ── WAIT OUT SHELL-E1 BEFORE READING, added 2026-09-09 ────────────────────
  // Every route is prerendered with `authStore.getServerSnapshot() === false`,
  // so the served HTML always carries the SIGNED-OUT rail and hydration swaps
  // it. Reading the title and then the hrefs tore across that boundary: this
  // test caught "Trending MVs" paired with `/mv/result` hrefs and reported a
  // lie that was never on screen for a single frame.
  //
  // It passed before `YMW260902P0013` only because both branches then rendered
  // Trending for this account, so there was nothing to tear. The signed-out
  // half of the pairing has its own test now ("YMW260902P0013: signed OUT,
  // both create rails still fall back to Trending" asserts those rows do NOT
  // point at a result screen), so waiting for the settled signed-in title here
  // narrows this test's state rather than dropping half its coverage.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  // `/mv/room`'s rail is the template picker since 2026-12-03, so only
  // `/song/create`'s is left to check.
  for (const [url, rail, item, own] of [
    ["/song/create", ".song-create__side-title", ".song-create__side-item", "/song/result"],
  ] as const) {
    await page.goto(url);
    await expect(page.locator(rail)).toHaveText("My Creations");
    const hrefs = await page
      .locator(item)
      .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(hrefs.length, `${url} rail has no items`).toBeGreaterThan(0);
    for (const href of hrefs) {
      expect(href, `"My Creations" on ${url} must lead to the user's own work`).toContain(own);
    }
  }
});

test("YMW260902P0013: signed in, /song/create's rail shows My Creations", async ({ page }) => {
  // ── THIS TEST USED TO ASSERT THE OPPOSITE, AND THAT WAS THE BUG ───────────
  //
  // It read "a signed-in user with nothing generated still sees Trending" on
  // both rails. True of the code, and it was the reported defect: the rails
  // read ONLY the session-local History, which starts empty, so a signed-in
  // user saw "My Creations" on whichever screen they had just generated
  // something on and "Trending" on the other. The reporter had made an MV and
  // no song, so the two pages looked like they disagreed (YMW260902P0013).
  //
  // Both rails now read `useMyCreations`, which merges live jobs with the same
  // seeded creations `/history` has always shown — so this asserts the pair
  // AGREE, which is what was actually asked for. The old assertion moved with
  // the decision rather than holding it in place (the error log's "a test can
  // hold a decision in place long after the decision is wrong").
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  // `/mv/room`'s rail became the template picker on 2026-12-03 (no My
  // Creations there any more), so only `/song/create` is left.
  for (const [url, title, item, own] of [
    ["/song/create", ".song-create__side-title", ".song-create__side-item", "/song/result"],
  ] as const) {
    await page.goto(url);
    await expect(page.locator(title)).toHaveText("My Creations");
    // DP renders no "See all" in this branch.
    await expect(page.locator(`${title.replace("-title", "-see-all")}`)).toHaveCount(0);
    // The rows have to BE creations, not just be labelled as them — the 3g-3
    // finding was exactly a true heading over other people's fixtures.
    const hrefs = await page
      .locator(item)
      .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(hrefs.length, `${url} rail is empty`).toBeGreaterThan(0);
    for (const href of hrefs) expect(href).toContain(own);
  }
});

test("YMW260902P0013: signed OUT, /song/create's rail still falls back to Trending", async ({
  page,
}) => {
  // The half of the two-mode rail that did NOT change, and the reason the
  // `length > 0` guard survives rather than being replaced by a bare
  // `loggedIn`: a visitor has no creations, so the heading would be over
  // nothing. `/mv/room` is deliberately not auth-guarded (it is the marketing
  // Navbar's "Start for Free" destination), which is what makes this state
  // reachable at all. NOTE: no `login(page)` here — that is the point.
  await page.setViewportSize({ width: 1440, height: 950 });

  // `/song/create` since 2026-12-03 — `/mv/room`'s rail is the template picker.
  await page.goto("/song/create");
  await expect(page.locator(".song-create__side-title")).toHaveText("Trending Songs");
  await expect(page.locator(".song-create__side-see-all")).toBeVisible();
  for (const href of await page
    .locator(".song-create__side-item")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""))) {
    expect(href).not.toContain("/song/result");
  }
});

test("items 4/5: generating a song adds it to /song/create's rail", async ({ page }) => {
  // The live-job half of `useMyCreations`, and the one that would silently rot:
  // a fresh generation has to reach the rail through the in-memory
  // `HistoryProvider`, not through the seed.
  //
  // Asserting the COUNT GREW, not the title: since YMW260902P0013 the title
  // already reads "My Creations" before the generation (the seeded creations),
  // so a title assertion could no longer tell the live path from the seed.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  // WAIT FOR THE RAIL TO SETTLE BEFORE COUNTING, and the reason is worth
  // knowing: every route is prerendered with `authStore.getServerSnapshot()`
  // === false, so the served HTML always shows the SIGNED-OUT rail — 7
  // Trending Songs — and it swaps to My Creations on hydration. Counting
  // straight after `goto` captured that 7 and then expected 8 where the real
  // answer was 4. Asserting the title first is what pins the count to the
  // branch this test is about.
  await expect(page.locator(".song-create__side-title")).toHaveText("My Creations");
  const before = await page.locator(".song-create__side-item").count();

  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An upbeat summer anthem about chasing dreams with friends.");
  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 30_000 });

  // IN-APP navigation, deliberately. History is in-memory (`HistoryProvider`),
  // so a `page.goto` here would reload the app and empty it — the rail would
  // fall back to the seed alone and the count would not have grown, a
  // green-looking test measuring the wrong thing.
  await page.locator(".sidebar__nav-item[href$='/song/create']").click();
  await page.waitForURL("**/song/create");
  await expect(page.locator(".song-create__side-title")).toHaveText("My Creations");
  await expect(page.locator(".song-create__side-item")).toHaveCount(before + 1);
  // The live job is FIRST — newest work at the top, ahead of the seed.
  await expect(page.locator(".song-create__side-item").first()).not.toHaveAttribute(
    "href",
    /h-neon-static/,
  );
});

test("G7 3k-1: MV Edit still explains why Merge is disabled", async ({ page }) => {
  // MV-08 stayed enforced through the migration; the sentence that EXPLAINED it
  // did not, so Merge sat disabled with no stated reason and edits looked saved.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await openEditor(page);

  await expect(page.locator(".mv-edit__merge-btn")).toBeDisabled();
  await expect(
    page.locator(".mv-edit__sublabel").filter({ hasText: /aren.t saved/i }),
  ).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// 2026-08-06 — the DP mismatches the product owner reported, and their guards
//
// Items 1/2/3 of that report, all one shape: /history's done rows opened a
// pre-migration modal (`CreationDialog`) instead of the result screens DP links
// them at, and neither result screen could get back to History. Nothing was red
// — the modal worked, and Back "worked" too, it just went somewhere else.
// ════════════════════════════════════════════════════════════════════════════

/**
 * The cover link of the first DONE row of a given kind on /history. The card
 * shows no type LABEL — the type lives in the cover's modifier class, which is
 * also what DP keys its per-type cover treatment on.
 */
function doneCover(page: Page, kind: "music-video" | "song") {
  return page.locator(`.history-card--done .history-card__cover--${kind}`).first();
}

test("item 3: a done MV row opens /mv/result, not a dialog", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");

  await doneCover(page, "music-video").click();
  await page.waitForURL(/\/mv\/result\?id=/);
  await expect(page.locator(".mv-result__player")).toBeVisible();
  await expect(page.locator("[role=dialog][aria-modal=true]")).toHaveCount(0);
});

test("YMW260921P0013: /mv/result shows no Like / Dislike until they persist", async ({ page }) => {
  // Product owner + RD, 2026-09-22: the pair was local state, so a pick was
  // gone after Back → reopen. Hidden until a patch saves it server-side.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");

  await doneCover(page, "music-video").click();
  await page.waitForURL(/\/mv\/result\?id=/);
  await expect(page.locator(".mv-result__title")).toBeVisible();
  await expect(page.locator(".mv-result__reactions")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^(Like|Unlike|Dislike|Remove dislike)$/ }),
  ).toHaveCount(0);
});

test("item 3: a done song row opens /song/result, not a dialog", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");

  await doneCover(page, "song").click();
  await page.waitForURL(/\/song\/result\?id=/);
  await expect(page.locator(".song-result__player")).toBeVisible();
  // Specifically the pre-migration `Modal` shape (`role=dialog aria-modal=true`),
  // not "any dialog": this screen keeps its Lyrics sheet MOUNTED and `inert`
  // while closed (the 3b pattern) and DP's overlay closes to `opacity: 0`, which
  // Playwright still reports as visible. A bare dialog count would be 1 forever.
  await expect(page.locator("[role=dialog][aria-modal=true]")).toHaveCount(0);
});

test("item 3: the row href matches where the click actually goes", async ({ page }) => {
  // The href is not decoration — it is what middle-click and copy-link use, and
  // it carries the locale prefix (R-9). If the two ever disagree, copy-link
  // silently sends someone somewhere the app never navigates.
  await login(page);
  await page.goto("/jpn/history");
  // `evaluateAll` does NOT auto-wait — it resolves against whatever is in the DOM
  // at that instant and returns [] rather than retrying, so this raced hydration
  // and failed roughly one full run in three (measured 2026-08-07; it passes
  // every time in isolation, which is exactly what makes it look like a real
  // regression when a long run goes red). Anchor on the first link with an
  // assertion that DOES retry. Same fix the sibling R9 test already carries.
  await expect(page.locator(".history-card__copy a").first()).toBeAttached();
  const hrefs = await page
    .locator(".history-card__copy a")
    .evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) expect(href).toMatch(/^\/jpn\//);
  expect(hrefs.some((h) => h.startsWith("/jpn/mv/result?id="))).toBe(true);
  expect(hrefs.some((h) => h.startsWith("/jpn/song/result?id="))).toBe(true);
});

test("YMW260921P0015: the History tab survives opening a row and coming back", async ({ page }) => {
  // Product owner, 2026-09-22: returning from a result page must land on the tab
  // you left. It used to reset to All on all four tabs, because `filter` is seeded
  // once per mount and a round trip is a fresh mount.
  //
  // Deliberately NOT done via `?tab=`: a URL write on every tab change is a page
  // jump (`YMW260910P0001`, 2026-09-11), and that decision is untouched — the tab
  // is remembered in module state instead. So this asserts the URL stays clean
  // as well, or the fix would have quietly reversed a different decision.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");

  await page.getByRole("button", { name: "Music Videos" }).click();
  await expect(page).toHaveURL(/\/history$/); // picking a tab writes no query

  await doneCover(page, "music-video").click();
  await page.waitForURL(/\/mv\/result\?id=/);
  await page.goBack();
  await page.waitForURL(/\/history$/);

  // The tab is still Music Videos, and the list is really filtered — not just the
  // pill highlighted. Every row on this tab is an MV cover.
  // `aria-pressed`, not `aria-selected` — `Tabs` renders toggle buttons, not an
  // ARIA tablist (`RoomNavbar.tsx`).
  await expect(page.getByRole("button", { name: "Music Videos" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const rows = page.locator(".history-card");
  await expect(rows.first()).toBeVisible();
  expect(await page.locator(".history-card__cover--song").count()).toBe(0);
});

test("items 1/2: Back on both result screens returns to /history", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  for (const [kind, url] of [
    ["music-video", /\/mv\/result\?id=/],
    ["song", /\/song\/result\?id=/],
  ] as const) {
    await page.goto("/history");
    await doneCover(page, kind).click();
    await page.waitForURL(url);
    await page.locator(".detail-navbar__back").click();
    await page.waitForURL(/\/history$/);
  }
});

test("items 1/2: /song/result carries a back control at all — it had none", async ({ page }) => {
  // It rendered `RoomNavbar`, which has no back affordance; DP switches this one
  // stage of SongCreatePage to `DetailNavbar backHref="/history"`.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");
  await doneCover(page, "song").click();
  await page.waitForURL(/\/song\/result\?id=/);
  await expect(page.locator(".detail-navbar__back")).toBeVisible();
  await expect(page.locator(".room-navbar")).toHaveCount(0);
});

test("item 1: after a fresh render, Back off /mv/result is not a no-op loop", async ({ page }) => {
  // The generation screens forward themselves the moment the artifact exists, so
  // while they were `push`ed, Back from the result landed on /mv/creating, which
  // 350ms later pushed the result straight back. Indistinguishable from "Back
  // does nothing". They `replace` now, so Back reaches the compose screen.
  test.slow();
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await renderToResult(page);

  await page.locator(".detail-navbar__back").click();
  await expect(page).not.toHaveURL(/\/mv\/(result|creating)/);
});

test("item 3: Share from an opened history row carries that row's id", async ({ page }) => {
  // The result screens derived their share id by matching a LIVE History job.
  // A seed row is a fixture, not a job, so opening one and hitting Share built
  // `/share?id=` — a link that resolves to the expired state. The id in the URL
  // is what fixes it, which is also why these pages now read `?id=`.
  //
  // Share has to be EARNED since `5b26403` (YMW260916P0013) — the action is
  // hidden while the MV is unpublished, so this test used to find it on arrival
  // and now publishes first. What it guards is unchanged: `shareId` is
  // `idParam ?? entry?.id`, so the assertion still says "the id in the URL is
  // the id in the link", which is the regression that mattered.
  test.slow(); // + the 2500ms publish-review phase
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");
  await doneCover(page, "music-video").click();
  await page.waitForURL(/\/mv\/result\?id=/);
  const id = new URL(page.url()).searchParams.get("id");

  await publishFromMvResult(page);

  await page.locator(".mv-result__action").filter({ hasText: "Share" }).click();
  // Scoped by name: the publish confirm is also a `role=dialog`, and it only
  // unmounts after its fade-out, so a bare `getByRole("dialog")` can briefly
  // resolve to two elements here.
  const field = page
    .getByRole("dialog", { name: "Share" })
    .getByRole("textbox", { name: "Share link" });
  await expect(field).toHaveValue(new RegExp(`/share\\?id=${id}$`));
});

// ════════════════════════════════════════════════════════════════════════════
// THE LANDING PAGE — the 17th route migration (2026-08-07)
//
// `/` was the last screen still on the original Tailwind build. Three things
// about it need behaviour tests rather than a screenshot, and each one is a
// lesson this project has already paid for once:
//
//  · IT BRANCHES IN JS. `HomeView` mounts a DIFFERENT hero and a DIFFERENT tool
//    selector below 768px, so the phone components are not in the DOM at 1440
//    and the desktop ones are not in the DOM at 375. The 3f mask sweep cold-
//    `goto`s at 1440 and therefore cannot see half of this screen — which is
//    exactly the shape of the `/watch` arrow and credit-pill bugs it exists to
//    catch. Hence a second sweep at 375.
//  · THE HERO CTAs ARE GATED. `requireLogin` on both is WA's, not DP's (DP has
//    no auth at all). Five migrated screens have now lost a control DP does not
//    draw; a screenshot would not notice.
//  · THE TRENDING MARQUEE IS GONE ON PURPOSE. Asserting its absence is what
//    stops a future drop, or a well-meaning "fix", quietly putting WA's own rail
//    back — the same reason A19's loss is asserted rather than left implicit.
// ════════════════════════════════════════════════════════════════════════════

test("landing page: the Agent composer leads, and the hero is the Music Video tab's inspiration row", async ({
  page,
}) => {
  // feature/video-agent-home: one composer replaces both tool selectors, and
  // the hero filmstrip moved inside it as the Music Video tab's compact
  // inspiration row (2026-10-28). Same at both widths now — the old phone hero
  // is gone (chat-based Figma draft 4854:71391). Video Shorts is the default
  // tab and shows its templates instead, so the hero must NOT be there.
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator(".agent-composer")).toBeVisible();
    await expect(
      page.locator(".tool-selector-v3, .tool-selector, .hero-banner-mobile"),
    ).toHaveCount(0);
    await expect(page.locator(".shorts-tpl")).toBeVisible();
    await expect(page.locator(".hero-banner-v3")).toHaveCount(0);

    await page
      .locator(".agent-composer__skills")
      .getByRole("button", { name: "Music Video", exact: true })
      .click();
    await expect(page.locator(".hero-banner-v3--compact")).toBeVisible();
    await expect(page.locator(".shorts-tpl")).toHaveCount(0);
  }
});

test("home redesign: Quick Start's Use fills the composer and picks the card's type; nothing is sent", async ({
  page,
}) => {
  // Home redesign PRD QS-4/5/7 (2026-12-29): a card's small text is its type,
  // its hover CTA is "Use", and Use puts the template's prompt into the input
  // with the matching chip selected — it stays on Home.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/?nohint");
  const tabs = page.getByRole("tablist", { name: "Explore" });
  await tabs.getByRole("tab", { name: "Music Video", exact: true }).click();
  await expect(
    page.getByRole("tablist", { name: "Music Video categories" }).getByRole("tab"),
  ).toHaveText(["All", "Stage", "Street", "Cinematic", "Fantasy", "Nature"]);
  const first = page.locator(".home-explore .shorts-card").first();
  await expect(first.locator(".card__subtitle")).toHaveText("Music Video");
  const name = (await first.locator(".card__title").innerText()).trim();
  await page.getByRole("button", { name: `Use ${name}`, exact: true }).click();
  await expect(page).toHaveURL(/\/\?nohint$/);
  await expect(
    page
      .locator(".agent-composer__skills")
      .getByRole("button", { name: "Music Video", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".agent-mv__input")).toHaveValue(/^Theme:[\s\S]*Ending:/);

  // AI Shorts tabs have no level-2 row (QS-2), and their cards say "AI Shorts".
  await tabs.getByRole("tab", { name: "Creator Shorts", exact: true }).click();
  await expect(page.locator(".home-explore__sub")).toHaveCount(0);
  await expect(page.locator(".home-explore .shorts-card .card__subtitle").first()).toHaveText(
    "AI Shorts",
  );
});

test("home redesign: no Idea and no Templates on Home's Music Video and Song inputs", async ({
  page,
}) => {
  // PRD CHIP-6 / CHIP-7: templates come from Quick Start only.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  const chips = page.locator(".agent-composer__skills");
  const card = page.locator(".agent-composer__card");
  for (const type of ["Music Video", "Song"]) {
    await chips.getByRole("button", { name: type, exact: true }).click();
    await expect(card.getByRole("button", { name: "Idea" })).toHaveCount(0);
    await expect(card.getByRole("button", { name: /Templates/ })).toHaveCount(0);
    await expect(card.getByRole("button", { name: "Enhance" })).toHaveCount(0);
  }
});

test("video-agent-home: the Song tab has its own inspiration strip, and each tab keeps its own style", async ({
  page,
}) => {
  // Same strip, Top Picks songs as the catalog. "Use" — and, since
  // 2026-10-29, a click anywhere on the card — writes a genre + mood starter
  // instead of navigating. A style picked on one tab must not leak into the other.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Song", exact: true })
    .click();
  const strip = page.locator(".hero-banner-v3--compact");
  await expect(strip).toBeVisible();
  await expect(strip.locator("a")).toHaveCount(0);

  // Since 2026-10-30 the Song tab is the `/song/create` form (SongInput): the
  // card's genre + mood become the Song Style picks, the starter fills the box.
  const songStyle = page.locator(".agent-song__style-label");
  await expect(songStyle).toHaveText("Song Style");
  await page.getByRole("button", { name: "Use Template", exact: true }).nth(1).click();
  await expect(page.locator(".agent-song__input")).toHaveValue(/ song inspired by “.+”\.$/);
  await expect(songStyle).not.toHaveText("Song Style");

  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Music Video", exact: true })
    .click();
  await expect(page.locator(".agent-composer__style")).toHaveCount(0);
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Song", exact: true })
    .click();
  await expect(songStyle).not.toHaveText("Song Style");
});

test("video-agent-home: the MV tab — Song slot → Choose Song → Trim, settings, Create opens the MV Agent", async ({
  page,
}) => {
  // Figma Guideline_YCM "Agent Input" Feature=MV Agent (final design
  // 2026-12-28): the Song slot and `+` lead to /mv/room's own Choose Song →
  // Trim overlays. Since 2026-12-29 Create opens the MV Agent chat
  // (`/mv/agent`) with the song and prompt; the room is `/mv`'s Try Studio.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Music Video", exact: true })
    .click();
  const card = page.locator(".agent-composer__card");
  await expect(card.getByRole("button", { name: "Add photo" })).toHaveCount(0);
  const create = card.getByRole("button", { name: "Create", exact: true });
  await expect(create).toBeDisabled();

  // `+` (Figma "Agent Input / Add Menu", 2026-12-28): Song, Character, Style,
  // Show me templates. The empty Song slot opens it straight on Song, whose
  // submenu is Upload / Library / My Songs.
  await card.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card.getByRole("group", { name: "Add" }).getByRole("button")).toHaveText([
    "Song",
    "Character",
    "Style",
    "Show me templates",
  ]);
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Add a song" }).click();
  const songMenu = card.getByRole("group", { name: "Song" });
  await expect(songMenu.getByRole("button")).toHaveText(["Upload", "Library", "My Songs"]);
  await songMenu.getByRole("button", { name: "Library" }).click();
  // The picker reveals a row's "Use" only while the row is active — hover first
  // (the same overlays /mv/room uses; see that test's note).
  const songRow = page
    .getByRole("dialog", { name: "Choose Song" })
    .locator(".mv-song-picker__row")
    .first();
  await songRow.hover();
  await songRow.getByRole("button", { name: "Use", exact: true }).click();
  await trimConfirm(page).click();
  await expect(card.getByRole("button", { name: "Remove song" })).toBeVisible();
  const songTitle = (await card.locator(".agent-mv__song-art").getAttribute("aria-label"))!
    .replace(/^Song: /, "")
    .replace(/\. Change trim$/, "");

  // Home redesign PRD §4.1: MV type, video settings and Titles sit in the bar,
  // with Guide me beside Send. 4K is Seedance 2.0 only.
  await expect(card.getByRole("button", { name: "MV type: Mix" })).toBeVisible();
  await expect(card.getByText("0/2,500")).toBeVisible();
  // Titles: the button reads the title once there is one.
  await card.getByRole("button", { name: "Titles", exact: true }).click();
  await card.getByRole("textbox", { name: "Title" }).fill("Midnight Drive");
  await expect(card.getByRole("button", { name: "Titles: Midnight Drive" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card.getByRole("button", { name: "Guide me" })).toBeVisible();
  await card.getByRole("button", { name: "Seedance 2.0 · 16:9 · 720p" }).click();
  await card.getByRole("button", { name: "4K", exact: true }).click();
  await card.getByRole("button", { name: "Seedance 2.5", exact: true }).click();
  await expect(card.getByRole("button", { name: "Seedance 2.5 · 16:9 · 720p" })).toBeVisible();
  await expect(card.getByRole("button", { name: "4K", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.locator(".agent-mv__input").fill("A neon city at night");

  await create.click();
  // Home PRD AI-1 (2026-12-29): a chip's Send goes through the assignment
  // card on Home first; Confirm opens the agent.
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole("region", { name: "Assign to MV Agent" })
    .getByRole("button", { name: "Confirm" })
    .click();
  await expect(page).toHaveURL(/\/mv\/agent/);
  await expect(page.locator(".agent-bub").first()).toHaveText("A neon city at night");
  await expect(page.locator(".mva-song__title")).toHaveText(songTitle);
});

test("video-agent-home: the Song tab — Simple first, Song Style sheet, Create with its cost opens AI Song", async ({
  page,
}) => {
  // Product owner, 2026-10-30 (Figma 4829:43216 / 4092:162157): no `+`;
  // Custom / Simple + Instrumental on top; Song Style opens a sheet and the
  // button then reads the picks. Home redesign PRD (2026-12-29): Simple is
  // the default, no Idea or Enhance, and Create shows the cost but only opens
  // AI Song — Home spends nothing (SUP-4, SUP-7).
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Song", exact: true })
    .click();
  const card = page.locator(".agent-composer__card");
  await expect(card.getByRole("button", { name: "Add photo" })).toHaveCount(0);
  await expect(card.getByRole("tab", { name: "Simple" })).toHaveAttribute("aria-selected", "true");
  await expect(card.getByRole("switch", { name: "Instrumental" })).toBeVisible();
  await card.getByRole("tab", { name: "Custom" }).click();

  await card.getByRole("button", { name: "Song Style" }).click();
  const sheet = page.getByRole("dialog", { name: "Song Style" });
  await sheet.getByRole("button", { name: "Jazz", exact: true }).click();
  await sheet.getByRole("button", { name: "Calm", exact: true }).click();
  await sheet.getByRole("button", { name: "Male", exact: true }).click();
  // SONG TITLE (Optional), as on /song/create (2026-11-18): part of the
  // draft, so ✓ keeps it and the sheet re-opens on it.
  await sheet.getByRole("textbox", { name: "Song title" }).fill("Midnight Drive");
  await expect(sheet.getByText("14/120")).toBeVisible();
  await sheet.getByRole("button", { name: "Apply" }).click();
  await expect(page.locator(".agent-song__style-label")).toHaveText("Jazz / Calm / Male");
  await card.getByRole("button", { name: "Jazz / Calm / Male" }).click();
  await expect(sheet.getByRole("textbox", { name: "Song title" })).toHaveValue("Midnight Drive");
  await sheet.getByRole("button", { name: "Close" }).click();

  await page.locator(".agent-song__input").fill("A late-night drive");

  await card.getByRole("tab", { name: "Simple" }).click();
  await expect(card.getByRole("button", { name: /Song Style|Jazz/ })).toHaveCount(0);
  await card.getByRole("tab", { name: "Custom" }).click();

  const create = card.getByRole("button", { name: /^Create, \d+ credits$/ });
  await expect(create).toContainText("6");
  await create.click();
  // Home PRD AI-1: through the "Assign to AI Song" card first.
  await page
    .getByRole("region", { name: "Assign to AI Song" })
    .getByRole("button", { name: "Confirm" })
    .click();
  await expect(page).toHaveURL(/\/song\/create$/);
});

test("video-agent-home: Song Style needs GENRE and MOOD, and Custom's Create asks for it first", async ({
  page,
}) => {
  // Product owner, 2026-12-08: ✓ stays disabled until both GENRE and MOOD are
  // picked; Create in Custom with no style opens the sheet, and ✓ there carries
  // on to create. ✕ closes it without creating.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Song", exact: true })
    .click();
  const card = page.locator(".agent-composer__card");
  await card.getByRole("tab", { name: "Custom" }).click();
  await page.locator(".agent-song__input").fill("A song about the first snow");

  const create = card.getByRole("button", { name: /^Create, \d+ credits$/ });
  const sheet = page.getByRole("dialog", { name: "Song Style" });
  await create.click();
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  const apply = sheet.getByRole("button", { name: "Apply" });
  await expect(apply).toBeDisabled();
  await sheet.getByRole("button", { name: "Jazz", exact: true }).click();
  await expect(apply).toBeDisabled();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);

  await create.click();
  await sheet.getByRole("button", { name: "Jazz", exact: true }).click();
  await sheet.getByRole("button", { name: "Calm", exact: true }).click();
  await expect(apply).toBeEnabled();
  await apply.click();
  // Home PRD AI-1: through the "Assign to AI Song" card first.
  await page
    .getByRole("region", { name: "Assign to AI Song" })
    .getByRole("button", { name: "Confirm" })
    .click();
  await expect(page).toHaveURL(/\/song\/create$/);
});

test("video-agent-home: the AI Shorts tab — no Idea or Enhance, and the skill groups open UGC Talking Review", async ({
  page,
}) => {
  // Product owner, 2026-12-07: the AI Shorts prompt drops Idea and Enhance
  // (they were Figma 5559:194908, 2026-10-30) on Home and `/shorts` alike —
  // even with text typed, when Enhance used to appear.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/?nohint");
  const card = page.locator(".agent-composer__card");
  const prompt = card.locator(".agent-composer__input");
  await prompt.fill("A cat chasing snowflakes");
  await expect(card.getByRole("button", { name: "Idea" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Enhance" })).toHaveCount(0);

  // The skills sit in two groups (CEO, 2026-12-03; three until then): only
  // the group pills show until one is opened, which hides the other and lists
  // its skills; a second click closes it.
  const skills = page.getByLabel("AI Shorts skills");
  await expect(skills.getByRole("button")).toHaveText(["Creator Shorts", "Marketing Shorts"]);
  await skills.getByRole("button", { name: "Creator Shorts" }).click();
  await expect(skills.getByRole("button")).toHaveText([
    "Creator Shorts",
    "Dance Video",
    "Sport Video",
    "Action Video",
  ]);
  // The open group says what it is for in the prompt (2026-11-18).
  await expect(prompt).toHaveAttribute("placeholder", /dance, sport or action scene/);
  await skills.getByRole("button", { name: "Creator Shorts" }).click();
  await expect(skills.getByRole("button")).toHaveText(["Creator Shorts", "Marketing Shorts"]);
  await skills.getByRole("button", { name: "Marketing Shorts" }).click();
  await expect(skills.getByRole("button", { name: "Marketing Shorts" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(skills.getByRole("button", { name: "Creator Shorts" })).toHaveCount(0);

  await page.getByRole("button", { name: "UGC Talking Review" }).click();
  await expect(card.getByRole("button", { name: "Add photo" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Idea" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Enhance" })).toHaveCount(0);
});

test("landing page: every mask icon has something to clip on a phone too", async ({ page }) => {
  // The 3f sweep runs at 1440 and never sees the phone branch. Every icon in
  // the composer (mode tabs, +, Create) is `background-color` + `mask-*` (a
  // DpIcon); rendering one as an `<img>` — or under a tag the CSS does not
  // select — is invisible and silent.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await invisibleMaskIcons(page), "invisible mask icons on / at 375px").toEqual([]);
});

test("landing page: the composer's Create requires login", async ({ page }) => {
  // AC-EXP-02 / GL-02, carried over from the two tool cards the composer
  // replaced. Checked at both widths and for both kinds of destination: an
  // existing flow (Music Video → /mv/room) and the Agent (Video Shorts →
  // /agent), because they are separate branches of the same handler.
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page
      .locator(".agent-composer__skills")
      .getByRole("button", { name: "Music Video", exact: true })
      .click();
    // MV's Create needs a song AND a prompt (product owner, 2026-12-31). A
    // guest's song comes from Import Audio — the Library is behind login.
    await page
      .locator(".agent-composer")
      .locator('input[type="file"][accept="audio/*"]')
      .setInputFiles({
        name: "guest-track.mp3",
        mimeType: "audio/mpeg",
        buffer: Buffer.from(
          "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA",
          "base64",
        ),
      });
    await trimConfirm(page).click();
    const mvCreate = page
      .locator(".agent-composer")
      .getByRole("button", { name: "Create", exact: true });
    await expect(mvCreate).toBeDisabled();
    await page.getByRole("textbox", { name: "Describe your MV" }).fill("A night drive");
    await expect(mvCreate).toBeEnabled();
    await page
      .locator(".agent-composer")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    // Home PRD AI-1 (2026-12-29): the chip's Send opens Home's AI chat, which
    // needs no account; the login gate moved to the card's Confirm, the step
    // that actually leaves Home.
    await page
      .getByRole("region", { name: "Assign to MV Agent" })
      .getByRole("button", { name: "Confirm" })
      .click();
    await expect(page.getByRole("dialog", { name: /sign in/i })).toBeVisible();
    await expect(page).not.toHaveURL(/\/mv\/(room|agent)/);

    await page.goto("/");
    // AI Shorts is what Home opens on: no pill to press (layout A, 2026-12-03).
    await page.getByRole("button", { name: "Marketing Shorts" }).click();
    await page.getByRole("button", { name: "UGC Talking Review" }).click();
    await page
      .locator(".agent-composer")
      .getByRole("button", { name: "Create", exact: true })
      .click();
    await expect(page.getByRole("dialog", { name: /sign in/i })).toBeVisible();
    await expect(page).not.toHaveURL(/\/agent/);
  }
});

test("landing page: the Trending marquee is gone and stays gone", async ({ page }) => {
  // Product owner, 2026-08-07: follow DP, which has no such rail. The classes
  // and the keyframes were deleted with it, so this asserts the DOM as well as
  // the decision. `TRENDING_MVS` therefore has NO home entry point — it is
  // reachable from /explore/mvs only. DESIGNER-TODO A20.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await expect(page.locator(".marquee-animate")).toHaveCount(0);
  await expect(page.locator(".marquee-wrap")).toHaveCount(0);

  // The three rails that DP does draw are all present, in DP's order.
  await expect(page.locator(".new-mvs")).toBeVisible();
  await expect(page.locator(".top-picks")).toBeVisible();
  await expect(page.locator(".new-songs")).toBeVisible();
});

test("landing page: a New Songs row splits title-navigates from art-previews", async ({ page }) => {
  // Drop 2's two-way split, which `/explore/songs` already implements. Home and
  // that screen must not drift into two behaviours — the same rule the Trending
  // MV test above guards for the MV side.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");

  // Album art: previews in place, does NOT navigate.
  await page.locator(".new-songs__item .list-item__album-art").first().click();
  await expect(page.locator(".song-bar")).toBeVisible();
  await expect(page).toHaveURL(/\/(enu)?\/?$/);

  // Title: navigates. Retargeted 2026-09-09 — this was stale in BOTH halves.
  // (1) `.list-item__title--button` has not been rendered since 2026-08-11,
  //     when the designer asked for a row-wide click: `ListItem`'s title became
  //     an unconditional `<p>` and `onSelect` moved to the row. The class now
  //     survives only in DP's verbatim CSS and is documented as dead in
  //     `designer-overrides.css`, so the click waited 30s for nothing.
  // (2) The destination moved too. `openSong` sends a DESKTOP click to
  //     `/song/result?id=…&from=home` and only a phone to `/song/play?id=` —
  //     and this test runs at 1440, so it was asserting the phone route.
  // The behaviour under guard is unchanged: art previews, the row navigates.
  await page.locator(".new-songs__item .list-item__title").first().click();
  await page.waitForURL(/\/song\/result\?id=.*from=home/);
});

test("landing page: New Songs' Create requires login", async ({ page }) => {
  // AC-EXP-02 again, on the third gate DP does not have. The pre-migration home
  // had it; a port that dropped it would look identical.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page.locator(".new-songs__item").first().getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("dialog", { name: /sign in/i })).toBeVisible();
});

// ── Send Feedback = a CS support ticket (spec areas/06 §3.1, AC-PROF-10…16) ──
//
// Three of these guard failures that a screenshot cannot see: a Send button that
// enables on an incomplete form, an attachment refusal that silently truncates
// the pick, and a hand-built combobox that only works with a mouse.

async function openFeedback(page: Page) {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Send Feedback" }).click();
  return page.getByRole("dialog", { name: "Send Feedback" });
}

test("PROF-P5: four fields in spec order, Email prefilled, Send gated until valid", async ({
  page,
}) => {
  const dialog = await openFeedback(page);

  // AC-PROF-10 — the product owner's order, not T3's. Asserted as positions so a
  // reshuffle fails here rather than passing on "all four exist".
  const text = (await dialog.innerText()).replace(/\s+/g, " ");
  const order = ["Type", "Description", "Attachment", "Email"].map((l) => text.indexOf(l));
  expect(order, text).toEqual([...order].sort((a, b) => a - b));
  expect(Math.min(...order)).toBeGreaterThanOrEqual(0);

  // 2026-08-27: Subject is REMOVED, and its absence is asserted rather than
  // merely un-asserted. Dropping a field is the mirror of the affordance
  // regressions this file exists for: nothing would go red if it came back, and
  // a returning Subject would silently re-open the `title` contract question
  // (TBD-PROF-07). There must also be exactly ONE textbox before Email now.
  await expect(dialog.getByRole("textbox", { name: "Subject" })).toHaveCount(0);
  expect(text).not.toContain("What's this about?"); // the old placeholder

  const send = dialog.getByRole("button", { name: "Send", exact: true });
  const email = dialog.getByRole("textbox", { name: "Email" });
  await expect(email).not.toHaveValue(""); // prefilled from the account
  await expect(send).toBeDisabled();

  // AC-PROF-11 — each required field alone is not enough.
  await dialog.getByRole("combobox").click();
  await dialog.getByRole("option", { name: "Feature Issue" }).click();
  await expect(send).toBeDisabled();
  await dialog.getByRole("textbox", { name: "Description" }).fill("Every MV I open stalls.");
  await expect(send).toBeEnabled();

  // A malformed email must re-disable it — the one required field that can be
  // non-empty and still invalid.
  await email.fill("not-an-email");
  await expect(send).toBeDisabled();
  await email.fill("jason@example.com");
  await expect(send).toBeEnabled();

  // AC-PROF-13 — confirmation in place, and NO toast (the old behaviour).
  await send.click();
  await expect(dialog.getByText("Feedback Sent")).toBeVisible();
  await expect(dialog.getByText(/we'll reply to jason@example\.com/i)).toBeVisible();
  await expect(page.locator(".popup-toast")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();

  // PROF-P5-S6 — re-opening starts clean. The dialog is conditionally mounted
  // precisely so this is true without a reset effect.
  await page.getByRole("button", { name: "Send Feedback" }).click();
  const reopened = page.getByRole("dialog", { name: "Send Feedback" });
  await expect(reopened.getByRole("textbox", { name: "Description" })).toHaveValue("");
  await expect(reopened.getByRole("combobox")).toContainText("Select an issue type");
});

test("PROF-E5: an oversized attachment is refused WHOLE and explained inline", async ({ page }) => {
  const dialog = await openFeedback(page);
  const file = (name: string, mb: number) => ({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(Math.round(mb * 1024 * 1024)),
  });
  const input = dialog.locator('input[type="file"]');

  // Under the cap: accepted, chip shown. The cap is 5 MB (product owner,
  // 2026-08-27); it was 10 MB, inherited from YCO's CS spec. See
  // FEEDBACK_MAX_TOTAL_BYTES.
  await input.setInputFiles([file("small.log", 1)]);
  await expect(dialog.getByText("small.log")).toBeVisible();
  await expect(dialog.getByText("File too large — 5 MB total.")).toBeHidden();

  // A batch that would cross 5 MB in total is refused ENTIRELY — the 0.5 MB
  // file must not sneak in alongside the 4.4 MB one. A partial add is the
  // failure mode that reads as success (AC-PROF-15).
  await input.setInputFiles([file("huge.bin", 4.4), file("tiny.txt", 0.5)]);
  await expect(dialog.getByText("File too large — 5 MB total.")).toBeVisible();
  await expect(dialog.getByText("huge.bin")).toBeHidden();
  await expect(dialog.getByText("tiny.txt")).toBeHidden();
  await expect(dialog.getByText("small.log")).toBeVisible(); // the earlier pick survives

  // Inline, never a toast — the CS spec is explicit about this (AC-22).
  await expect(page.locator(".popup-toast")).toHaveCount(0);

  // Removing a chip clears the refusal and the chip.
  await dialog.getByRole("button", { name: /Remove file: small\.log/ }).click();
  await expect(dialog.getByText("small.log")).toBeHidden();
  await expect(dialog.getByText("File too large — 5 MB total.")).toBeHidden();
});

test("AC-PROF-16: the Type combobox is fully operable by keyboard alone", async ({ page }) => {
  // The reason a custom listbox needed spec'ing at all (§10 decision 11): a
  // native <select> gets this for free, a hand-built one gets it only if someone
  // writes it. Mutation-tested by deleting the keydown handler — this goes red.
  const dialog = await openFeedback(page);
  const combo = dialog.getByRole("combobox");

  await combo.focus();
  await expect(combo).toHaveAttribute("aria-expanded", "false");

  await page.keyboard.press("ArrowDown"); // opens
  await expect(combo).toHaveAttribute("aria-expanded", "true");
  await expect(dialog.getByRole("listbox")).toBeVisible();

  // Focus stays on the trigger; the active option moves via aria-activedescendant.
  await expect(combo).toBeFocused();
  const active = async () => (await combo.getAttribute("aria-activedescendant")) ?? "";
  const first = await active();
  await page.keyboard.press("ArrowDown");
  expect(await active()).not.toBe(first);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(combo).toContainText("Others"); // End -> last option
  await expect(combo).toHaveAttribute("aria-expanded", "false");
  await expect(combo).toBeFocused(); // focus returned, not lost to the body

  // Escape closes the list WITHOUT closing the dialog and losing the draft.
  await dialog.getByRole("textbox", { name: "Description" }).fill("keep me");
  await combo.focus();
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("listbox")).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Description" })).toHaveValue("keep me");
});

test("AC-PROF-16: the open feedback dialog is axe-clean at 1440 and 375", async ({ page }) => {
  // `a11y.spec.ts` cannot cover this surface for two documented reasons: it does
  // not seed auth (so /profile renders only the sign-in modal to axe) and it sets
  // no viewport (so it never sees a phone). Both widths are scanned here because
  // the dialog scrolls its body at 375 — a different layout, not a smaller one.
  const dialog = await openFeedback(page);
  await dialog.getByRole("combobox").click(); // scan the listbox open, too

  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    // Let the mount animation finish before axe reads colours. `Modal` fades and
    // pops in over ~.24s (`globals.css` `.anim-fade`/`.anim-pop`) and
    // `toBeVisible()` is already true at opacity 0 — so a scan that lands mid-fade
    // measures text against a BLENDED background and reports contrast violations
    // that do not exist a frame later. This test passed alone and failed in a
    // group for exactly that reason (2026-08-19); it is the same trap AGENTS.md
    // records for the DP sheets, one component over.
    await page.waitForTimeout(400);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .include('[role="dialog"]')
      .analyze();
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.length}`),
      `axe violations at ${width}px`,
    ).toEqual([]);
  }
});

// ── MV character photo — biometric consent (product owner, 2026-08-19) ───────
//
// Guarded here rather than left to the visual baseline for the reason this file
// keeps re-learning: `visual-baseline.spec.ts` captures with every overlay
// closed, so it photographs `/mv/room` exactly the same whether this gate
// exists or not. Every assertion below is about BEHAVIOUR the screenshots
// cannot see.
//
// Mutation-tested both ways, 2026-08-19: making `openPhotoPicker` call the
// input unconditionally reddens the first two; dropping `disabled={!checked}`
// reddens the third; resetting `checked` on close instead of on open reddens
// the fourth; gating `addSampleFace` reddens the fifth.

/**
 * Open `/mv/room` with a click-counter on the character-photo file input.
 *
 * Installed as a CAPTURING listener on `document` before first paint, not bound
 * to the input node: leaving the route and coming back remounts that node, and
 * a listener attached to the old one silently stops counting — which reads
 * exactly like "the picker never opened". `preventDefault` stops the OS file
 * dialog, which would otherwise hang the run.
 */
async function mvRoomWithPickerSpy(page: Page) {
  await login(page);
  await page.addInitScript(() => {
    (window as unknown as { __picks: number }).__picks = 0;
    document.addEventListener(
      "click",
      (e) => {
        const t = e.target;
        // Prefix-match, not equality. This read `t.accept === "image/*"` until
        // 2026-09-21; `5b26403` narrowed the character-photo input to
        // `image/jpeg,image/png` (upload validation) and the spy stopped
        // matching it. That broke "accepting opens the picker" outright, and it
        // quietly HOLLOWED OUT its sibling above, whose whole assertion is
        // `picks() === 0` — a counter that can never increment satisfies that
        // forever. A test that cannot fail is worse than no test (AGENTS.md),
        // so match the input by what it IS rather than by one exact value the
        // product is free to narrow again.
        if (t instanceof HTMLInputElement && t.type === "file" && t.accept.startsWith("image/")) {
          (window as unknown as { __picks: number }).__picks++;
          e.preventDefault();
        }
      },
      true,
    );
  });
  await page.goto("/mv/room");
  return {
    add: page.locator(".mv-create__photo-add--primary"),
    overlay: page.locator(".consent-dialog-overlay"),
    picks: () => page.evaluate(() => (window as unknown as { __picks: number }).__picks),
  };
}

test("consent: the first character-photo upload is gated, and dismissing opens nothing", async ({
  page,
}) => {
  const { add, overlay, picks } = await mvRoomWithPickerSpy(page);

  await add.click();
  await expect(overlay).toHaveClass(/consent-dialog-overlay--visible/);
  expect(await picks(), "the picker must not open behind the notice").toBe(0);

  await page.keyboard.press("Escape");
  await expect(overlay).toHaveCount(0);
  expect(await picks(), "dismissing is not consent — still no picker").toBe(0);
});

test("consent: accepting opens the picker, and the rest of the session skips the notice", async ({
  page,
}) => {
  const { add, overlay, picks } = await mvRoomWithPickerSpy(page);

  await add.click();
  await page.locator(".consent-dialog__checkbox").check();
  await page.locator(".consent-dialog__continue").click();
  await expect(overlay).toHaveCount(0);
  expect(await picks()).toBe(1);

  // Second upload, same session: straight through. `hasFaceConsent()` is
  // module-scoped precisely so this survives leaving the route and coming back
  // — but only via CLIENT-SIDE navigation. `page.goto` is a document load and
  // resets it, which is the intended "once per session, not once per account"
  // boundary, so this leaves and returns the way a user does.
  // Scope both hops to the sidebar (fixed 2026-09-09). Unscoped, the second
  // one is a strict-mode violation: `/history` renders a second "AI Music
  // Video" link besides the sidebar's, so the locator resolved to 2 elements.
  // The sidebar is also the honest thing to click — the point of these two
  // hops is that a CLIENT-SIDE navigation must not reset `hasFaceConsent()`,
  // and the sidebar is how a user makes one.
  const sidebar = page.locator(".sidebar");
  await sidebar.getByRole("link", { name: "My Creations" }).click();
  await page.waitForURL("**/history");
  await sidebar.getByRole("link", { name: "AI Music Video" }).click();
  // The sidebar opens the `/mv` landing since 2026-12-29; the room is its
  // "Try Studio" link — still a client-side navigation.
  await page.waitForURL("**/mv");
  await page.getByRole("link", { name: "Try Studio" }).click();
  await page.waitForURL("**/mv/room");
  await add.click();
  await expect(overlay).toHaveCount(0);
  expect(await picks()).toBe(2);
});

test("consent: CONTINUE is inert until the box is ticked", async ({ page }) => {
  // The copy calls ticking the box "an express written consent". A CONTINUE that
  // works without it would make that sentence describe something that never
  // happened — so this is a product rule, not a form-validation nicety.
  const { add } = await mvRoomWithPickerSpy(page);
  await add.click();
  const cont = page.locator(".consent-dialog__continue");
  await expect(cont).toBeDisabled();
  await page.locator(".consent-dialog__checkbox").check();
  await expect(cont).toBeEnabled();
});

test("consent: re-opening after a dismissal starts from an unticked box", async ({ page }) => {
  // A remembered tick would be a consent nobody gave on this showing.
  const { add } = await mvRoomWithPickerSpy(page);
  await add.click();
  await page.locator(".consent-dialog__checkbox").check();
  await page.locator(".consent-dialog__close").click();
  await expect(page.locator(".consent-dialog-overlay")).toHaveCount(0);

  await add.click();
  await expect(page.locator(".consent-dialog__checkbox")).not.toBeChecked();
});

test("consent: Sample Photos are NOT gated — they are ours, not the user's face", async ({
  page,
}) => {
  // Deliberate asymmetry (product owner, 2026-08-19). Bundled sample faces carry
  // no Biometric Data of the user's, so there is nothing for the notice to be
  // consent over. Asserted so nobody "fixes" the inconsistency without asking.
  const { overlay, picks } = await mvRoomWithPickerSpy(page);
  await page.locator(".mv-create__sample").first().click();
  await expect(page.locator(".mv-create__photo-name")).toHaveCount(1);
  await expect(overlay).toHaveCount(0);
  expect(await picks(), "a sample never touches the file input").toBe(0);
});

test("consent: the open notice is axe-clean at 1440 and 375", async ({ page }) => {
  // `a11y.spec.ts` cannot cover this: it seeds no auth and sets no viewport, and
  // it only ever visits pages with every overlay closed. Both widths, because at
  // 375 the card caps against the viewport and scrolls its body — a different
  // layout, not a smaller one.
  const { add } = await mvRoomWithPickerSpy(page);
  await add.click();
  await expect(page.locator(".consent-dialog-overlay")).toHaveClass(
    /consent-dialog-overlay--visible/,
  );
  // The class lands at the START of a 300ms opacity fade. Under load axe ran
  // mid-fade and measured the half-transparent text as a contrast failure
  // (Stop hook, 2026-10-22; passed 3/3 run alone). Wait for the fade to end.
  await expect(page.locator(".consent-dialog-overlay")).toHaveCSS("opacity", "1");

  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .include(".consent-dialog")
      .analyze();
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.length}`),
      `axe violations at ${width}px`,
    ).toEqual([]);
  }
});

// ── TODO#8: two defects the 2026-08-19 spec audit found ─────────────────────
//
// Both are cases where the SPEC was already right and the CODE had drifted, so
// neither was fixed by editing a document. Guards written the way this file
// keeps learning to write them: assert the product rule, not the markup.

test("TODO#8a: a guest liking a Home song rail row is gated, not silently accepted", async ({
  page,
}) => {
  // GL-02 / AC-EXP-08 / EXP-E2. `ui/ListItem` used to own `liked` in its own
  // `useState` and flip it directly — the only community like control in the
  // app that never called `requireLogin`. A guest could like a song and the UI
  // pretended it had worked. Like is controlled by the caller now.
  //
  // NO login() here on purpose — arriving as a guest is the whole test.
  await page.goto("/");
  const row = page.locator(".new-songs__item").first();
  await row.scrollIntoViewIfNeeded();

  const like = row.getByRole("button", { name: /^Like$/ });
  await expect(like).toHaveAttribute("aria-pressed", "false");

  await like.click();
  // Name the dialog (fixed 2026-09-09). A bare `getByRole("dialog")` resolved
  // to 2 elements and failed on strict mode — the landing page mounts another
  // dialog besides the sign-in modal. Naming it also makes the assertion say
  // what it means: a guest must hit the SIGN-IN gate, not merely some dialog.
  await expect(page.getByRole("dialog", { name: /sign in/i })).toBeVisible();
  // and the like did NOT go through behind the modal
  await expect(like).toHaveAttribute("aria-pressed", "false");
});

test("TODO#8b: a song with no lyrics offers no Lyrics affordance at all", async ({ page }) => {
  // AC-SONG-06 / SONG-P3-S2 both say the sheet appears only WHEN LYRICS EXIST.
  // `FALLBACK_LYRICS` meant a Simple-mode song — which has none — opened a sheet
  // of generic filler presented as the user's own words.
  //
  // Drives the real create flow rather than seeding state: the point is a song
  // that genuinely has no lyrics, and Simple mode is how a user makes one.
  await login(page);
  await page.goto("/song/create");
  // YMW260910P0021: Custom is now the default tab; this test is about Simple.
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await page
    .getByPlaceholder(/A bittersweet love song/)
    .fill("An instrumental-feeling summer anthem about chasing dreams.");
  await page.getByRole("button", { name: /Create Song/ }).click();
  await page.waitForURL("**/song/result", { timeout: 20000 });

  // The stage rendered — so a missing Lyrics button is absence, not a blank page.
  await expect(page.getByRole("button", { name: "Use in Music Video" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Lyrics" })).toHaveCount(0);
  // DESIGNER-TODO A23, closed 2026-08-20: the 426px panel itself is no longer
  // absent — it now renders an honest empty-state (icon + message) instead of
  // vanishing. The Lyrics BUTTON and sheet stay exactly as strict as AC-SONG-06
  // (b) / SONG-P3-S2 require ("only when lyrics exist"); only the passive
  // desktop panel changed.
  await expect(page.locator(".song-result__lyrics-inline")).toBeVisible();
  await expect(page.locator(".song-result__lyrics-empty-icon")).toBeVisible();
  await expect(page.locator(".song-result__lyrics-empty-text")).toHaveText(
    "No lyrics available for this one yet",
  );
  // and none of the retired filler survives anywhere on the page
  await expect(page.getByText(/Hold this afterglow/i)).toHaveCount(0);
});

test("AC-SONG-06: a song that HAS lyrics renders the panel and the control", async ({ page }) => {
  // The other half of TODO#8b. Removing `FALLBACK_LYRICS` was correct, but it
  // exposed that `useOpenCreation` never seeded `lyrics` AT ALL — so every
  // catalogue song opened from History rendered without a lyrics panel, which
  // looks exactly like the bug rather than the fix. The data existed in
  // `community.ts` the whole time; only the wiring was missing (2026-08-20).
  //
  // Guards the pair together: a catalogue title HAS lyrics, and TODO#8b still
  // asserts a Simple-mode song does not.
  // A community song, which cold-resolves from `?id=` alone. History rows cannot
  // (they need in-memory flow state), which is exactly why `DESIGNER-TODO` A23
  // hands the designer an `sp-*` URL for the broken state and a click-path for
  // the History one.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/result?id=sp-pop-anthem");
  await expect(page.getByRole("button", { name: "Use in Music Video" })).toBeVisible();

  await expect(page.locator(".song-result__lyrics-inline")).toBeVisible();
  // The control is asserted by COUNT, not visibility: `/song/result` renders the
  // transport twice and lets CSS pick which copy is laid out at each width, so a
  // `toBeVisible()` here would be testing the layout, not the wiring. TODO#8b
  // asserts the same locator is 0 for a song with no lyrics, so the pair brackets
  // the actual rule.
  await expect(page.locator(".song-result__icon-btn--lyrics")).toHaveCount(1);
});

test("A23: `sp-synth-wave`'s no-lyrics panel shows the empty-state, not a blank one", async ({
  page,
}) => {
  // DESIGNER-TODO A23, closed 2026-08-20. This test used to guard the OPPOSITE
  // thing — that `sp-synth-wave` kept reproducing the bug (zero panels, side
  // panel down to one child) so the ticket wouldn't silently look fixed while
  // the design still didn't exist. The design landed (Figma "Song Result_no
  // Lyrics_L", node 2695:116795: a 54px `ic_song` glyph + "No lyrics available
  // for this one yet", matched exactly), so the guard now points the other way:
  // the empty-state must actually render, and the side panel must be back to
  // its normal two children.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/result?id=sp-synth-wave");
  await expect(page.getByRole("button", { name: "Use in Music Video" })).toBeVisible();

  // The Lyrics BUTTON and sheet are unaffected — still absent, per AC-SONG-06
  // (b) / SONG-P3-S2 ("a Lyrics sheet — only when lyrics exist").
  await expect(page.locator(".song-result__icon-btn--lyrics")).toHaveCount(0);

  await expect(page.locator(".song-result__lyrics-inline")).toBeVisible();
  await expect(page.locator(".song-result__lyrics-empty-icon")).toBeVisible();
  await expect(page.locator(".song-result__lyrics-empty-text")).toHaveText(
    "No lyrics available for this one yet",
  );
  // The side panel is back to its normal two children (the lyrics-inline
  // block, now showing the empty-state, and the CTAs) — not the one-child
  // collapse A23 originally reported.
  await expect(page.locator(".song-result__side-panel > *")).toHaveCount(2);
});

// ── /song/create Custom tab: Enhance and Instrumental (product owner, 2026-08-26) ──
//
// One pill, two behaviours, and Instrumental selects between them (AC-SONG-14):
// OFF the box may hold a lyric sheet or a brief, so Enhance asks first; ON
// lyrics are unsupported, so it runs Refine Idea on the first tap. The toggle
// itself never edits the text (AC-SONG-02) — a rule that cleared the box on
// toggle-on stood for one day and was withdrawn.

test("Custom Enhance opens the two-mode menu, and is not a dead button", async ({ page }) => {
  // It WAS a dead button. `EnhanceButton`'s `bem` branch returned the button
  // alone while `onClick` set `menuOpen`, so the only caller that passes
  // `directions` — this one — toggled invisible state and did nothing. The menu
  // lived in the legacy rendering and was not carried across in the DP migration.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.getByText("Custom", { exact: true }).first().click();

  // Enhance only appears once there is something to enhance (`!value.trim()`).
  const box = page.locator(".song-create__textarea").first();
  await box.fill("a hopeful song about leaving home");
  const enhance = page.locator(".song-create__enhance-btn").first();
  await expect(enhance).toBeVisible();

  // Retargeted 2026-09-09: this asserted `aria-expanded` false-then-true on the
  // button. The 2026-08-25 fix did not give it that attribute — `EnhanceButton`'s
  // `bem` branch renders a plain button and a sibling `DpDialog`, so
  // `aria-expanded` was never present and the assertion could not pass in
  // either state. The dialog's own presence is the real signal, and this test
  // already checked it; the attribute check was just noise that outlived the
  // implementation it described.
  await expect(page.getByRole("dialog", { name: "What would you like to enhance?" })).toHaveCount(
    0,
  );

  await enhance.click();
  const dialog = page.getByRole("dialog", { name: "What would you like to enhance?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Refine Idea")).toBeVisible();
  await expect(dialog.getByText("Refine Lyrics")).toBeVisible();

  // The gradient tiles are the design's whole point, and a mask glyph with no
  // background to clip is the repo's recurring invisible-icon bug — so assert
  // both tiles actually paint (2026-08-26, app prototype's Enhance sheet).
  // Class names corrected 2026-09-09: these read `__opt-ico--idea` /
  // `__opt-glyph`, which are not what `EnhanceButton` renders or what
  // `designer-overrides.css` styles — the real names are `__option-icon--*`
  // and `__option-icon-glyph`. Abbreviated selectors that match nothing make
  // `toBeVisible()` fail in a way indistinguishable from the tile not painting.
  for (const mod of ["idea", "lyrics"]) {
    const tile = dialog.locator(`.enhance-dialog__option-icon--${mod}`);
    await expect(tile).toBeVisible();
    // The tiles are GRADIENTS (`background-image`), so a `backgroundColor`
    // check would read transparent on a perfectly good tile. Assert the thing
    // that is actually the design.
    const img = await tile.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(img, `the ${mod} tile must paint its gradient`).toContain("gradient");
  }
  for (const g of await dialog.locator(".enhance-dialog__option-icon-glyph").all()) {
    // The glyph IS a mask, so here `backgroundColor` is the right property —
    // no background means nothing to clip, the repo's recurring silent bug.
    const bg = await g.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe("rgba(0, 0, 0, 0)");
    const box = await g.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);
  }

  // Picking a direction closes the chooser and rewrites the field.
  await dialog.getByText("Refine Idea").click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(async () => box.inputValue(), { timeout: 15000 })
    .not.toBe("a hopeful song about leaving home");
});

test("Under Instrumental, Enhance runs Refine Idea directly with no chooser", async ({ page }) => {
  // AC-SONG-14's second branch. `SongCompose` withholds `directions` while
  // Instrumental is ON, and that is what turns the chooser off — so this asserts
  // BOTH that no menu appears and that the field is still rewritten. Asserting
  // only the absence would also pass on a button that did nothing at all, which
  // is precisely the defect the test above exists for.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.getByText("Custom", { exact: true }).first().click();

  const box = page.locator(".song-create__textarea").first();
  const original = "warm analogue synths at dusk";
  await box.fill(original);
  await page.getByRole("switch", { name: "Instrumental" }).first().click();

  const enhance = page.locator(".song-create__enhance-btn").first();
  await expect(enhance).toBeVisible();
  // No `directions` ⇒ no popup semantics at all, not merely a closed dialog.
  await expect(enhance).not.toHaveAttribute("aria-haspopup", "dialog");

  await enhance.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("What would you like to enhance?")).toHaveCount(0);

  // …and it really ran: the mock awaits ~900ms, then replaces the text.
  await expect(enhance).toBeDisabled();
  await expect.poll(async () => box.inputValue(), { timeout: 15000 }).not.toBe(original);
});

test("Toggling Instrumental never edits the box; only the Lyrics fill hides", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.getByText("Custom", { exact: true }).first().click();

  const box = page.locator(".song-create__textarea").first();
  const original = "Verse one, the city lights are low";
  await box.fill(original);

  const lyricsFill = page.getByRole("button", { name: "Lyrics", exact: true });
  const ideaFill = page.getByRole("button", { name: "Idea", exact: true });
  await expect(lyricsFill).toBeVisible();

  // ON: text untouched; Lyrics gone; Idea and Enhance both stay.
  await page.getByRole("switch", { name: "Instrumental" }).first().click();
  await expect(box).toHaveValue(original);
  await expect(lyricsFill).toHaveCount(0);
  await expect(ideaFill).toBeVisible();
  await expect(page.locator(".song-create__enhance-btn")).toBeVisible();

  // The placeholder still swaps — it is simply not visible behind text.
  await expect(box).toHaveAttribute("placeholder", /No lyrics needed - AI will create/);
  await expect(box).toHaveAttribute("placeholder", /Describe the mood or vibe/);

  // OFF: still untouched, and Lyrics comes back.
  await page.getByRole("switch", { name: "Instrumental" }).first().click();
  await expect(box).toHaveValue(original);
  await expect(lyricsFill).toBeVisible();
});

test("Custom's box is labelled LYRICS / IDEA, matching what it accepts", async ({ page }) => {
  // It read just "LYRICS" until 2026-08-25, which under-described a box that
  // also takes a style/scene brief and has an `Idea` fill sitting inside it.
  // The spec (§3) and this component's own comments had said DP calls it
  // "LYRICS / IDEA" the whole time — the label was the piece that never caught up.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.getByText("Custom", { exact: true }).first().click();

  const label = page
    .locator(".song-create__label")
    .filter({ hasText: /LYRICS/ })
    .first();
  await expect(label).toHaveText("LYRICS / IDEA");
  // Both fills live under it — and they SHARE the pill class, which is why the
  // label has to name both rather than just the one the field is called after.
  await expect(page.locator(".song-create__idea-btn")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Idea", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lyrics", exact: true })).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// e739c4e — /mv/thinking must not double-start the storyboard job under
// React Strict Mode (found while capturing the S2 mv-creation storyboard spec)
// ════════════════════════════════════════════════════════════════════════════
// `StoryboardGenerationScreen` used to call `startStoryboard()` from a bare
// mount effect. `next dev`'s React Strict Mode deliberately invokes every
// mount effect twice, so it fired TWO separate storyboard jobs:
//   - `startStoryboard` charges credits (GL-01), so the account was charged
//     twice for one storyboard.
//   - Each job gets its own History row (`upsertGenerating` keyed by job id).
//     The FIRST job's poll is silently cancelled the instant the second job's
//     `track()` call replaces `MvFlowProvider`'s shared `cancelPoll.current`,
//     with no `markFailed`/`markCompleted` on the way out — so the first row
//     is stuck reading "Generating..." forever.
// Fixed with a `started` useRef guard, the same pattern `GenerationView.tsx`
// already carries for `/mv/creating` and `/song/creating` (this screen split
// off from `GenerationView` in slice 3h and the guard did not come along).
//
// Mutation-tested 2026-08-27 (both directions, against a fresh `npm run build`
// each time — `next start` reads its manifest once at boot, so testing against
// a stale build would not have exercised the mutated source):
//   - RED: with `started.current` removed from StoryboardGenerationScreen's
//     mount-effect guard, this test failed on both assertions — the balance
//     dropped by 2x the advertised script price, and History gained 2 new
//     rows (one of them stuck "Generating...") for a single storyboard start.
//   - GREEN: with the guard restored, both assertions pass.
// NOTE ON WHAT THIS DOES *NOT* GUARD. This suite boots `next start -p 3100`
// (playwright.config.ts) — the PRODUCTION build, where React elides Strict
// Mode's double-invoked mount effect entirely. So this test cannot observe the
// e739c4e double-start regression: it passes with or without the `started` ref.
// Verified by mutation, 2026-08-27. What it does assert, and usefully, is the
// production invariant — one start, one charge, one new History row.
// The real guard for the double-start lives where the mechanism exists, in
// React's dev build: src/components/mv/StoryboardGenerationScreen.test.tsx.
test("AC-MV-06/19: one storyboard start charges once and adds exactly one History row", async ({
  page,
}) => {
  test.slow(); // a full mock generation
  await login(page);

  // Count History's starting rows BEFORE funding/composing — a full page load
  // (`page.goto`) resets the in-memory balance and compose state (see
  // `fundAccount`'s own warning above), so this has to happen first, not as a
  // client-side hop later. `HISTORY_SAMPLES` is a static seed merged in
  // alongside the live (in-memory) rows, so this is never actually 0 — but the
  // very first navigation to any route in `next dev` can take a moment to
  // compile, so wait for the count to settle rather than reading it the
  // instant `goto` resolves (an early read undercounts and every assertion
  // below it becomes a false failure, not a sign of the bug).
  await page.goto("/history");
  const rowsBefore = await stableHistoryCardCount(page);

  await page.locator('.sidebar__nav-item[href="/mv/room"]').click();
  await page.waitForURL("**/mv/room");
  await fundAccount(page);
  await composeMv(page);

  const before = await balance(page);
  await page.getByRole("button", { name: "Create Music Video" }).click();
  const scriptPrice = await shownCost(page, ".mv-mode-card__tag--credit");
  await page.getByText("Create Storyboard First").click();
  await page.waitForURL("**/mv/storyboard");

  // Exactly one charge for one storyboard, not two.
  expect(
    await balance(page),
    "a Strict-Mode double mount must not double-charge the storyboard (GL-01)",
  ).toBe(before - scriptPrice);

  // Exactly one new History row, not a stuck duplicate.
  await page.locator('.sidebar__nav-item[href="/history"]').click();
  await page.waitForURL("**/history");
  expect(
    await stableHistoryCardCount(page),
    "one storyboard start must add exactly one History row, not a stuck duplicate",
  ).toBe(rowsBefore + 1);
});

// ── Demo/QA state panel (product owner, 2026-08-27) ─────────────────────────
//
// The panel's whole cost model rests on ONE property: it renders nothing until
// `?demo=1` has armed it. If that breaks, a `position: fixed` card lands in all
// 115 `visual-baseline.spec.ts` screenshots and in every `a11y.spec.ts` sweep —
// and re-recording those baselines would ACCEPT whatever else had changed on 17
// routes at the same time (the A4 lesson). So the default-hidden state is
// asserted here rather than trusted.

const DEMO_PANEL = '[aria-label="Demo state panel"]';
const DEMO_HANDLE = 'button:text-is("DEMO")';

test("demo panel: invisible by default on every kind of route, and writes nothing", async ({
  page,
}) => {
  await login(page);
  // One migrated route, the landing page (which branches its layout in JS), and
  // /share (which AppShell renders bare through an early return).
  for (const route of ["/history", "/", "/share"]) {
    await page.goto(route);
    await expect(page.locator(DEMO_PANEL)).toHaveCount(0);
    await expect(page.locator(DEMO_HANDLE)).toHaveCount(0);
    // Not merely hidden — nothing is persisted either, so an un-armed session
    // cannot leave a flag behind for the next one.
    expect(await page.evaluate(() => localStorage.getItem("muse_demo"))).toBeNull();
  }
});

test("demo panel: ?demo=1 arms it collapsed, it survives navigation, [x] clears the flags", async ({
  page,
}) => {
  await login(page);

  // Arms COLLAPSED — expanded, the card covers the sidebar's nav links, and QA
  // has to be able to navigate while driving these states.
  await page.goto("/history?demo=1");
  await expect(page.locator(DEMO_HANDLE)).toBeVisible();
  await expect(page.locator(DEMO_PANEL)).toHaveCount(0);

  // `?demo=1` is the ENABLER, not the display condition: the armed state lives
  // in localStorage, which is why it survives a navigation that drops the query.
  await page.goto("/profile");
  await expect(page.locator(DEMO_HANDLE)).toBeVisible();
  expect(page.url()).not.toContain("demo=1");

  await page.locator(DEMO_HANDLE).click();
  const panel = page.locator(DEMO_PANEL);
  await expect(panel).toBeVisible();

  // The reason picker is conditional on the reject flag, and carries exactly the
  // seven reasons the product owner supplied — no more, no fewer.
  await expect(panel.locator("select")).toHaveCount(0);
  await panel.getByRole("switch", { name: /Publish review REJECTED/ }).click();
  const reasons = panel.locator("select").first();
  await expect(reasons).toBeVisible();
  await expect(reasons.locator("option")).toHaveCount(7);
  await expect(reasons.locator("option").first()).toHaveText("Platform Policy Violation");

  // [x] must clear the flags as well as hide, or a fake state stays on screen
  // with no visible control left to turn it off.
  await panel.getByRole("button", { name: "Close demo panel" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(DEMO_HANDLE)).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("muse_demo") ?? "{}"));
  expect(stored.enabled).toBe(false);
  expect(Object.values(stored.flags ?? {}).some(Boolean)).toBe(false);

  // Dismissal is permanent across a reload; re-arming is `?demo=1` again.
  await page.goto("/profile");
  await expect(page.locator(DEMO_HANDLE)).toHaveCount(0);
  await page.goto("/profile?demo=1");
  await expect(page.locator(DEMO_HANDLE)).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// 2026-09-01 — /watch's vertical swipe feed (A26's other half)
// ════════════════════════════════════════════════════════════════════════════

test("2026-09-01: /watch swipes vertically to the next MV and syncs the URL", async ({ page }) => {
  // ── WHY THIS TEST EXISTS ───────────────────────────────────────────────────
  // The vertical swipe-to-next/prev gesture shipped 2026-08-20/21 with roughly
  // 150 lines of implementation — and ZERO test coverage. On 2026-09-01 the
  // product owner asked for it to be deleted as "unsupported on web", because
  // `DESIGNER-TODO` A26 still recorded it as missing. It only survived because
  // someone read the source before deleting it.
  //
  // That is the coverage gap this closes: a feature no test mentions is a
  // feature the next cleanup pass removes for free. `AC-EXP-11` / `EXP-P4-S4`.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/watch");

  const stage = page.locator(".mv-player__stage");
  await expect(stage).toBeVisible();

  // The 3-slot rotating buffer is the implementation's distinctive shape: the
  // previous / current / next MV are all mounted, and roles rotate on commit
  // rather than the videos being remounted.
  await expect(page.locator(".mv-player__preview-slot")).toHaveCount(3);

  const before = new URL(page.url()).searchParams.get("id");

  // Drag UP well past `SWIPE_THRESHOLD_RATIO` (80/693 of stage height) to
  // commit to the NEXT item. Stepped moves, not one jump: the handler tracks
  // pointermove deltas, and a single large move can be coalesced.
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2;
  const startY = box.y + box.height * 0.75;
  await page.mouse.move(cx, startY);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) {
    await page.mouse.move(cx, startY - (box.height * 0.45 * i) / 6);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();

  // `SWIPE_COMMIT_MS` is 280ms; wait for the URL to actually change rather than
  // sleeping past it, so a slower machine does not flake this.
  await expect
    .poll(() => new URL(page.url()).searchParams.get("id"), { timeout: 5000 })
    .not.toBe(before);

  // It is a `router.replace` into the same screen, not a navigation away.
  await expect(page.locator(".mv-player__stage")).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/\/watch$/);
});

// ─────────────────────────────────────────────────────────────────────────────
// 2026-09-01 — three product-owner decisions taken at the S8 / S9 spec review.
// Each was a state nothing on the surface could reach or prove before, which is
// exactly the shape that gets deleted by the next cleanup pass for free.
// ─────────────────────────────────────────────────────────────────────────────

test("2026-09-01: a /song/play deep link MARKS its row", async ({ page }) => {
  // Product owner: a shared song link used to land the recipient on the plain
  // browse list with NOTHING indicating which song the link had named — the
  // player bar only opens once playback starts. So: mark the row.
  //
  // ── THE "DO NOT AUTO-PLAY" HALF IS WITHDRAWN (product owner, 2026-09-09) ──
  // This test used to assert both halves, and the second half was FLAKY — 3
  // fails / 1 pass over four single-worker runs, at HEAD too. The reason is
  // worth keeping, because it is not a timing nit: two decisions contradicted
  // each other and the code implemented the older one.
  //   · 2026-08-13 — `SongDetailView`'s `skipFirstAutoplayRef` is
  //     `useRef(!requestedSong)`, i.e. an explicit `?id=` deep link is DESIGNED
  //     to autoplay ("a real request for that song, not just browsing").
  //   · 2026-09-01 — "mark the row, but do not auto-play".
  // The code never stopped autoplaying, so "nothing is playing" only held when
  // Chromium REFUSED the unmuted `play()` — and `paused` flips to false
  // synchronously when `play()` is called, before the rejection lands, so the
  // assertion was reading inside that window. It was measuring browser policy,
  // not product behaviour (the same trap as `watch-autoplay-sound.spec.ts`).
  // The product owner resolved it on 2026-09-09 in favour of 2026-08-13: a deep
  // link DOES autoplay. The clause is withdrawn — see `specs/CHANGELOG-SPEC.md`
  // — so the marker is the whole assertion now, and nothing here may depend on
  // whether this browser happens to allow autoplay.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/play?id=sp-pop-anthem");

  const rows = page.locator(".song-detail__list-item .top-song");
  await expect(rows.first()).toBeVisible();

  // Exactly one row carries the marker, and it is the one the id named.
  const marked = page.locator(".song-detail__list-item .top-song--selected");
  await expect(marked).toHaveCount(1);
  await expect(marked).toContainText("Pop Anthem");

  // The marker must name the song the LINK did, not just "some row is marked" —
  // that is the whole defect this guards, and it is browser-policy independent.
  await expect(marked).toHaveCount(1);
  const others = page.locator(".song-detail__list-item .top-song:not(.top-song--selected)");
  expect(await others.count(), "only the linked row may be marked").toBeGreaterThan(0);
});

test("2026-09-01: feedEmpty gives every feed surface an empty state", async ({ page }) => {
  // Product owner: `/creator` had an empty state and the three Home rails and
  // `/explore/songs`' list had none at all — the seed arrays are never empty,
  // so the day a real feed returns zero items those surfaces would have
  // rendered a heading over blank space (TBD-EXP-06). `feedEmpty` is the only
  // way to reach the state, so it is also the only way to test it.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });

  await page.goto("/?demo=1");
  await page.evaluate(() =>
    localStorage.setItem(
      "muse_demo",
      JSON.stringify({ enabled: true, flags: { feedEmpty: true } }),
    ),
  );

  // All three Home rails, and their headings SURVIVE — only the rows go.
  await page.goto("/");
  await expect(page.locator(".new-mvs .feed-empty")).toBeVisible();
  await expect(page.locator(".top-picks .feed-empty")).toBeVisible();
  await expect(page.locator(".new-songs .feed-empty")).toBeVisible();
  await expect(page.locator(".new-mvs .section-header")).toBeVisible();
  await expect(page.locator(".new-mvs__item")).toHaveCount(0);

  // Both explore catalogs.
  await page.goto("/explore/mvs");
  await expect(page.locator(".feed-empty")).toBeVisible();
  await expect(page.locator('a[href*="/watch?id="]')).toHaveCount(0);

  await page.goto("/explore/songs");
  await expect(page.locator(".song-detail__list .feed-empty")).toBeVisible();
  await expect(page.locator(".song-detail__list-item")).toHaveCount(0);
  // The tab bar stays — the switch empties the LIST, not the screen.
  await expect(page.locator(".song-detail-page__list-heading .tabs__tab")).toHaveCount(10);

  // With the flag OFF every one of them is populated again. Without this half
  // the test would still pass against a component that renders the empty block
  // unconditionally.
  await page.evaluate(() => localStorage.removeItem("muse_demo"));
  await page.goto("/");
  await expect(page.locator(".new-mvs .feed-empty")).toHaveCount(0);
  await expect(page.locator(".new-mvs__item").first()).toBeVisible();
});

test("2026-09-01: /share's Create pill is neutral and goes home", async ({ page }) => {
  // Product owner: the pill used to read "Create MV" / "Create Song" by media
  // kind while BOTH went to the home page (2026-08-24 — the recipient has no
  // account, so a creation flow skips the product). The label named a flow it
  // never opened, which reads as a broken link. Asserts the label AND the
  // destination, on both media kinds, since the mismatch is the whole point.
  for (const id of ["mv-cinematic-dark", "sp-pop-anthem"]) {
    await page.goto(`/share?id=${id}`);
    const pill = page.locator(".share-page__pill--gradient-mv, .share-page__pill--gradient-song");
    await expect(pill).toHaveCount(1);
    await expect(pill).toContainText("Try YouCam Muse");
    await expect(pill).not.toContainText("Create");
    await expect(pill).toHaveAttribute("href", /\/$/);
  }
});

test("2026-09-02: the footer's Studio links navigate, and keep the locale prefix", async ({
  page,
}) => {
  // Product owner, 2026-09-02: Studio's two entries were the only footer links
  // whose destination was a ROUTING question rather than a missing URL — both
  // targets already existed, nobody had decided they were the targets.
  //
  // The locale half is the one no manual check would catch. DP writes its
  // footer as `<a href="/…">`; copied across, that drops the prefix and the
  // NEXT_LOCALE cookie still lands you on the right page — so it looks
  // perfect in English and is broken in the other eight locales. Asserting the
  // prefixed tree is what makes this a real guard rather than a smoke test.
  await page.goto("/");
  const studio = page.locator(".footer__column", { hasText: "Studio" });
  await expect(studio.getByRole("link", { name: "Music Video Creator" })).toHaveAttribute(
    "href",
    "/mv/room",
  );
  await expect(studio.getByRole("link", { name: "Song Composer" })).toHaveAttribute(
    "href",
    "/song/create",
  );

  await page.goto("/jpn");
  const jpn = page.locator(".footer__column", { hasText: "Studio" });
  await expect(jpn.getByRole("link", { name: "Music Video Creator" })).toHaveAttribute(
    "href",
    "/jpn/mv/room",
  );

  // And they really arrive — a guest reaches the compose screen with no
  // sign-in wall, per AC-AUTH-08.
  await page.goto("/");
  await studio.getByRole("link", { name: "Song Composer" }).click();
  await expect(page).toHaveURL(/\/song\/create$/);

  // FAQ is internal and locale-aware. RD supplied the two external legal URLs
  // and confirmed that BOTH query parameters are required by the forwarder.
  await page.goto("/");
  await expect(page.locator('.footer__link:text-is("FAQ")')).toHaveAttribute("href", "/faq");
  await expect(page.locator('.footer__link:text-is("Terms of Service")')).toHaveAttribute(
    "href",
    "https://www.perfectcorp.com/prog/ap/beauty-circle/forward.jsp?locale=eu_US&type=terms",
  );
  await expect(page.locator('.footer__link:text-is("Privacy Policy")')).toHaveAttribute(
    "href",
    "https://www.perfectcorp.com/prog/ap/beauty-circle/forward.jsp?locale=eu_US&type=privacy-policy",
  );
});

test("2026-09-02: the avatar crop dialog opens ON TOP of the Edit Profile modal", async ({
  page,
}) => {
  // It shipped underneath it. `.face-picker-overlay` is `z-index: 1200` in the
  // gated designer CSS — correct while the picker only opened from /mv/room's
  // page body — and /profile opens it from inside a `z-[1300]` dialog. The
  // crop UI rendered behind an opaque modal, so picking a file looked like
  // nothing happened. The DOM was fine throughout (the circle really was
  // 192x192), which is why a DOM-only check reported it working.
  //
  // Mutation: drop the `.face-picker-overlay { z-index: 1400 }` rule from
  // designer-overrides.css and the elementFromPoint assertion goes red.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.goto("/profile");
  await page.locator('button[aria-label="Edit Profile"]').click();
  await page.waitForSelector('[role="dialog"][aria-label="Edit Profile"]');

  await page.setInputFiles(
    '[role="dialog"][aria-label="Edit Profile"] input[type="file"]',
    // A 4:3 source, not a square one: the crop frame's aspect-ratio bug (fixed
    // 2026-09-02) is invisible on a square image, which is how it survived
    // from 2026-08-14.
    {
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAD5tBviAAAAJUlEQVRoge3BMQEAAADCoPVP" +
          "bQwfoAAAAAAAAAAAAAAAAAAAAHgbTGAAAY6l8lgAAAAASUVORK5CYII=",
        "base64",
      ),
    },
  );

  const picker = page.locator(".face-picker");
  await expect(picker).toBeVisible();
  // Settle: the overlay fades in over 300ms and toBeVisible() is true at
  // opacity 0, so a hit-test taken straight after it describes nothing.
  await expect
    .poll(async () =>
      page.evaluate(
        () => getComputedStyle(document.querySelector(".face-picker-overlay")!).opacity,
      ),
    )
    .toBe("1");

  // The real assertion: what is actually on top at the crop dialog's own centre.
  const hit = await page.evaluate(() => {
    const r = document.querySelector(".face-picker")!.getBoundingClientRect();
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + 40)!;
    return { cls: el.className.toString(), inPicker: !!el.closest(".face-picker") };
  });
  expect(hit.inPicker, `crop dialog is covered — topmost element was "${hit.cls}"`).toBe(true);

  // And it commits: the CTA closes the picker and leaves the Edit dialog open,
  // so Save/Cancel still own whether the new avatar is kept.
  await page.locator(".face-picker__confirm").click();
  await expect(page.locator(".face-picker-overlay")).toHaveCount(0);
  await expect(page.locator('[role="dialog"][aria-label="Edit Profile"]')).toBeVisible();
});

// ════════════════════════════════════════════════════════════════════════════
// YMW260903P0005 — clicking a lyric jumps to that timestamp
//
// Two halves, and they fail differently, so both are asserted:
//   · the CONTROL — a lyric line is a real button that seeks. This is what the
//     bug reported missing on `/song/result` and `/song/play`.
//   · the DATA — the vendored `Neon Static` sample's timing is REAL (its own
//     LRC, played against its own mp3). If that ever stops resolving,
//     `timedLyrics()` silently degrades to the even-spread estimate and the
//     click still "works", just against invented times. That is the failure
//     mode worth a test, because nothing about it looks broken on screen.
// ════════════════════════════════════════════════════════════════════════════

/** Its own audio, and the first/last cue from `NEON_STATIC_LRC`. */
const NEON_STATIC_AUDIO = "Neon%20Static.mp3";
const NEON_FIRST_CUE = 14.94;
const NEON_LAST_CUE = 114.46;

/** `<audio>`'s real duration, once metadata has landed. */
function audioDuration(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const a = document.querySelector("audio")!;
        if (a.duration > 0) return resolve(a.duration);
        a.addEventListener("loadedmetadata", () => resolve(a.duration), { once: true });
      }),
  );
}

const currentTime = (page: Page) =>
  page.evaluate(() => document.querySelector("audio")!.currentTime);

test("YMW260903P0005: a lyric line on /song/result seeks to its own timestamp", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  // The community cold-resolve path, so this needs no flow state (drop 2).
  await page.goto("/song/result?id=sp-neon-static&from=song-detail");

  const lines = page.locator("button.song-result__lyrics-inline-line");
  // A BUTTON, not a `<p onClick>`: the tag IS the assertion, because the
  // markup and every pixel are deliberately unchanged by this fix, so only the
  // a11y contract can prove the affordance exists (same reasoning as TODO#5's
  // seek-bar sweep).
  await expect(lines.first()).toBeVisible();
  const count = await lines.count();
  expect(count, "no seekable lyric lines").toBeGreaterThan(5);
  await audioDuration(page);

  const target = count - 1; // the last cue: furthest from wherever playback is
  const label = (await lines.nth(target).innerText()).trim();
  await lines.nth(target).click();
  // Generous window: playback is running, so the read is "the cue plus however
  // long the round-trip took", never the cue exactly.
  const seeked = await currentTime(page);
  expect(seeked).toBeGreaterThan(NEON_LAST_CUE - 1);
  expect(seeked).toBeLessThan(NEON_LAST_CUE + 5);

  // ...and the highlight follows the same cue list, so the two cannot disagree
  // about which line is current.
  await expect(page.locator(".song-result__lyrics-inline-line--active")).toHaveText(label);
});

test("YMW260903P0005: the Lyrics SHEET seeks too, on /song/play", async ({ page }) => {
  // The sheet is the only lyrics surface `/song/play` has (drop 2 deleted the
  // desktop Now Playing column), and it lives inside a phone-only full-screen
  // player — so this is the one assertion that must run at 375.
  await login(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/song/play?id=sp-neon-static");

  await page.getByRole("button", { name: "Show lyrics" }).click();
  const lines = page.locator("button.lyrics-sheet__line");
  await expect(lines.first()).toBeVisible();
  // Settle the sheet before touching it: the overlay fades over 300ms and
  // `toBeVisible()` is true at opacity 0 (the 3g-2 lesson).
  await expect
    .poll(async () =>
      page.evaluate(
        () => getComputedStyle(document.querySelector(".lyrics-sheet-overlay")!).opacity,
      ),
    )
    .toBe("1");
  await audioDuration(page);

  await lines.first().click();
  const seeked = await currentTime(page);
  expect(seeked).toBeGreaterThan(NEON_FIRST_CUE - 1);
  expect(seeked).toBeLessThan(NEON_FIRST_CUE + 5);
});

test("YMW260903P0005: the timed sample plays ITS OWN audio, not a shared demo mp3", async ({
  page,
}) => {
  // Every other song in the catalog is assigned one of two generic demo mp3s
  // (`songAudioUrl`'s alternation). If `Neon Static` were handed one of those,
  // its real cues would land on the wrong beats of the wrong track — the sample
  // would be a WORSE demo than the estimate it replaced, and nothing on screen
  // would look wrong.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/result?id=sp-neon-static&from=song-detail");

  await expect
    .poll(async () => page.evaluate(() => document.querySelector("audio")?.currentSrc ?? ""))
    .toContain(NEON_STATIC_AUDIO);

  // And the cues fit inside the track. A sample whose last cue is past the end
  // of its own audio is unseekable at exactly the line most likely to be tried.
  expect(await audioDuration(page)).toBeGreaterThan(NEON_LAST_CUE);
});

test("YMW260903P0005: a song with NO real timing is still click-to-seek", async ({ page }) => {
  // The deliberate scope call, and the one a future session is most likely to
  // "fix" the wrong way. Only the vendored sample has real per-line timing;
  // every other song's lines are spread evenly across its duration. That
  // estimate ALREADY drives the highlight and always has, so clicking a line
  // seeks to the same estimate the highlight is already asserting — offering
  // the control there is consistent, not a fabrication. Suppressing it would
  // leave the reported bug in place for every song a user actually generates.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/result?id=sp-pop-anthem&from=song-detail");

  const lines = page.locator("button.song-result__lyrics-inline-line");
  await expect(lines.first()).toBeVisible();
  const count = await lines.count();
  const duration = await audioDuration(page);

  const target = count - 1;
  await lines.nth(target).click();
  const seeked = await currentTime(page);
  const expected = (target / count) * duration;
  expect(seeked).toBeGreaterThan(expected - 1);
  expect(seeked).toBeLessThan(expected + 5);
});

test("YMW260903P0005: My Creations -> the result screen carries the real timing", async ({
  page,
}) => {
  // The path the bug was filed against — "the RESULT now supports timestamp".
  // A creation opened from the rail is seeded through `useOpenCreation`, which
  // looks the LRC and the audio up BY TITLE; the community cold-resolve path
  // above goes through `songResultFromCommunity` instead. Two different
  // lookups, so one passing is not evidence about the other.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");

  await page.locator(".song-create__side-item[href*='h-neon-static']").click();
  await page.waitForURL("**/song/result?id=h-neon-static");

  await expect
    .poll(async () => page.evaluate(() => document.querySelector("audio")?.currentSrc ?? ""))
    .toContain(NEON_STATIC_AUDIO);
  await audioDuration(page);

  const lines = page.locator("button.song-result__lyrics-inline-line");
  await expect(lines.first()).toHaveText("Wires hum beneath the floor");
  await lines.first().click();
  const seeked = await currentTime(page);
  expect(seeked).toBeGreaterThan(NEON_FIRST_CUE - 1);
  expect(seeked).toBeLessThan(NEON_FIRST_CUE + 5);
});

test("2026-10-22: the LYRICS / IDEA ( i ) opens its Supported Languages tooltip on hover", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/song/create");
  await page.locator(".song-create__row-header .song-create__info-btn").hover();
  await expect(page.getByRole("tooltip")).toContainText("Supported Languages");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("2026-10-22: songLangUnsupported shows the language error, and it stays while hovered", async ({
  page,
}) => {
  // Product owner: AI Song jobs failed with the backend's "invalid parameter"
  // for unsupported-language lyrics. RD owns the detection; the front end only
  // shows the error, reachable today through this `?demo=1` flag.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  const lyrics = page.getByRole("textbox", { name: "Lyrics" });
  const cta = page.getByRole("button", { name: /Create Song/ });
  const error = page.getByRole("alert").filter({ hasText: "This language isn’t supported yet." });

  // Flag OFF: the front end does not judge the text, any language goes through.
  await page.goto("/song/create");
  await lyrics.fill("Я люблю тебя всем сердцем");
  await cta.click();
  await expect(page).toHaveURL(/\/song\/creating/);

  await page.goto("/song/create?demo=1");
  await page.evaluate(() =>
    localStorage.setItem(
      "muse_demo",
      JSON.stringify({ enabled: true, flags: { songLangUnsupported: true } }),
    ),
  );
  await page.goto("/song/create");
  await lyrics.fill("A plain English lyric");
  await cta.click();
  await expect(error).toBeVisible();
  await expect(page).toHaveURL(/\/song\/create/); // no job started

  // 2026-10-24: the toast must not sit on the Create Song button (it did at
  // desktop widths after the `.popup-toast` restyle, and took its clicks).
  // Measured at 1024x768 because the button only FLOATS when the page has to
  // scroll; at this test's 1440x950 it is inline, well above the toast, and a
  // check here would pass with or without the fix.
  await page.setViewportSize({ width: 1024, height: 768 });
  await cta.click(); // re-measured on every click
  // It slides up 12px on entry — the same as the gap — so measure it settled.
  await error.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined),
  );
  const toastBox = await error.boundingBox();
  const ctaBox = await page.locator(".song-create__cta:visible").boundingBox();
  expect(toastBox && ctaBox, "toast and CTA both rendered").toBeTruthy();
  const overlaps =
    toastBox!.y < ctaBox!.y + ctaBox!.height && ctaBox!.y < toastBox!.y + toastBox!.height;
  expect(overlaps, "toast must not cover the Create Song button").toBe(false);
  await page.setViewportSize({ width: 1440, height: 950 });

  // Hovering the toast holds it past its 4s window; the ( i ) inside shows the list.
  await error.locator(".song-create__info-btn").hover();
  await page.waitForTimeout(4600);
  await expect(error).toBeVisible();
  await expect(error.getByRole("tooltip")).toContainText("Hindi");
  // Leaving restarts the window and it goes.
  await page.mouse.move(0, 0);
  await expect(error).toHaveCount(0, { timeout: 6000 });
  await page.evaluate(() => localStorage.removeItem("muse_demo"));
});

test("YMW261111P0002: Home Trending Music Videos cards show the creator, not a duration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  const subtitles = page.locator(".new-mvs__item .card__byline .card__username");
  await expect(subtitles.first()).toBeVisible();
  // NEW_MVS[0] is "Cinematic Dark" by EchoingDreams (src/lib/mv/community.ts).
  await expect(subtitles.first()).toHaveText("EchoingDreams");
  const texts = await subtitles.allTextContents();
  expect(texts.length).toBeGreaterThan(0);
  for (const t of texts) expect(t).not.toMatch(/\d+-\d+ min/);
});

test("video-agent-home: Dance Video loads its recipe — a Character photo and a Dance Style", async ({
  page,
}) => {
  // Product owner, 2026-11-18 (YCA mockup): Dance Video turns the prompt into
  // "Create a stunning cinematic dance video featuring all the people from
  // + Character performing Dance Style." — each chip opens its picker and is
  // replaced by what was picked; a second click on the pill turns it off.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  const skills = page.getByLabel("AI Shorts skills");
  await skills.getByRole("button", { name: "Creator Shorts" }).click();
  await skills.getByRole("button", { name: "Dance Video" }).click();
  await expect(skills.getByRole("button", { name: "Dance Video" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const prompt = page.locator(".agent-recipe__text");
  await expect(prompt).toContainText(
    "Create a stunning cinematic dance video featuring all the people from",
  );

  await prompt.getByRole("button", { name: "Dance Style" }).click();
  const sheet = page.getByRole("dialog", { name: "Dance Style" });
  await sheet.getByRole("button", { name: "Hip-hop" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(prompt).toContainText("performing Hip-hop");

  // A style of the user's own: typed under the pills, and back in the field
  // when the sheet re-opens on it.
  await prompt.getByRole("button", { name: "Hip-hop" }).click();
  await sheet.getByRole("textbox", { name: "Your own dance style" }).fill("Tutting");
  await sheet.getByRole("textbox", { name: "Your own dance style" }).press("Enter");
  await expect(sheet).toHaveCount(0);
  await expect(prompt).toContainText("performing Tutting");
  await prompt.getByRole("button", { name: "Tutting" }).click();
  await expect(sheet.getByRole("textbox", { name: "Your own dance style" })).toHaveValue("Tutting");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  await prompt.getByRole("button", { name: "Character" }).click();
  await page.locator(".agent-picker").getByRole("button", { name: "Photo 1", exact: true }).click();
  await expect(prompt).toContainText("@Character 1");
  await expect(page.getByRole("button", { name: "Remove Character" })).toBeVisible();

  await skills.getByRole("button", { name: "Dance Video" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Describe the video you want to make" }),
  ).toBeVisible();
});

test("video-agent-home: Dance Video's Create opens the Agent's dance script — dancers and style, never a product", async ({
  page,
}) => {
  // Product owner, 2026-11-18: the Dance recipe used to fall into the free-
  // prompt chat, which asks about product videos. It has its own script now,
  // carrying the recipe's character photo and dance style.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  const skills = page.getByLabel("AI Shorts skills");
  await skills.getByRole("button", { name: "Creator Shorts" }).click();
  await skills.getByRole("button", { name: "Dance Video" }).click();
  const prompt = page.locator(".agent-recipe__text");
  await prompt.getByRole("button", { name: "Dance Style" }).click();
  await page
    .getByRole("dialog", { name: "Dance Style" })
    .getByRole("button", { name: "Hip-hop" })
    .click();
  await page
    .locator(".agent-composer")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page).toHaveURL(/\/agent\?flow=dance&character=0&style=Hip-hop$/);

  // No character yet: the Agent asks for the dancers, then the settings.
  await expect(page.getByText("send me a photo of", { exact: false })).toBeVisible();
  await expect(page.getByText("the people who'll dance")).toBeVisible();
  await expect(page.getByText(/product/i)).toHaveCount(0);
});

test("video-agent-home: UGC Talking Review → Product URL → Create opens the Agent on its first question", async ({
  page,
}) => {
  // The launcher half of handoff §1.2 / §5.0 end to end: the recipe takes the
  // demo URL, Create carries `product=url` to `/agent`, and the chat reaches
  // the Ratio / Duration / Resolution card. Next stays disabled until a row is
  // picked — a tap only SELECTS (2026-10-08 rule), Next is what sends.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  // AI Shorts is what Home opens on: no pill to press (layout A, 2026-12-03).
  await page.getByRole("button", { name: "Marketing Shorts" }).click();
  await page.getByRole("button", { name: "UGC Talking Review" }).click();
  await page.getByRole("button", { name: "Product URL", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Product URL" })
    .getByRole("button", { name: "Send" })
    .click();
  await expect(page.getByRole("button", { name: "www.anthropologie.com" })).toBeVisible();
  await page
    .locator(".agent-composer")
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expect(page).toHaveURL(/\/agent\?flow=ugc&product=url/);

  await expect(page.getByRole("group", { name: "Which aspect ratio?" })).toBeVisible({
    timeout: 15_000,
  });
  const next = page.getByRole("button", { name: "Next" });
  await expect(next).toBeDisabled();
  await page.getByRole("button", { name: /^9:16/ }).click();
  await expect(next).toBeEnabled();
});

test("video-agent-home: the Agent's message box — a typed message gets a canned reply, and the script carries on", async ({
  page,
}) => {
  // Product owner, 2026-10-30: typing is live. Send waits for the script to be
  // listening (here: the first survey card); the reply points back at it.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/agent?flow=ugc&product=url");
  await expect(page.getByRole("group", { name: "Which aspect ratio?" })).toBeVisible({
    timeout: 15_000,
  });

  const field = page.getByRole("textbox", { name: "Message" });
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toBeDisabled();
  await field.fill("Can you make it more playful?");
  await send.click();
  await expect(field).toHaveValue("");
  await expect(page.locator(".agent-msg--user").last()).toHaveText("Can you make it more playful?");
  await expect(page.locator(".agent-msg--agent").last()).toContainText(
    "pick an option in the card below",
    {
      timeout: 10_000,
    },
  );
  await expect(page.getByRole("group", { name: "Which aspect ratio?" })).toBeVisible();
});

test("video-agent-home: on phones a survey with its own text field covers the message box", async ({
  page,
}) => {
  // Product owner, 2026-10-30: one text field on screen at a time.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/agent?flow=ugc&product=url");
  const field = page.getByRole("textbox", { name: "Message" });
  const next = page.getByRole("button", { name: "Next" });

  // Fixed choices only: the message box stays.
  for (const q of ["Which aspect ratio?", "How long should it be?", "Which resolution?"]) {
    const card = page.getByRole("group", { name: q });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(field).toBeVisible();
    await card.locator(".agent-survey__op").first().click();
    await next.click();
  }
  const model = page.getByRole("group", { name: "How should we add your model?" });
  await expect(model).toBeVisible({ timeout: 15_000 });
  await model.getByRole("button", { name: /Generate one with AI/ }).click();
  await next.click();

  // "Something else…" — the card's own field is the only one on screen.
  const style = page.getByRole("group", { name: "Which video style?" });
  await expect(style).toBeVisible({ timeout: 20_000 });
  await expect(style.getByPlaceholder("Something else…")).toBeVisible();
  await expect(field).toBeHidden();
});

test("video-agent-home: a Song inspiration cover's ▶ plays the song in Home's preview bar without applying it", async ({
  page,
}) => {
  // Product owner, 2026-11-02: hear it before choosing. Top Picks owns the bar
  // (`songPreviewBus`); the prompt is left alone.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Song", exact: true })
    .click();
  const play = page.locator(".hero-banner-v3--square button.hero-banner-v3__play").nth(5);
  const label = (await play.getAttribute("aria-label"))!;
  const song = label.replace(/^Play “|”$/g, "");
  await play.click();
  await expect(page.locator(".song-bar")).toContainText(song);
  await expect(page.locator(".agent-song__input")).toHaveValue("");
  // While it plays the ▶ is a ⏸, and once the pointer leaves only that stays
  // up — the click's focus must not hold "Use Template" open.
  await expect(play).toHaveAttribute("aria-label", `Pause “${song}”`);
  await page.mouse.move(0, 0);
  const card = play.locator("xpath=..");
  await expect(card.locator(".hover-cta")).toHaveCSS("opacity", "0");
  await expect(play).toHaveCSS("opacity", "1");
});

test("video-agent-home: a typed prompt goes to Home's Generic Agent, which hands it to the Shorts Agent, which asks what kind of video", async ({
  page,
}) => {
  // Product owner, 2026-10-30 (Figma 5594:201121): the send is the arrow
  // alone ("Create" stays its name). Since 2026-12-29 (home PRD §4) a prompt
  // with no type chip stays on Home: the Generic Agent reads it, offers the
  // three types when it cannot tell, and Confirm on its card opens the agent.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/?nohint");
  const card = page.locator(".agent-composer__card");
  const send = card.getByRole("button", { name: "Create", exact: true });
  await expect(send).toHaveText("");
  await expect(send).toBeDisabled();
  await card.locator(".agent-composer__input").fill("My cat chasing snowflakes on the balcony");
  await send.click();
  await expect(page).not.toHaveURL(/\/agent/);
  await page.getByRole("button", { name: "Short video", exact: true }).click();
  const assign = page.getByRole("region", { name: "Assign to Shorts Agent" });
  await expect(assign).toBeVisible();
  await assign.getByRole("button", { name: "Confirm" }).click();
  await expect(page).toHaveURL(/\/agent\?flow=prompt/);
  await expect(page.locator(".agent-msg--user").first()).toHaveText(
    "My cat chasing snowflakes on the balcony",
  );
  // It asks what kind of video, not which skill: three directions, then a
  // pen row for the user's own.
  const pick = page.getByRole("group", { name: "What kind of video do you want to make?" });
  await expect(pick).toBeVisible({ timeout: 15_000 });
  await expect(pick.locator(".agent-survey__op b")).toHaveText([
    "Product review",
    "Product showcase",
    "Cinematic brand film",
  ]);
  await pick.getByPlaceholder("Describe another kind of video…").fill("A recipe tutorial");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".agent-msg--user").last()).toHaveText("A recipe tutorial");
  await expect(page.locator(".agent-msg--agent").last()).toContainText(
    "Got it! I’ll start it as a product video.",
    {
      timeout: 10_000,
    },
  );
});

test("video-agent-home: History lists AI Shorts runs in All and in their own tab, and a run reopens its Agent chat", async ({
  page,
}) => {
  // Product owner, 2026-10-30. /shorts' Recent "See all" (was "View all in
  // History", renamed 2026-12-29) lands on the
  // AI Shorts tab (`?tab=shorts`); MV / Song tabs do not list the runs.
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");
  const shorts = page
    .locator(".history-card")
    .filter({ has: page.locator(".history-card__cover--shorts") });
  await expect(shorts).toHaveCount(2);
  await expect(page.locator(".history-card").first()).toContainText("Pet Diary · First snow");

  await page.getByRole("button", { name: "Music Videos", exact: true }).click();
  await expect(shorts).toHaveCount(0);
  await page.getByRole("button", { name: "AI Shorts", exact: true }).click();
  await expect(page.locator(".history-card")).toHaveCount(2);

  await page.goto("/shorts");
  await page.locator(".shorts-recent").getByRole("link", { name: "See all", exact: true }).click();
  await expect(page).toHaveURL(/\/history\?tab=shorts/);
  await expect(page.locator(".history-card")).toHaveCount(2);
  await page.getByRole("link", { name: "Handbag Showcase · Luxury ad" }).first().click();
  await expect(page).toHaveURL(/\/agent\?flow=bag/);
});

test("YMW261112P0005: Content Notice has one wording for every removal, with the approved reason copy", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/history");

  const cases = [
    {
      title: "Love Melody",
      detail:
        "This content contained repetitive spam, fake engagement signals, or deceptive titles and thumbnails that misrepresent the actual content.",
    },
    {
      title: "Velvet Skyline",
      detail:
        "This content contained copyrighted music, video footage, or artwork used without authorization from the rights holder.",
    },
  ];
  for (const c of cases) {
    const row = page.locator(".history-card").filter({ hasText: c.title }).first();
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Options" }).click();
    // One menu portal per row stays mounted (inert) — target the OPEN one.
    await page
      .locator(".history-card__menu--visible")
      .getByRole("menuitem", { name: /Removed from community/ })
      .click();
    const notice = page.getByRole("dialog", { name: "Content Notice" });
    await expect(notice).toBeVisible();
    await expect(notice.getByText("This content violated our content policy.")).toBeVisible();
    await expect(
      notice.getByText(/A reviewer removed this content after a community report/),
    ).toHaveCount(0);
    await expect(notice.getByText(/permanently removed/)).toHaveCount(0);
    await expect(notice.getByText(c.detail)).toBeVisible();
    await notice.getByRole("button", { name: "Got It" }).click();
    await expect(notice).toHaveCount(0);
  }
});

test("video-agent-home: the Sidebar's AI Shorts opens /shorts — composer without tabs, Recent, the whole catalogue", async ({
  page,
}) => {
  // Product owner, 2026-10-29: an AI Shorts landing page, kept apart from
  // Home by role — no mode tabs, a Recent row into History, and every category
  // laid out as a section under a sticky bar that follows the scroll.
  await page.addInitScript(() => localStorage.setItem("muse_auth", "1"));
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await expect(page.locator(".shorts-tpl").getByRole("link", { name: "See all" })).toHaveAttribute(
    "href",
    "/shorts",
  );
  await page
    .getByRole("navigation", { name: "Primary" })
    .getByRole("link", { name: "AI Shorts" })
    .click();
  await expect(page).toHaveURL(/\/shorts$/);
  await expect(page.getByRole("heading", { level: 1, name: "AI Shorts Agent" })).toBeVisible();
  await expect(
    page
      .locator(".agent-composer__skills")
      .getByRole("button", { name: "Music Video", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".shorts-recent__item")).toHaveCount(2);
  await expect(
    page.locator(".shorts-recent").getByRole("link", { name: "See all", exact: true }),
  ).toHaveAttribute("href", "/history?tab=shorts");
  await expect(page.locator(".shorts-cat__sec")).toHaveCount(11);

  // CEO feedback, 2026-11-16: the two groups show in the chip row — a
  // CREATOR and a MARKETER label, each a jump to its group — and once in the
  // content as a heading above the group's first category.
  const nav = page.getByRole("navigation", { name: "Skill categories" });
  // Only MARKETER gets a content heading; CREATOR's would repeat the label
  // right above it in the chip row.
  await expect(page.locator(".shorts-cat__group-hd")).toHaveText(["Marketer"]);
  await expect(nav.locator(".shorts-cat__nav-group--on")).toHaveText("Creator");

  await nav.getByRole("button", { name: "Sale Event" }).click();
  await expect(nav.getByRole("button", { name: "Sale Event" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(page.getByRole("heading", { name: "Sale Event" })).toBeInViewport();
  await expect(nav.locator(".shorts-cat__nav-group--on")).toHaveText("Marketer");

  await nav.getByRole("button", { name: "Creator" }).click();
  await expect(nav.getByRole("button", { name: "Drama" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { name: "Drama" })).toBeInViewport();
  await page.getByRole("button", { name: "Pet Diary", exact: true }).click();
  await expect(page).toHaveURL(/\/agent\?flow=pet/);
  await expect(
    page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "AI Shorts" }),
  ).toHaveAttribute("aria-current", "page");
});

test("video-agent-home: a click anywhere on an MV inspiration card previews it, Use this Template applies it, and phones show no CTA", async ({
  page,
}) => {
  // Product owner, 2026-11-02 (it applied straight away from 2026-10-29): the
  // card body opens a preview with sound; only "Use this Template" there, or the
  // hover CTA, applies it — and it stays on Home. Phones have no hover CTA.
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Music Video", exact: true })
    .click();
  const strip = page.locator(".hero-banner-v3--compact");
  // The strip plays silent and has no sound button; sound is the dialog's.
  await expect(strip.locator(".hero-banner-v3__card")).not.toHaveCount(0);
  await expect(strip.locator(".hero-banner-v3__volume")).toHaveCount(0);
  // The title sits over the card's media button and lets the click through
  // (pointer-events: none), so click its POSITION — locator.click() would
  // refuse, because the media button is what is actually under the pointer.
  const title = strip.locator(".hero-banner-v3__title").nth(5);
  await title.scrollIntoViewIfNeeded();
  const name = (await title.textContent())!;
  const box = (await title.boundingBox())!;
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  const preview = page.getByRole("dialog", { name: `${name} preview` });
  await expect(preview).toBeVisible();
  await expect(preview.locator("video")).toHaveCount(1);
  await expect(page.locator(".agent-composer__input")).toHaveValue("");
  await preview.getByRole("button", { name: "Use this Template" }).click();
  await expect(preview).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".agent-composer__input")).toHaveValue(
    /music video inspired by “.+”\.$/,
  );
  await expect(page.locator(".agent-mv__templates-label")).toHaveText(name);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page
    .locator(".agent-composer__skills")
    .getByRole("button", { name: "Music Video", exact: true })
    .click();
  await expect(strip.locator(".hover-cta").first()).toBeHidden();
});
