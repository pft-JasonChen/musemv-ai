"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { DpIcon } from "@/components/ui/DpIcon";
import { HoverCta } from "@/components/ui/HoverCta";
import { StylePreviewDialog } from "./StylePreviewDialog";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useToast } from "@/components/ui/Toast";
import { GuideHint } from "@/components/agent/GuideHint";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { revealInRow } from "@/lib/revealInRow";
import {
  HOT_SKILLS,
  NOT_IN_DEMO,
  SHORTS_SKILL_GROUPS,
  SKILL_OF,
  TEMPLATE_TABS,
  type AgentFlowId,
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
const CREATOR_ROWS = TEMPLATE_TABS.find((t) => t.id === "creator")!.rows;
const MARKETER_CARDS = uniqueCards(TEMPLATE_TABS.find((t) => t.id === "marketer")!.rows);
/** AI Shorts' two groups and their level-2 tabs. Creator keeps `/shorts`'
 *  categories; Marketing's tabs are the composer's own Marketing Shorts skills
 *  (product owner, 2026-12-24), each holding the cards `SKILL_OF` gives it. */
const GROUP_ROWS: Record<"creator" | "marketing", { title: string; cards: TemplateCard[] }[]> = {
  creator: CREATOR_ROWS,
  marketing: SHORTS_SKILL_GROUPS.find((g) => g.id === "marketing")!
    .skills.map((skill) => ({
      title: skill,
      cards: MARKETER_CARDS.filter((c) => SKILL_OF[c.slug] === skill),
    }))
    .filter((r) => r.cards.length > 0),
};
const isGroup = (p: Product): p is "creator" | "marketing" => p === "creator" || p === "marketing";
/** Products with a level-2 row: the two Shorts groups and Music Video. */
const hasSub = (p: Product) => isGroup(p) || p === "mv";
/** A level-2 row's tabs, "All" first. */
const subTabs = (p: Product) => [
  ALL,
  ...(p === "mv"
    ? [...MV_TEMPLATE_CATEGORIES]
    : isGroup(p)
      ? GROUP_ROWS[p].map((r) => r.title)
      : []),
];
const ALL = "all";
/** What a skill card's subtitle says: its composer skill ("Product Showcase
 *  Ad", "Dance Video", …; product owner, 2026-12-24 — it was the `/shorts`
 *  category), else — Drama, which the composer has no skill for — its
 *  category. `Hot` is a pick list, so it is skipped. */
const CATEGORY_OF = new Map(
  TEMPLATE_TABS.flatMap((t) => t.rows).flatMap((r) => r.cards.map((c) => [c.slug, r.title])),
);
const subtitleOf = (c: TemplateCard) => SKILL_OF[c.slug] ?? CATEGORY_OF.get(c.slug) ?? c.label;

type Tile =
  | { kind: "mv"; key: string; tpl: TemplateOption }
  | { kind: "shorts"; key: string; card: TemplateCard };

export function ExploreRow({
  onTemplate,
  onSkill,
}: {
  /** "Use Template": take a Music Video template into `/mv/room`. */
  onTemplate: (tpl: TemplateOption) => void;
  onSkill: (flow: AgentFlowId) => void;
}) {
  const [product, setProduct] = useState<Product>("featured");
  const [category, setCategory] = useState(ALL);
  const { show: showToast, toast } = useToast(3600);
  // The card whose ▶ was pressed: its preview opens in the shared dialog.
  const [preview, setPreview] = useState<{
    card: HeroCard;
    kind: "mv" | "shorts";
    flow?: AgentFlowId;
    tpl?: TemplateOption;
  } | null>(null);
  /** A skill with no flow is a catalogue card: tell testers it is out of the
   *  demo's scope rather than leave the click silent. */
  const startSkill = (flow?: AgentFlowId) => (flow ? onSkill(flow) : showToast(NOT_IN_DEMO));
  const chipsRef = useEdgeFade<HTMLDivElement>();
  // The sub-chip row only exists for a group and holds that group's categories,
  // so its fade is re-attached when the group changes.
  const subRef = useEdgeFade<HTMLDivElement>(hasSub(product) ? product : null);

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
    if (isGroup(product)) {
      const rows = GROUP_ROWS[product];
      if (category !== ALL) {
        const row = rows.find((r) => r.title === category);
        return (row?.cards ?? []).map<Tile>((c, i) => ({
          kind: "shorts",
          key: `${c.slug}-${i}`,
          card: c,
        }));
      }
      // The whole group: each skill once.
      return uniqueCards(rows).map<Tile>((c) => ({ kind: "shorts", key: c.slug, card: c }));
    }
    // Pairs only: the room has more templates than Hot has skills, and a
    // tail of Music Video cards would make Featured one product again.
    const out: Tile[] = [];
    for (let i = 0; i < Math.min(mv.length, shorts.length); i++) out.push(mv[i], shorts[i]);
    return out;
  }, [product, category, mv, shorts]);

  return (
    <section className="shorts-tpl home-explore">
      <SectionHeader
        title="Quick Start"
        mobileTitle="Quick Start"
        seeAllHref={isGroup(product) ? "/shorts" : undefined}
      />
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
              // "All" is first in the sub row; a new group starts at its start.
              if (subRef.current) subRef.current.scrollLeft = 0;
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
      {/* Level 2: the open group's (or Music Video's) categories, "All" first. */}
      {hasSub(product) && (
        <div
          ref={subRef}
          className="home-explore__sub edge-fade"
          role="tablist"
          aria-label={`${PRODUCTS.find((c) => c.id === product)!.label} categories`}
        >
          {subTabs(product).map((id) => (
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
        key={`${product}:${hasSub(product) ? category : ""}`}
        label={PRODUCTS.find((c) => c.id === product)!.label}
      >
        {tiles.map((t) =>
          t.kind === "mv" ? (
            <ExploreTile
              key={t.key}
              title={t.tpl.name}
              sub={t.tpl.category}
              product="mv"
              poster={t.tpl.cover}
              video={t.tpl.video}
              cta="Use Template"
              live
              onUse={() => onTemplate(t.tpl)}
              onPlay={() =>
                setPreview({
                  kind: "mv",
                  tpl: t.tpl,
                  card: {
                    id: t.tpl.id,
                    title: t.tpl.name,
                    subtitle: t.tpl.category,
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
              sub={subtitleOf(t.card)}
              product="shorts"
              poster={t.card.poster}
              video={t.card.video}
              cta="Use Skill"
              live={!!t.card.flow}
              onUse={() => startSkill(t.card.flow)}
              onPlay={() =>
                setPreview({
                  kind: "shorts",
                  flow: t.card.flow,
                  card: {
                    id: t.card.slug,
                    title: t.card.label,
                    subtitle: subtitleOf(t.card),
                    thumbnail: t.card.poster,
                    video: t.card.video,
                  },
                })
              }
            />
          ),
        )}
      </RailFrame>
      {toast}
      <StylePreviewDialog
        card={preview?.card ?? null}
        useLabel={preview?.kind === "shorts" ? "Use this Skill" : "Use this Template"}
        onClose={() => setPreview(null)}
        onUse={() => {
          const was = preview;
          setPreview(null);
          if (was?.kind === "shorts") startSkill(was.flow);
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
function ExploreTile({
  title,
  sub,
  poster,
  video,
  cta,
  product,
  live,
  onUse,
  onPlay,
}: {
  title: string;
  sub: string;
  poster: string;
  video?: string;
  cta: string;
  product: "mv" | "shorts";
  /** Starts something today (a Music Video style, or a skill with a demo). */
  live: boolean;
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
          <HoverCta label={cta} onClick={onUse} />
          <button
            type="button"
            className="hover-cta-play"
            aria-label={`Play ${title}`}
            onClick={onPlay}
          >
            <DpIcon name="ic_play" className="hover-cta-play__icon" />
          </button>
        </div>
        {live && product === "shorts" && <GuideHint show />}
      </span>
    </div>
  );
}
