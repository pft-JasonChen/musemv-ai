"use client";

import Link from "next/link";
import { COMMUNITY_SHORTS } from "@/lib/agent/content";
import { useDemoFlag } from "@/components/demo/useDemo";
import { FeedEmpty } from "@/components/community/FeedEmpty";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Card } from "@/components/ui/Card";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { RowArrows } from "@/components/mv/RowArrows";
import { shortHref } from "@/components/shorts/ShortsGrid";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";

/**
 * Home's "Made with AI Shorts" rail (product owner, 2026-12-03): brand and
 * user AI Shorts mixed — so the title names the tool, not who made them —
 * above Trending Music Videos. Each card's byline is its creator — avatar and
 * username (product owner, 2026-12-24; it was the skill).
 * See all → `/explore/shorts`, like the MV and Song rails. Dressed as
 * `NewMVsSection` — the same `.new-mvs` block, card and 46px hover arrows — so
 * the two rails read as one family. A card opens the Short's own page
 * (`/watch/shorts`), as a Trending MV opens `/watch` (2026-12-03; it was a
 * preview dialog).
 */
export function TrendingShortsSection() {
  const demoEmpty = useDemoFlag("feedEmpty");
  const rowRef = useEdgeFade<HTMLDivElement>();
  const { locale } = useLocale();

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
              <Link
                key={s.id}
                href={localePath(locale, shortHref(s.id))}
                className="new-mvs__item"
                aria-label={`${s.title} by ${s.creator}`}
              >
                <Card
                  type="Video"
                  title={s.title}
                  username={s.creator}
                  badge={s.badge ?? undefined}
                  coverImage={s.skill.poster}
                />
              </Link>
            ))}
          </div>
          <RowArrows rowRef={rowRef} prevClass="new-mvs__previous" nextClass="new-mvs__next" />
        </div>
      )}
    </section>
  );
}
