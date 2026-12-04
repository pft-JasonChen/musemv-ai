"use client";

import { useState } from "react";
import Link from "next/link";
import { COMMUNITY_SHORTS, SHORTS_SKILL_GROUPS, type ShortsSkillName } from "@/lib/agent/content";
import { Tabs } from "@/components/shell/RoomNavbar";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";

type Filter = "all" | ShortsSkillName;
const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  ...SHORTS_SKILL_GROUPS.flatMap((g) => g.skills.map((name) => ({ id: name, label: name }))),
];

/** Where a Short opens: its own page (product owner, 2026-12-03 — it was a
 *  preview dialog). */
export const shortHref = (id: string) => `/watch/shorts?id=${id}`;

/**
 * The Made with AI Shorts grid — title, a pill tab bar filtering by the skill
 * that made each Short (All, then the composer's nine skills in group order;
 * product owner, 2026-12-03), and the cards. Shared by the See all page
 * (`/explore/shorts`) and a Short's own page (`/watch/shorts`), where it sits
 * under the player so the next one is a click away — as `MvGridSections`
 * does under `/watch`'s MV player.
 *
 * One section, so it is the `--primary` one (the only section a phone shows
 * on `.mv-detail` pages). The grid is its own (`.shorts-explore__grid`,
 * agent.css), not `MvGrid`: every Short uses the same 3:4 card, so the
 * justified-row maths has nothing to do. It also carries
 * `.mv-detail__mobile-grid`, whose rules are all phone-only: that gives phones
 * the MV grid's two columns and its small card type.
 *
 * Cards are community cards (creator + likes). The creator name inside is
 * already a button, so the card cannot be one link: a full-card link sits
 * under it (`.shorts-explore__open`).
 *
 * `stickyTop` pins the title + tabs under the page's top bar (the See all
 * page measures that bar); without it the heading scrolls with the page.
 */
export function ShortsGrid({ stickyTop }: { stickyTop?: number }) {
  const { locale } = useLocale();
  const [filter, setFilter] = useState<Filter>("all");
  const tabsRef = useEdgeFade<HTMLDivElement>();
  const shown =
    filter === "all" ? COMMUNITY_SHORTS : COMMUNITY_SHORTS.filter((s) => s.type === filter);

  return (
    <section className="mv-detail__grid-section mv-detail__grid-section--primary">
      <div
        className={`shorts-explore__heading${stickyTop === undefined ? "" : " shorts-explore__heading--sticky"}`}
        style={stickyTop === undefined ? undefined : { top: stickyTop }}
      >
        <SectionHeader title="Made with AI Shorts" mobileTitle="Made with AI Shorts" />
        <div ref={tabsRef} className="shorts-explore__tabs edge-fade">
          <Tabs tabs={FILTERS} active={filter} onChange={setFilter} />
        </div>
      </div>
      <div className="shorts-explore__grid mv-detail__mobile-grid">
        {shown.map((s) => (
          <div key={s.id} className="shorts-explore__item">
            <Link
              href={localePath(locale, shortHref(s.id))}
              className="shorts-explore__open"
              aria-label={`${s.title} by ${s.creator}`}
            />
            <Card
              type="Video"
              community
              title={s.title}
              username={s.creator}
              likes={s.likes}
              badge={s.badge ?? undefined}
              coverImage={s.skill.poster}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
