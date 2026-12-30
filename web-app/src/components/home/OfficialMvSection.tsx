"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HERO_MVS, OFFICIAL_CREATOR_NAME, mvCoverRatio } from "@/lib/mv/community";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Card } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/IconButton";
import { useEdgeFade } from "@/components/agent/useEdgeFade";

/** Seconds between auto-advances (PRD §6, "YouCam Official MV"). */
const ADVANCE_MS = 5000;
const OFFICIAL_AVATAR = "/assets/brand/ic_app_ycm.png";

/**
 * "YouCam Official MV" — the first community row on Home (home redesign PRD
 * §6, 2026-12-29): only the official account's videos, each with the
 * "YouCam Muse" byline, and no See all.
 *
 * The row moves on by one card every 5 seconds and wraps to the start at the
 * end. It holds still while the pointer is over it or focus is inside it, while
 * the tab is hidden, and for anyone who asked for reduced motion; the arrows
 * work either way.
 *
 * PRD asks for 10 cards; the prototype's official catalog (`HERO_MVS`) has 8,
 * so all 8 are shown. Layout is `NewMVsSection`'s (`.new-mvs*`).
 */
export function OfficialMvSection() {
  const { locale } = useLocale();
  const rowRef = useEdgeFade<HTMLDivElement>();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [canScrollBack, setCanScrollBack] = useState(false);
  const [canScrollForward, setCanScrollForward] = useState(false);

  const updateScrollState = () => {
    const row = rowRef.current;
    if (!row) return;
    setCanScrollBack(row.scrollLeft > 1);
    setCanScrollForward(row.scrollLeft + row.clientWidth < row.scrollWidth - 1);
  };

  const step = (direction: -1 | 1, pageWise: boolean) => {
    const row = rowRef.current;
    if (!row) return;
    const card = row.querySelector<HTMLElement>(".new-mvs__item");
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const by = pageWise ? row.clientWidth : (card?.offsetWidth ?? row.clientWidth) + gap;
    row.scrollBy({ left: direction * by, behavior: "smooth" });
  };

  useEffect(() => {
    updateScrollState();
    window.addEventListener("resize", updateScrollState);
    return () => window.removeEventListener("resize", updateScrollState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The auto-advance.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      const row = rowRef.current;
      const wrap = wrapRef.current;
      if (!row || !wrap || document.hidden) return;
      if (wrap.matches(":hover") || wrap.contains(document.activeElement)) return;
      const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      if (atEnd) row.scrollTo({ left: 0, behavior: "smooth" });
      else step(1, false);
    }, ADVANCE_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="new-mvs home-official">
      <SectionHeader title="YouCam Official MV" mobileTitle="YouCam Official MV" />
      <div className="new-mvs__row-wrapper" ref={wrapRef}>
        <div className="new-mvs__row edge-fade" ref={rowRef} onScroll={updateScrollState}>
          {HERO_MVS.map((mv) => (
            <Link
              key={mv.id}
              href={localePath(locale, `/watch?id=${mv.id}`)}
              className="new-mvs__item"
            >
              <Card
                type="Video"
                ratio={mvCoverRatio(mv.id)}
                title={mv.title}
                username={OFFICIAL_CREATOR_NAME}
                avatarUrl={OFFICIAL_AVATAR}
                coverImage={mv.thumb}
              />
            </Link>
          ))}
        </div>
        {canScrollBack && (
          <div className="new-mvs__previous">
            <IconButton
              size="large"
              variant="ghost"
              icon="ic_arrow_left"
              label="Previous"
              onClick={() => step(-1, true)}
            />
          </div>
        )}
        {canScrollForward && (
          <div className="new-mvs__next">
            <IconButton
              size="large"
              variant="ghost"
              icon="ic_arrow_right"
              label="Next"
              onClick={() => step(1, true)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
