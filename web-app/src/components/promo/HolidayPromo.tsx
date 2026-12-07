"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useDemoState } from "@/components/demo/useDemo";
import { useAuth } from "@/components/providers/AuthProvider";
import { DpIcon } from "@/components/ui/DpIcon";
import {
  COUNTDOWN_WINDOW_MS,
  TOOLTIP_MS,
  formatCountdown,
  holidayPctOff,
  holidaySalePrice,
} from "@/lib/holidayPromo";
import type { SubscriptionPlan } from "@/lib/user";

/**
 * Holiday discount promotion — a SAMPLE for RD (product owner, 2026-12-07;
 * Figma "Holiday Sale", 6505:96001). Every piece renders nothing unless the
 * `?demo=1` panel's "Holiday discount promotion" switch is on, so with it off
 * the app is unchanged — no visual baseline or axe sweep sees any of this.
 * Offer values: `lib/holidayPromo.ts`.
 *
 * WA-authored, no DP source, so the classes live in `styles/holiday-promo.css`,
 * not `styles/designer/`.
 */

/** `Date.now()`, re-read every `tickMs` while `tickMs` is set. */
function useNow(tickMs: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (tickMs === null) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, tickMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [tickMs]);
  return now;
}

export interface HolidayPromoState {
  /** The sale is on for this user right now. */
  active: boolean;
  /** Time left until the sale ends; 0 when inactive. */
  msLeft: number;
}

/**
 * Is the holiday sale on? Only while the demo switch is on, its end time is
 * still ahead, AND the user can still buy a subscription — a Muse Pro member
 * has no Upgrade button and no plan list, so there is nothing to discount.
 * Ticks once a second while on, so the countdown — and the sale itself —
 * ends on time without a reload.
 */
export function useHolidayPromo(): HolidayPromoState {
  const { flags, holidayEndsAt } = useDemoState();
  const { subscribed } = useAuth();
  const on = flags.holidayPromo && !subscribed && holidayEndsAt !== null;
  const now = useNow(on ? 1000 : null);
  const msLeft = on && holidayEndsAt !== null ? Math.max(0, holidayEndsAt - now) : 0;
  return { active: msLeft > 0, msLeft };
}

// Once per page load: the tooltip greets the user when the sale first shows,
// not again on every client-side navigation. It is a shared WINDOW, not a
// "first button wins" flag: on Home a phone mounts both the desktop navbar
// (hidden by CSS) and the phone header, and a flag would hand the tooltip to
// whichever mounted first — the hidden one. Every button mounted inside the
// window shows it until the window closes. Reset when the sale is off, so
// turning the demo switch back on shows it again.
let tooltipUntil: number | null = null;

/**
 * The Upgrade button during the sale.
 *
 * · A "Holiday Discount" tooltip pops up under the button and hides itself
 *   after `TOOLTIP_MS`.
 * · In the sale's last 72 hours the button turns into the countdown: a clock
 *   and HH:MM:SS. Before that, and after the sale, it is the ordinary Upgrade
 *   button (`children`).
 *
 * `variant`:
 * · `"navbar"` — desktop navbars (Figma 6505:95223): the Song-gradient pill
 *   with white text.
 * · `"mobile"` — the phone header's crown button (Figma 6505:96448): keeps its
 *   orange tint, with an orange clock and Song-gradient digits; the tooltip
 *   lines up with the button's left edge.
 *
 * Takes the ordinary button's className/content so each header keeps its own
 * markup when the sale is off.
 */
export function HolidayUpgradeButton({
  className,
  onClick,
  children,
  variant = "navbar",
  ariaLabel,
}: {
  className: string;
  onClick: () => void;
  children: ReactNode;
  variant?: "navbar" | "mobile";
  /** The ordinary button's accessible name, when its content has none. */
  ariaLabel?: string;
}) {
  const { active, msLeft } = useHolidayPromo();
  const [tooltip, setTooltip] = useState(false);

  useEffect(() => {
    if (!active) {
      tooltipUntil = null;
      return;
    }
    // Safe to open the window up front, unlike a boolean flag: dev StrictMode's
    // effect → cleanup → effect re-run just finds the window still open.
    tooltipUntil ??= Date.now() + TOOLTIP_MS;
    const remaining = tooltipUntil - Date.now();
    if (remaining <= 0) return;
    const show = window.setTimeout(() => setTooltip(true), 0);
    const hide = window.setTimeout(() => setTooltip(false), remaining);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [active]);

  const plain = (
    <button type="button" className={className} onClick={onClick} aria-label={ariaLabel}>
      {children}
    </button>
  );
  if (!active) return plain;

  const countdown = msLeft <= COUNTDOWN_WINDOW_MS;
  const hours = Math.floor(msLeft / 3_600_000);
  const minutes = Math.floor((msLeft % 3_600_000) / 60_000);
  const mobile = variant === "mobile";

  return (
    <span className={mobile ? "holiday-upgrade holiday-upgrade--mobile" : "holiday-upgrade"}>
      {countdown ? (
        <button
          type="button"
          className={`${className} ${mobile ? "holiday-upgrade__countdown--mobile" : "holiday-upgrade__countdown"}`}
          onClick={onClick}
          // Spoken once, not every second: the visible digits are hidden from
          // assistive tech and the name only changes by the minute.
          aria-label={`Upgrade. Holiday discount ends in ${hours} hours ${minutes} minutes`}
        >
          <DpIcon
            name="ic_clock"
            className={
              mobile
                ? "mobile-header__subscribe-icon holiday-upgrade__mobile-icon"
                : "upgrade-button__icon"
            }
          />
          <span
            className={
              mobile ? "holiday-upgrade__time holiday-upgrade__time--gradient" : "holiday-upgrade__time"
            }
            aria-hidden="true"
          >
            {formatCountdown(msLeft)}
          </span>
        </button>
      ) : (
        plain
      )}
      {tooltip && (
        <>
          <span className="holiday-tooltip__arrow" aria-hidden="true" />
          <span className="holiday-tooltip" role="status">
            Holiday Discount
          </span>
        </>
      )}
    </span>
  );
}

/** "30% OFF" for a discounted plan — on its card and its mobile row. */
export function HolidayPctTag({ plan }: { plan: SubscriptionPlan }) {
  const pct = holidayPctOff(plan);
  if (pct === undefined) return null;
  return <span className="holiday-tag">{pct}% OFF</span>;
}

/**
 * The biggest "% OFF" among a duration's plans, on its Segment Control tab
 * (Figma 6475:92808, "Show Badge"). Nothing when no plan there is on sale.
 */
export function HolidayTabTag({ plans }: { plans: SubscriptionPlan[] }) {
  const pcts = plans.map(holidayPctOff).filter((p): p is number => p !== undefined);
  if (pcts.length === 0) return null;
  return <span className="holiday-tag holiday-tag--tab">{Math.max(...pcts)}% OFF</span>;
}

/** Struck list price + sale price, or the list price for a plan not on sale. */
export function HolidayPrice({ plan }: { plan: SubscriptionPlan }) {
  const sale = holidaySalePrice(plan);
  if (!sale) return <>{plan.price}</>;
  return (
    <>
      <s className="holiday-price__original">
        <span className="sr-only">Was </span>
        {plan.price}
      </s>
      <span className="sr-only">, now </span>
      {sale}
    </>
  );
}
