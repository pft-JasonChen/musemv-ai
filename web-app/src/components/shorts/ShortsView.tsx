"use client";
/* eslint-disable @next/next/no-img-element */

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { DpIcon } from "@/components/ui/DpIcon";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { AgentComposer } from "@/components/home/AgentComposer";
import { SkillTile } from "@/components/home/ShortsTemplates";
import { RoomNavbar } from "@/components/shell/RoomNavbar";
import { AgentBarActions } from "@/components/agent/AgentBarActions";
import {
  CATEGORY_DESC,
  RECENT_SHORTS,
  SHORTS_CHATS,
  AGENT_PROMPT_KEY,
  SHORTS_PLACEHOLDER,
  TEMPLATE_TABS,
  type AgentFlowId,
} from "@/lib/agent/content";

/**
 * `/shorts` — the AI Shorts landing page (product owner, 2026-10-29), reached
 * from the Sidebar and from Home's "Explore AI Shorts Skills → See all".
 *
 * Home and this page share the composer and the skill cards, so they are kept
 * apart by ROLE: Home is the entry point that samples everything (three mode
 * tabs, one horizontal rail per section); this is the AI Shorts workspace —
 *
 * · the composer without mode tabs, under its own "AI Shorts Agent" heading;
 * · "Recent": the user's last AI Shorts runs (placeholder data) with a link
 *   into History, which stays its own page;
 * · the WHOLE catalogue as a vertical grid, every category a section with a
 *   one-line description, behind a sticky category bar that follows the
 *   scroll (pollo.ai/agent's pattern, minus its history sidebar). Since
 *   2026-11-16 (CEO feedback) the two groups show in the chip row itself —
 *   "CREATOR" chips │ "MARKETER" chips, each label a jump to its group —
 *   and in the content as a heading where Marketer begins;
 * · once the composer scrolls away, a compact bar docks at the bottom and
 *   brings it back.
 *
 * Grid cards carry no description (2026-10-30): each plays its sample clip
 * while it is on screen (`Card`'s `coverVideo`), and the clip shows what the
 * skill makes. Only Pet Diary and Handbag Showcase start a demo, as on Home.
 */

type Group = (typeof TEMPLATE_TABS)[number]["id"];

type Category = {
  id: string;
  title: string;
  group: Group;
  cards: (typeof TEMPLATE_TABS)[number]["rows"][number]["cards"];
};

/** Every category once, in Home's order. Home's rails list each card twice to
 *  read as a long rail; a grid would show the repeats, so only the first half. */
