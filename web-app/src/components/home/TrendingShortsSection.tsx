"use client";

import { COMMUNITY_SHORTS } from "@/lib/agent/content";
import { useDemoFlag } from "@/components/demo/useDemo";
import { FeedEmpty } from "@/components/community/FeedEmpty";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Card } from "@/components/ui/Card";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { RowArrows } from "@/components/mv/RowArrows";
import { useShortPreview } from "@/components/shorts/useShortPreview";

/**
 * Home's "Made with AI Shorts" rail (product owner, 2026-12-03): brand and
 * user AI Shorts mixed — so the title names the tool, not who made them —
 * above Trending Music Videos. Each card's subtitle is the skill that made it.
 * See all → `/explore/shorts`, like the MV and Song rails. Dressed as `NewMVsSection` — the same `.new-mvs`
 * block, card and 46px hover arrows — so the two rails read as one family;
 * `--shorts` only resets the card, which is a button here: a Short has no
 * `/watch` page, so a card opens its preview (`useShortPreview`).
 */
export function TrendingShortsSection() {
  const demoEmpty = useDemoFlag("feedEmpty");
  const rowRef = useEdgeFade<HTMLDivElement>();
  const { open, dialog } = useShortPreview();

  return (
    <section className="new-mvs new-mvs--shorts">
      <SectionHeader
        title="Made with AI Shorts"
        mobileTitle="Made with AI Shorts"
        seeAllHref="/explore/shorts"
      />
      {demoEmpty ? (
        <FeedEmpty />
      ) : (
        <div className="new-mvs__row-wrapper">
          <div className="new-mvs__row edge-fade" ref={rowRef}>
            {COMMUNITY_SHORTS.map((s) => (
              <button
                key={s.id}
                type="button"
                className="new-mvs__item"
                aria-label={`${s.title} by ${s.creator}`}
                onClick={() => open(s)}
              >
                <Card
                  type="Video"
                  title={s.title}
                  subtitle={s.type}
                  badge={s.badge ?? undefined}
                  coverImage={s.skill.poster}
                />
              </button>
            ))}
          </div>
          <RowArrows rowRef={rowRef} prevClass="new-mvs__previous" nextClass="new-mvs__next" />
        </div>
      )}
      {dialog}
    </section>
  );
}
