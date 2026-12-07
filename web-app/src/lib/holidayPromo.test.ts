import { describe, it, expect } from "vitest";
import {
  COUNTDOWN_WINDOW_MS,
  formatCountdown,
  holidayPctOff,
  holidaySalePrice,
} from "./holidayPromo";
import { SUBSCRIPTION_PLANS } from "./user";

const plan = (id: string) => SUBSCRIPTION_PLANS.find((p) => p.id === id)!;

describe("holiday sale prices", () => {
  it("discounts Weekly Pro only, as in Figma 6475:92883", () => {
    expect(holidaySalePrice(plan("weekly_pro"))).toBe("$21.99");
    const onSale = SUBSCRIPTION_PLANS.filter((p) => holidaySalePrice(p));
    expect(onSale.map((p) => p.id)).toEqual(["weekly_pro"]);
  });

  it("rounds the badge up to the nearest 5: $29.99 → $21.99 is 26.7% → 30% OFF", () => {
    expect(holidayPctOff(plan("weekly_pro"))).toBe(30);
    expect(holidayPctOff(plan("weekly_basic"))).toBeUndefined();
  });

  it("every sale price is below its list price", () => {
    for (const p of SUBSCRIPTION_PLANS) {
      const sale = holidaySalePrice(p);
      if (!sale) continue;
      expect(parseFloat(sale.slice(1))).toBeLessThan(parseFloat(p.price.slice(1)));
    }
  });
});

describe("formatCountdown", () => {
  it("formats HH:MM:SS with hours past 24", () => {
    expect(formatCountdown(((4 * 60 + 52) * 60 + 38) * 1000)).toBe("04:52:38");
    expect(formatCountdown(COUNTDOWN_WINDOW_MS - 1000)).toBe("71:59:59");
  });

  it("never shows a negative time", () => {
    expect(formatCountdown(-5000)).toBe("00:00:00");
  });
});
