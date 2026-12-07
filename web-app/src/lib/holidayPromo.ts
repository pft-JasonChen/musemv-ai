// Holiday discount promotion — a SAMPLE for RD to reference (product owner,
// 2026-12-07; Figma "Holiday Sale", 6505:96001). Off by default; the `?demo=1`
// panel's "Holiday discount promotion" switch turns it on, and its "Sale ends
// in" picker sets the end time (`useHolidayPromo` in
// `components/promo/HolidayPromo.tsx`).
//
// What the switch changes, and nothing else:
//   · the Upgrade button in every navbar (Navbar, DetailNavbar, RoomNavbar) —
//     a "Holiday Discount" tooltip pops up under it and hides itself after
//     `TOOLTIP_MS`; in the sale's last 72 hours the button itself becomes a
//     countdown (clock + HH:MM:SS on the Song gradient, Figma 6505:95223);
//   · the Subscribe dialog — a "30% OFF" badge on each discounted plan's card
//     and row, the struck list price beside the sale price (6475:92883), and
//     the same badge on that plan's duration tab (6475:92808).
//
// ⚠️ Not a committed promotion. Which plans are discounted, the sale prices
// and the end time are placeholders that show the UI. Monetization owns the
// real offer; RD owns how the backend sends it (plans, regions, start/end
// time, the store's introductory-offer SKU) and the server clock the countdown
// must run against. Buy Credits keeps its own, separate sample discount
// (`CREDIT_SALE_PCT` in `lib/user.ts`).

import { displayDiscountPct, type PlanId, type SubscriptionPlan } from "./user";

/** Sale price per discounted plan. Figma discounts Weekly Pro only. */
export const HOLIDAY_SALE_PRICES: Partial<Record<PlanId, string>> = {
  weekly_pro: "$21.99",
};

/** The Upgrade button turns into a countdown once the sale has this long left. */
export const COUNTDOWN_WINDOW_MS = 72 * 60 * 60 * 1000;

/** How long the "Holiday Discount" tooltip stays before it hides itself. */
export const TOOLTIP_MS = 5000;

function amount(price: string): number {
  return parseFloat(price.replace(/[^0-9.]/g, ""));
}

/** The plan's sale price, or `undefined` when the plan is not discounted. */
export function holidaySalePrice(plan: Pick<SubscriptionPlan, "id">): string | undefined {
  return HOLIDAY_SALE_PRICES[plan.id];
}

/**
 * Badge percentage for a discounted plan, rounded UP to the nearest 5 like
 * every other discount badge (`displayDiscountPct`): $29.99 → $21.99 is
 * 26.7% off, shown as "30% OFF".
 */
export function holidayPctOff(plan: Pick<SubscriptionPlan, "id" | "price">): number | undefined {
  const sale = holidaySalePrice(plan);
  if (!sale) return undefined;
  const list = amount(plan.price);
  return displayDiscountPct(((list - amount(sale)) / list) * 100);
}

/** "HH:MM:SS" — hours are not capped at 24, so 71h 5m reads "71:05:00". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
