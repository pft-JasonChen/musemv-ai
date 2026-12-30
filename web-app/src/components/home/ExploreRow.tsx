"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { DpIcon } from "@/components/ui/DpIcon";
import { HoverCta } from "@/components/ui/HoverCta";
import { StylePreviewDialog } from "./StylePreviewDialog";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { revealInRow } from "@/lib/revealInRow";
import {
  HOT_SKILLS,
  TEMPLATE_TABS,
  type ShortsSkillGroupId,
  type TemplateCard,
} from "@/lib/agent/content";
import type { HeroCard } from "./HeroBannerSectionV3";
import { MV_TEMPLATE_CATEGORIES, TEMPLATES, type TemplateOption } from "@/lib/mv/mock";
import { RailFrame } from "./ShortsTemplates";

/**
 * Home's Explore row (home redesign, 2026-11-26): one row that mixes Music
 * Video styles and AI Shorts skills, so the first thing under the composer is
 * not any one product's catalogue (CEO feedback: Home leaned on AI Shorts).
 * It no longer follows the composer's tab.
 *
 * TWO LEVELS OF CHIPS (design critique, 2026-11-27). Level 1 names what you
 * get: Featured · Music Video · Creator Shorts · Marketing Shorts (product
 * owner, 2026-12-03; were "… Video") — the same names as the composer's
 * pills, so a group is called one thing in both places. "… Templates" /
 * "… Skills" suffixes were tried the same day and dropped as too long; each
 * card's product icon already says which kind it is. Featured stays as the
 * default: it is the only cross-product chip. The two Shorts chips are AI Shorts' two groups (the
 * Creator / Marketer split its catalogue already has). Level 2 — that group's own
 * categories, "All" first — shows only under the two Shorts chips.
 * A single flat row had 12 of its 14 chips from one product and mixed products
 * with categories. "Featured" is the cross-product mix (Music Video styles +
 * the Hot skills), so there is no "Hot" chip and no "All" at level 1.
 * Music Video gets its own level 2 too (product owner, 2026-12-24): its
 * templates' looks (`MV_TEMPLATE_CATEGORIES`), "All" first, and each Music
 * Video card's subtitle is that category, as a skill card's is its own.
 *
 * Both kinds are drawn as the AI Shorts skill card (4:3, the shared `Card`,
 * `.shorts-card`) so the row has one shape; a small product icon on every card
 * says which product it belongs to, and the subtitle is the card's category
 * (a Music Video look) or composer skill (AI Shorts). Song styles are NOT here
 * (product owner).
 *
 * A Music Video card opens the style preview (the parent shows it, and "Use
 * Style" loads it into the composer); a skill card starts its Agent flow when it
 * has one — the same two live demos as before — and is otherwise inert.
 *
 * Title names which product each kind belongs to ("Styles" are Music Video's,
 * "Skills" AI Shorts'). Copy is a placeholder.
 */
type Product = "featured" | "mv" | "creator" | "marketing";
const PRODUCTS: { id: Product; label: string }[] = [
  { id: "featured", label: "Featured" },
  { id: "mv", label: "Music Video" },
  { id: "creator", label: "Creator Shorts" },
  { id: "marketing", label: "Marketing Shorts" },
];
/** Each catalogue skill once, in `/shorts` order (a rail repeats its slugs
 *  to fill itself). */
const uniqueCards = (rows: { cards: TemplateCard[] }[]) => {
  const seen = new Set<string>();
  return rows.flatMap((r) => r.cards).filter((c) => !seen.has(c.slug) && seen.add(c.slug));
};
/** AI Shorts' two groups, each one flat list (PRD QS-2: no sub-tabs under
 *  Creator Shorts or Marketing Shorts). */
const GROUP_CARDS: Record<ShortsSkillGroupId, TemplateCard[]> = {
  creator: uniqueCards(TEMPLATE_TABS.find((t) => t.id === "creator")!.rows),
  marketing: uniqueCards(TEMPLATE_TABS.find((t) => t.id === "marketer")!.rows),
};
const groupOf = (slug: string): ShortsSkillGroupId =>
  GROUP_CARDS.marketing.some((c) => c.slug === slug) ? "marketing" : "creator";
