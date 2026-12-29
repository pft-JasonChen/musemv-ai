import { describe, it, expect } from "vitest";
import { COMMUNITY_SHORTS, SHORTS_SKILL_GROUPS, SKILL_OF, TEMPLATE_TABS } from "./content";

const MARKETING = SHORTS_SKILL_GROUPS.find((g) => g.id === "marketing")!
  .skills as readonly string[];
const marketerSlugs = TEMPLATE_TABS.find((t) => t.id === "marketer")!
  .rows.flatMap((r) => r.cards)
  .map((c) => c.slug);

describe("SKILL_OF", () => {
  it("gives every Marketer card a Marketing Shorts skill", () => {
    for (const slug of marketerSlugs) expect(MARKETING, slug).toContain(SKILL_OF[slug]);
  });

  it("leaves no Marketing Shorts skill without a card", () => {
    for (const skill of MARKETING)
      expect(
        marketerSlugs.some((s) => SKILL_OF[s] === skill),
        skill,
      ).toBe(true);
  });

  it("agrees with the skill Made with AI Shorts gives the same slug", () => {
    for (const s of COMMUNITY_SHORTS)
      if (SKILL_OF[s.skill.slug]) expect(SKILL_OF[s.skill.slug], s.id).toBe(s.type);
  });
});
