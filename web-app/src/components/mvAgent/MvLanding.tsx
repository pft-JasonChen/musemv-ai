"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useMvFlow } from "@/components/providers/MvFlowProvider";
import { localePath } from "@/lib/i18n/config";
import { DpIcon } from "@/components/ui/DpIcon";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { MvInput } from "@/components/home/MvInput";
import { ExploreTile } from "@/components/home/ExploreRow";
import { StylePreviewDialog } from "@/components/home/StylePreviewDialog";
import type { GuideMode } from "@/components/home/ComposerMenu";
import { RoomNavbar } from "@/components/shell/RoomNavbar";
import { AgentBarActions } from "@/components/agent/AgentBarActions";
import { MV_TEMPLATE_CATEGORIES, TEMPLATES, type TemplateOption } from "@/lib/mv/mock";
import { MV_CHATS, RECENT_MV_PROJECTS } from "@/lib/mvAgent/content";

/**
 * `/mv` — the AI Music Video landing page, the MV Agent's front door (Figma
 * "AI Music Video — Landing", 7143:61442, 2026-12-29). It mirrors `/shorts`:
 *
 * · "AI Music Video" heading, the lede, and under it "Rather skip the chat?"
 *   + **Try Studio** — the ONLY way into the old MV Create room (`/mv/room`)
 *   now that the Sidebar's AI Music Video goes here (product owner,
 *   2026-12-29);
 * · Home's Music Video composer (`MvInput`); Create opens the MV Agent chat
 *   (`/mv/agent`) in the Guide me / Auto mode picked in the composer;
 * · Recent — the user's MV Agent projects (placeholder data), reopening the
 *   chat room where each left off;
 * · Templates — every MV template, a category chip row over a 4-column grid.
 *   Use fills the composer; ▶ opens the shared preview.
 *
 * Categories are the home PRD's (`MV_TEMPLATE_CATEGORIES`, 2026-12-29), not
 * the Figma draft's Romance / Party / Cinematic / Retro / Anime placeholders,
 * so Home's Quick Start and this grid filter the same way.
 */
export function MvLanding() {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const { patchCompose } = useMvFlow();
  const topRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const tplRef = useRef<HTMLElement>(null);
  const [guide, setGuide] = useState<GuideMode>("guide");
  const [docked, setDocked] = useState(false);
  const [barTitled, setBarTitled] = useState(false);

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

  const focusComposer = () => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 450);
  };

  const useTemplate = (tpl: TemplateOption) => {
    patchCompose({ description: tpl.prompt });
    focusComposer();
  };

  const openProject = (id: string) =>
    requireLogin(() => router.push(localePath(locale, `/mv/agent?project=${id}`)));

  return (
    <>
      <div className="shorts-page__mobile-bar">
        <RoomNavbar
          title="AI Music Video"
          mobileBackHref="/"
          mobileActions={
            <AgentBarActions
              chats={MV_CHATS}
              onNewChat={focusComposer}
              onOpen={(c) => {
                if (c.project) return openProject(c.project);
                requireLogin(() => {
                  patchCompose({ description: c.title });
                  router.push(localePath(locale, "/mv/agent"));
                });
              }}
            />
          }
          className={`room-navbar__top--tight shorts-page__bar-top${
            barTitled ? " shorts-page__bar-top--titled" : ""
          }`}
        />
      </div>
      <div className="shorts-page mv-landing">
        <div ref={topRef} className="shorts-page__top">
          <section className="agent-composer agent-composer--shorts">
            <div className="agent-composer__intro">
              <h1 className="tool-selector-v3__heading agent-composer__heading">AI Music Video</h1>
              <p className="agent-composer__lede mv-landing__lede">
                Describe your idea — the Agent plans the style, story and storyboard with you.
              </p>
              <p className="mv-landing__studio">
                <span>Rather skip the chat?</span>
                <Link href={localePath(locale, "/mv/room")} className="mv-landing__studio-btn">
                  Try Studio
                  <DpIcon name="ic_arrow_right" className="mv-landing__studio-icon" />
                </Link>
              </p>
            </div>
            <div className="agent-composer__card">
              <MvInput
                inputRef={inputRef}
                guide={guide}
                onGuide={setGuide}
                onShowTemplates={() =>
                  tplRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              />
            </div>
          </section>
        </div>

        <section className="shorts-recent" aria-labelledby="mv-recent-title">
          <div className="section-header">
            <h2 id="mv-recent-title" className="section-header__title">
              Recent Creation
            </h2>
            <Link href={localePath(locale, "/history?tab=mv")} className="section-header__see-all">
              See all
              <DpIcon name="ic_chevron-right" className="section-header__see-all-icon" />
            </Link>
          </div>
          <div className="shorts-recent__list">
            {RECENT_MV_PROJECTS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="shorts-recent__item"
                onClick={() => openProject(p.id)}
              >
                <img className="shorts-recent__thumb" src={p.poster} alt="" />
                <span className="shorts-recent__meta">
                  <b>{p.title}</b>
                  <span>{p.meta}</span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <TemplateGrid sectionRef={tplRef} onUse={useTemplate} />

        <div className={`shorts-dock${docked ? " shorts-dock--on" : ""}`} inert={!docked}>
          <button type="button" className="shorts-dock__bar" onClick={focusComposer}>
            <DpIcon name="ic_video_ai" className="shorts-dock__icon" />
            <span className="shorts-dock__text">Describe your music video idea…</span>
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

const ALL = "All";
const TABS = [ALL, ...MV_TEMPLATE_CATEGORIES];

function TemplateGrid({
  sectionRef,
  onUse,
}: {
  sectionRef: React.RefObject<HTMLElement | null>;
  onUse: (tpl: TemplateOption) => void;
}) {
  const navRef = useEdgeFade<HTMLDivElement>();
  const [tab, setTab] = useState<string>(ALL);
  const [preview, setPreview] = useState<TemplateOption | null>(null);
  const shown = tab === ALL ? TEMPLATES : TEMPLATES.filter((t) => t.category === tab);

  return (
    <section ref={sectionRef} className="mv-landing__tpl" aria-labelledby="mv-tpl-title">
      <div className="section-header">
        <h2 id="mv-tpl-title" className="section-header__title">
          Templates
        </h2>
      </div>
      <div
        ref={navRef}
        className="tabs mv-landing__chips edge-fade"
        role="tablist"
        aria-label="Template categories"
      >
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={`tabs__tab${tab === t ? " tabs__tab--active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="mv-landing__grid">
        {shown.map((t) => (
          <ExploreTile
            key={t.id}
            title={t.name}
            sub={t.category}
            product="mv"
            poster={t.cover}
            video={t.video}
            onUse={() => onUse(t)}
            onPlay={() => setPreview(t)}
          />
        ))}
      </div>
      <StylePreviewDialog
        card={
          preview
            ? {
                id: preview.id,
                title: preview.name,
                subtitle: preview.category,
                thumbnail: preview.cover,
                video: preview.video,
              }
            : null
        }
        onClose={() => setPreview(null)}
        onUse={() => {
          const t = preview;
          setPreview(null);
          if (t) onUse(t);
        }}
      />
    </section>
  );
}