const isGroup = (p: Product): p is ShortsSkillGroupId => p === "creator" || p === "marketing";
const ALL = "all";
/** Only Music Video has a level-2 row (PRD QS-1/QS-3), "All" first. */
const MV_SUB_TABS = [ALL, ...MV_TEMPLATE_CATEGORIES];
/** The small text under a card's name says which type it is (PRD QS-4), never
 *  a skill name. */
const TYPE_LABEL = { mv: "Music Video", shorts: "AI Shorts" } as const;

type Tile =
  | { kind: "mv"; key: string; tpl: TemplateOption }
  | { kind: "shorts"; key: string; card: TemplateCard };

export function ExploreRow({
  onTemplate,
  onShorts,
  mvRequest = 0,
}: {
  /** "Use" on a Music Video card: its prompt goes into the composer (QS-7). */
  onTemplate: (tpl: TemplateOption) => void;
  /** "Use" on an AI Shorts card: the composer opens that card's group (QS-7). */
  onShorts: (card: TemplateCard, group: ShortsSkillGroupId) => void;
  /** Bumped by the MV composer's "Show me templates": switch to Music Video,
   *  All. Adjusted during render, not in an effect. */
  mvRequest?: number;
}) {
  const [product, setProduct] = useState<Product>("featured");
  const [category, setCategory] = useState(ALL);
  const [seenRequest, setSeenRequest] = useState(mvRequest);
  if (seenRequest !== mvRequest) {
    setSeenRequest(mvRequest);
    setProduct("mv");
    setCategory(ALL);
  }
  // The card that was clicked: its preview opens in the shared dialog (QS-6).
  const [preview, setPreview] = useState<{
    card: HeroCard;
    tpl?: TemplateOption;
    shorts?: TemplateCard;
  } | null>(null);
  const pickShorts = (c: TemplateCard) => onShorts(c, groupOf(c.slug));
  const chipsRef = useEdgeFade<HTMLDivElement>();
  const subRef = useEdgeFade<HTMLDivElement>(product === "mv" ? product : null);

  const { mv, shorts } = useMemo(() => {
    const seen = new Set<string>();
    return {
      // The room's own templates (product owner, 2026-12-07), so a card's
      // "Use Template" lands in `/mv/room` with that template applied.
      mv: TEMPLATES.map<Tile>((t) => ({ kind: "mv", key: t.id, tpl: t })),
      // `HOT_SKILLS` repeats its slugs to fill a rail; a mixed row wants each once.
      shorts: HOT_SKILLS.cards
        .filter((c) => !seen.has(c.slug) && seen.add(c.slug))
        .map<Tile>((c) => ({ kind: "shorts", key: c.slug, card: c })),
    };
  }, []);

  // Featured: one of each in turn, so neither product runs on.
  const tiles = useMemo(() => {
    if (product === "mv")
      return category === ALL
        ? mv
        : mv.filter((t) => t.kind === "mv" && t.tpl.category === category);
    if (isGroup(product))
      return GROUP_CARDS[product].map<Tile>((c) => ({ kind: "shorts", key: c.slug, card: c }));
    // Pairs only: the room has more templates than Hot has skills, and a
    // tail of Music Video cards would make Featured one product again.
    const out: Tile[] = [];
    for (let i = 0; i < Math.min(mv.length, shorts.length); i++) out.push(mv[i], shorts[i]);
    return out;
  }, [product, category, mv, shorts]);

  return (
    <section className="shorts-tpl home-explore">
      {/* No See all (QS-11). */}
      <SectionHeader title="Quick Start" mobileTitle="Quick Start" />
      <div
        ref={chipsRef}
        className="tabs shorts-tpl__cats edge-fade"
        role="tablist"
        aria-label="Explore"
      >
        {PRODUCTS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={product === c.id}
            className={`tabs__tab${product === c.id ? " tabs__tab--active" : ""}`}
            onClick={(e) => {
              revealInRow(e.currentTarget);
              setProduct(c.id);
              setCategory(ALL);
              // Back to "All" on every switch (QS-1).
              if (subRef.current) subRef.current.scrollLeft = 0;
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      {/* Level 2: Music Video's categories, "All" first. */}
      {product === "mv" && (
        <div
          ref={subRef}
          className="home-explore__sub edge-fade"
          role="tablist"
          aria-label="Music Video categories"
        >
          {MV_SUB_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={category === id}
              className={`home-explore__sub-tab${category === id ? " home-explore__sub-tab--on" : ""}`}
              onClick={(e) => {
                revealInRow(e.currentTarget);
                setCategory(id);
              }}
            >
              {id === ALL ? "All" : id}
            </button>
          ))}
        </div>
      )}
      {/* Keyed by selection so a new set starts scrolled to its first card. */}
      <RailFrame
        key={`${product}:${product === "mv" ? category : ""}`}
        label={PRODUCTS.find((c) => c.id === product)!.label}
      >
        {tiles.map((t) =>
          t.kind === "mv" ? (
            <ExploreTile
              key={t.key}
              title={t.tpl.name}
              sub={TYPE_LABEL.mv}
              product="mv"
              poster={t.tpl.cover}
              video={t.tpl.video}
              onUse={() => onTemplate(t.tpl)}
              onPlay={() =>
                setPreview({
                  tpl: t.tpl,
                  card: {
                    id: t.tpl.id,
                    title: t.tpl.name,
                    subtitle: TYPE_LABEL.mv,
                    thumbnail: t.tpl.cover,
                    video: t.tpl.video,
                  },
                })
              }
            />
          ) : (
            <ExploreTile
              key={t.key}
              title={t.card.label}
              sub={TYPE_LABEL.shorts}
              product="shorts"
              poster={t.card.poster}
              video={t.card.video}
              onUse={() => pickShorts(t.card)}
              onPlay={() =>
                setPreview({
                  shorts: t.card,
                  card: {
                    id: t.card.slug,
                    title: t.card.label,
                    subtitle: TYPE_LABEL.shorts,
                    thumbnail: t.card.poster,
                    video: t.card.video,
                  },
                })
              }
            />
          ),
        )}
      </RailFrame>
      <StylePreviewDialog
        card={preview?.card ?? null}
        useLabel="Use this template"
        onClose={() => setPreview(null)}
        onUse={() => {
          const was = preview;
          setPreview(null);
          if (was?.shorts) pickShorts(was.shorts);
          else if (was?.tpl) onTemplate(was.tpl);
        }}
      />
    </section>
  );
}

/** `ShortsTemplates`' `SkillTile`, for either product. Hover shows the pill
 *  CTA with a ▶ beside it (the Music Video strip's pairing). The CTA uses the
 *  card right away; the ▶ — and a click anywhere else on the card — opens the
 *  preview, where "Use this Style / Skill" confirms it (product owner,
 *  2026-11-27). Two real buttons cannot live inside a button, so the tile is a
 *  div, with an invisible full-card button under the controls so a tap on a
 *  touch screen (no hover) opens the preview too. That button is not a tab stop:
 *  the ▶ is the keyboard route to the same preview. */
export function ExploreTile({
  title,
  sub,
  poster,
  video,
  product,
  onUse,
  onPlay,
}: {
  title: string;
  sub: string;
  poster: string;
  video?: string;
  product: "mv" | "shorts";
  onUse: () => void;
  onPlay: () => void;
}) {
  return (
    <div className="shorts-card shorts-card--live">
      <span className="shorts-card__media">
        <Card flat43 title={title} subtitle={sub} coverImage={poster} coverVideo={video} />
        <button
          type="button"
          className="home-explore__hit"
          tabIndex={-1}
          aria-hidden="true"
          onClick={onPlay}
        />
        {/* Which product — an icon, so the subtitle can stay the
            category. Decoration: the CTA's name says it. */}
        <span className="home-explore__badge" aria-hidden="true">
          <DpIcon
            name={product === "mv" ? "ic_video_ai" : "ic_video_shorts"}
            className="home-explore__badge-icon"
          />
        </span>
        <div className="hover-cta-group">
          {/* "Use" — never "skill" or "template" on the card (QS-5). */}
          <HoverCta label="Use" ariaLabel={`Use ${title}`} onClick={onUse} />
          <button
            type="button"
            className="hover-cta-play"
            aria-label={`Play ${title}`}
            onClick={onPlay}
          >
            <DpIcon name="ic_play" className="hover-cta-play__icon" />
          </button>
        </div>
      </span>
    </div>
  );
}