const CATEGORIES: Category[] = TEMPLATE_TABS.flatMap((tab) =>
  tab.rows.map((row) => ({
    id: `skills-${row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title: row.title,
    group: tab.id,
    cards: row.cards.slice(0, row.cards.length / 2),
  })),
);

export function ShortsView() {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const topRef = useRef<HTMLDivElement>(null);
  const [docked, setDocked] = useState(false);
  // Phones: the bar's "AI Shorts" title stays hidden while the page's own
  // "AI Shorts Agent" heading is on screen, and fades in once that heading has
  // scrolled up under the 50px bar (product owner, 2026-12-08).
  const [barTitled, setBarTitled] = useState(false);

  const start = (flow: AgentFlowId) =>
    requireLogin(() => router.push(localePath(locale, `/agent?flow=${flow}`)));

  // Dock the compact bar once the composer is out of view.
  useEffect(() => {
    const el = topRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setDocked(!e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const heading = topRef.current?.querySelector(".agent-composer__heading");
    if (!heading || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => setBarTitled(!e.isIntersecting && e.boundingClientRect.top < 50),
      { rootMargin: "-50px 0px 0px 0px", threshold: 0 },
    );
    io.observe(heading);
    return () => io.disconnect();
  }, []);

  const backToComposer = () => {
    const root = topRef.current;
    if (!root) return;
    root.scrollIntoView({ behavior: "smooth", block: "start" });
    const field = root.querySelector<HTMLElement>(
      ".agent-composer__input, .agent-recipe [contenteditable]",
    );
    window.setTimeout(() => field?.focus({ preventScroll: true }), 450);
  };

  return (
    <>
      {/* Phones only (product owner, 2026-12-08): the same back + title bar as
          /mv/room and /song/create, with no tab bar under the page. Its title
          waits until "AI Shorts Agent" has scrolled away (see `barTitled`). Desktop
          keeps the marketing Navbar, so `.shorts-page__mobile-bar` hides this
          from 768px up; below that it is `display: contents`, so the bar is
          still sticky against the page, not this wrapper. */}
      <div className="shorts-page__mobile-bar">
        <RoomNavbar
          title="AI Shorts"
          mobileBackHref="/"
          mobileActions={
            <AgentBarActions
              chats={SHORTS_CHATS}
              onNewChat={backToComposer}
              onOpen={(c) => {
                if (c.flow) return start(c.flow);
                requireLogin(() => {
                  sessionStorage.setItem(AGENT_PROMPT_KEY, c.title);
                  router.push(localePath(locale, "/agent?flow=prompt"));
                });
              }}
            />
          }
          className={`room-navbar__top--tight shorts-page__bar-top${
            barTitled ? " shorts-page__bar-top--titled" : ""
          }`}
        />
      </div>
      <div className="shorts-page">
        <div ref={topRef} className="shorts-page__top">
          <AgentComposer variant="shorts" />
        </div>
        <RecentShorts onOpen={start} />
        <SkillCatalog onStart={start} />
        <div className={`shorts-dock${docked ? " shorts-dock--on" : ""}`} inert={!docked}>
          <button type="button" className="shorts-dock__bar" onClick={backToComposer}>
            <DpIcon name="ic_video_shorts" className="shorts-dock__icon" />
            <span className="shorts-dock__text">{SHORTS_PLACEHOLDER}</span>
            {/* The composer's own send pill (gradient, 54×30 / 48×24 on phones),
              not a round look-alike — product owner, 2026-11-24. Decorative:
              the whole bar is the button. */}
            <span
              className="agent-composer__create agent-composer__create--icon agent-composer__create--on"
              aria-hidden="true"
            >
              <DpIcon name="ic_arrow_right" className="agent-composer__create-icon" />
            </span>
          </button>
        </div>
      </div>
    </>
  );
}

function RecentShorts({ onOpen }: { onOpen: (flow: AgentFlowId) => void }) {
  const { locale } = useLocale();
  return (
    <section className="shorts-recent" aria-labelledby="shorts-recent-title">
      {/* Home's section header classes (24px title, purple "See all"), as an
          h2 — the page needs a real heading outline under its h1. */}
      <div className="section-header">
        <h2 id="shorts-recent-title" className="section-header__title">
          Recent Creation
        </h2>
        <Link href={localePath(locale, "/history?tab=shorts")} className="section-header__see-all">
          See all
          <DpIcon name="ic_chevron-right" className="section-header__see-all-icon" />
        </Link>
      </div>
      <div className="shorts-recent__list">
        {RECENT_SHORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            className="shorts-recent__item"
            onClick={() => onOpen(r.flow)}
          >
            <img className="shorts-recent__thumb" src={r.poster} alt="" />
            <span className="shorts-recent__meta">
              <b>{r.title}</b>
              <span>{r.when} · Ready</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function SkillCatalog({ onStart }: { onStart: (flow: AgentFlowId) => void }) {
  const navRef = useEdgeFade<HTMLDivElement>();
  const barRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(CATEGORIES[0].id);
  const activeGroup = CATEGORIES.find((c) => c.id === active)!.group;
  /** The category bar is pinned under the header — see `.shorts-cat__bar--stuck`. */
  const [stuck, setStuck] = useState(false);
  // While a chip-click glide is running, the scroll spy stays quiet so the
  // highlight does not flicker through every section it passes.
  const jumping = useRef<number | null>(null);

  // Scroll spy: the active category is the last section whose top has passed
  // the bottom of the sticky bar.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const bar = barRef.current;
      if (bar)
        setStuck(bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 0.5);
      if (jumping.current !== null) return;
      const line = (bar?.getBoundingClientRect().bottom ?? 0) + 12;
      let current = CATEGORIES[0].id;
      for (const c of CATEGORIES) {
        const el = document.getElementById(c.id);
        if (el && el.getBoundingClientRect().top <= line) current = c.id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Keep the active chip in view inside the horizontally scrolling bar.
  useEffect(() => {
    const nav = navRef.current;
    const chip = nav?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (!nav || !chip) return;
    const left = chip.offsetLeft - nav.clientWidth / 2 + chip.offsetWidth / 2;
    nav.scrollTo({ left, behavior: "smooth" });
  }, [active, navRef]);

  // Land a section just under the stuck bar (whose title row makes it taller
  // than the chips alone).
  const jump = (id: string) => {
    const el = document.getElementById(id);
    const bar = barRef.current;
    if (!el || !bar) return;
    setActive(id);
    const cs = getComputedStyle(bar);
    const under = parseFloat(cs.top) + bar.offsetHeight - parseFloat(cs.paddingBottom);
    const top = el.getBoundingClientRect().top + window.scrollY - under;
    if (jumping.current !== null) window.clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => (jumping.current = null), 700);
    window.scrollTo({ top, behavior: "smooth" });
  };

  return (
    <section className="shorts-cat" aria-labelledby="shorts-cat-title">
      <div ref={barRef} className={`shorts-cat__bar${stuck ? " shorts-cat__bar--stuck" : ""}`}>
        <div className="section-header">
          <h2 id="shorts-cat-title" className="section-header__title shorts-cat__title">
            All Skills
          </h2>
        </div>
        <nav ref={navRef} className="tabs shorts-cat__nav edge-fade" aria-label="Skill categories">
          {TEMPLATE_TABS.map((t, i) => (
            <Fragment key={t.id}>
              {i > 0 && <span className="shorts-cat__nav-div" aria-hidden="true" />}
              {/* One cluster per group: its label above its chips. */}
              <div className="shorts-cat__nav-set">
                <button
                  type="button"
                  className={`shorts-cat__nav-group${activeGroup === t.id ? " shorts-cat__nav-group--on" : ""}`}
                  onClick={() => jump(CATEGORIES.find((c) => c.group === t.id)!.id)}
                >
                  {t.label}
                </button>
                <div className="shorts-cat__nav-chips">
                  {CATEGORIES.filter((c) => c.group === t.id).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      data-cat={c.id}
                      aria-current={active === c.id ? "true" : undefined}
                      className={`tabs__tab${active === c.id ? " tabs__tab--active" : ""}`}
                      onClick={() => jump(c.id)}
                    >
                      {c.title}
                    </button>
                  ))}
                </div>
              </div>
            </Fragment>
          ))}
        </nav>
      </div>

      {CATEGORIES.map((c, i) => {
        // A group heading only where one group follows another (MARKETER).
        // The first group's would repeat the CREATOR label just above it in
        // the chip row (product owner, 2026-11-16).
        const lead = i > 0 && CATEGORIES[i - 1].group !== c.group;
        return (
          <section
            key={c.id}
            id={c.id}
            className={`shorts-cat__sec${lead ? " shorts-cat__sec--lead" : ""}`}
            aria-labelledby={`${c.id}-title`}
          >
            {lead && (
              <h3 className="shorts-cat__group-hd">
                {TEMPLATE_TABS.find((t) => t.id === c.group)!.label}
              </h3>
            )}
            <div className="shorts-cat__hd">
              <h4 id={`${c.id}-title`} className="shorts-cat__name">
                {c.title}
              </h4>
              <p className="shorts-cat__desc">{CATEGORY_DESC[c.title]}</p>
            </div>
            <div className="shorts-cat__grid">
              {c.cards.map((card) => (
                <SkillTile
                  key={card.slug}
                  card={card}
                  onStart={onStart}
                  className="shorts-card--grid"
                />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}
