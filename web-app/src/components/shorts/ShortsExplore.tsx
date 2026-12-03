"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { COMMUNITY_SHORTS, SHORTS_SKILL_GROUPS, type ShortsSkillName } from "@/lib/agent/content";
import { Tabs } from "@/components/shell/RoomNavbar";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { CommunityEmpty, useOnline } from "@/components/community/EmptyState";
import { DetailNavbar, useBackNavigation } from "@/components/shell/DetailNavbar";
import { useDemoFlag } from "@/components/demo/useDemo";
import { FeedEmpty } from "@/components/community/FeedEmpty";
import { Card } from "@/components/ui/Card";
import { DpIcon } from "@/components/ui/DpIcon";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { useShortPreview } from "./useShortPreview";

/**
 * `/explore/shorts` — See all for Home's Made with AI Shorts rail (product
 * owner, 2026-12-03). Built on `/explore/mvs`' page frame (`MvExplore`): the
 * same `DetailNavbar`, `.mv-detail` body, phone back bar and offline / empty
 * states, so the three See all pages share one shell. One section, so it is
 * the `--primary` one (the only section a phone shows there).
 *
 * The grid is its own (`.shorts-explore__grid`, agent.css), not `MvGrid`: every
 * Short uses the same 3:4 card, so the justified-row maths has nothing to do.
 * It also carries `.mv-detail__mobile-grid`, whose rules are all phone-only:
 * that gives phones the MV grid's two columns and its small card type.
 * Cards are community cards (creator + likes, like the MV grid). The creator
 * name inside is already a button, so the card cannot be one: a full-card
 * button sits under it and opens the preview (`useShortPreview`).
 *
 * Under the title, a pill tab bar filters by the skill that made each Short
 * (product owner, 2026-12-03): All, then the composer's nine skills in their
 * group order. The same `Tabs` `/explore/songs` uses for genres; on phones it
 * is one swiped row instead of wrapping (agent.css). Title and tabs are one
 * sticky heading, so scrolling the grid never pushes them away.
 */

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Where the sticky title + tab bar stops: under whichever top bar is showing
 *  — `DetailNavbar` on desktop, `.mv-detail__mobile-header` on phones. Their
 *  heights vary by breakpoint, so they are measured, as `SongDetailView` does
 *  for its own sticky list heading. */
function useStickyTop() {
  const [top, setTop] = useState(0);
  useIsomorphicLayoutEffect(() => {
    const bars = [".detail-navbar", ".mobile-header", ".mv-detail__mobile-header"]
      .map((q) => document.querySelector(q))
      .filter((el): el is Element => el !== null);
    if (bars.length === 0) return;
    const measure = () => setTop(Math.max(...bars.map((b) => b.getBoundingClientRect().height)));
    measure();
    const ro = new ResizeObserver(measure);
    bars.forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, []);
  return top;
}

type Filter = "all" | ShortsSkillName;
const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  ...SHORTS_SKILL_GROUPS.flatMap((g) => g.skills.map((name) => ({ id: name, label: name }))),
];
export function ShortsExplore() {
  const online = useOnline();
  const demoEmpty = useDemoFlag("feedEmpty");
  const { locale } = useLocale();
  const goBack = useBackNavigation("/");
  const { open, dialog } = useShortPreview();
  const [filter, setFilter] = useState<Filter>("all");
  const tabsRef = useEdgeFade<HTMLDivElement>();
  const stickyTop = useStickyTop();
  const shown =
    filter === "all" ? COMMUNITY_SHORTS : COMMUNITY_SHORTS.filter((s) => s.type === filter);

  return (
    <>
      <DetailNavbar fallbackPath="/" hideMobileBar />
      {/* `.detail-navbar` fades to transparent, so cards scrolling up would
          show through it: an opaque strip the navbar's measured height sits
          behind it — `/explore/songs`' `__navbar-mask`, for the same reason. */}
      <div
        className="shorts-explore__navbar-mask"
        style={{ height: stickyTop }}
        aria-hidden="true"
      />
      <div className="mv-detail">
        <div className="mv-detail__mobile-header">
          <a
            href={localePath(locale, "/")}
            onClick={(e) => {
              e.preventDefault();
              goBack();
            }}
            className="mv-detail__mobile-back"
            aria-label="Back"
          >
            <DpIcon name="ic_arrow_left" />
          </a>
        </div>

        {!online ? (
          <CommunityEmpty variant="offline" />
        ) : demoEmpty || COMMUNITY_SHORTS.length === 0 ? (
          <FeedEmpty />
        ) : (
          <section className="mv-detail__grid-section mv-detail__grid-section--primary">
            {/* Title + tabs stay pinned under the top bar while the grid
                scrolls, like `/explore/songs`' list heading (2026-12-03). */}
            <div className="shorts-explore__heading" style={{ top: stickyTop }}>
              <SectionHeader title="Made with AI Shorts" mobileTitle="Made with AI Shorts" />
              <div ref={tabsRef} className="shorts-explore__tabs edge-fade">
                <Tabs tabs={FILTERS} active={filter} onChange={setFilter} />
              </div>
            </div>
            <div className="shorts-explore__grid mv-detail__mobile-grid">
              {shown.map((s) => (
                <div key={s.id} className="shorts-explore__item">
                  <button
                    type="button"
                    className="shorts-explore__open"
                    aria-label={`${s.title} by ${s.creator}`}
                    onClick={() => open(s)}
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
        )}
      </div>
      {dialog}
    </>
  );
}
