"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { COMMUNITY_SHORTS } from "@/lib/agent/content";
import { CommunityEmpty, useOnline } from "@/components/community/EmptyState";
import { DetailNavbar, useBackNavigation } from "@/components/shell/DetailNavbar";
import { useDemoFlag } from "@/components/demo/useDemo";
import { FeedEmpty } from "@/components/community/FeedEmpty";
import { DpIcon } from "@/components/ui/DpIcon";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { ShortsGrid } from "./ShortsGrid";

/**
 * `/explore/shorts` — See all for Home's Made with AI Shorts rail (product
 * owner, 2026-12-03). Built on `/explore/mvs`' page frame (`MvExplore`): the
 * same `DetailNavbar`, `.mv-detail` body, phone back bar and offline / empty
 * states, so the three See all pages share one shell. The grid itself — title,
 * skill tabs, cards — is `ShortsGrid`, shared with a Short's own page; here
 * its title and tabs are one sticky heading, so scrolling the grid never
 * pushes them away (like `/explore/songs`' list heading).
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

export function ShortsExplore() {
  const online = useOnline();
  const demoEmpty = useDemoFlag("feedEmpty");
  const { locale } = useLocale();
  const goBack = useBackNavigation("/");
  const stickyTop = useStickyTop();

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
          <ShortsGrid stickyTop={stickyTop} />
        )}
      </div>
    </>
  );
}
