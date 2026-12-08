"use client";

import { useEffect, useRef, useState } from "react";
import { MvSheet } from "./MvSheet";
import { TemplateTile } from "./TemplateTile";
import { RowArrows } from "./RowArrows";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { useEdgeFadeY } from "@/components/agent/useEdgeFadeY";
import { revealInRow } from "@/lib/revealInRow";
import { useMediaQuery } from "@/lib/ssr";
import { TEMPLATES, type TemplateOption } from "@/lib/mv/mock";

/** Tablet and phone: one main display and a thumbnail row. Desktop: the grid. */
const COMPACT_QUERY = "(max-width: 1023px)";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The template whose prompt is in the description right now, if any. */
  selectedId: string | null;
  /** A template tapped on the page row (tablet / phone) to open the sheet ON: marked
   *  and shown. Null when it was opened with "See all", which starts from `selectedId`. */
  initialId?: string | null;
  /** `"compact"` forces the main-display layout at every width (Home's picker, product
   *  owner 2026-11-30); the default switches by width — grid on desktop. */
  layout?: "auto" | "compact";
  /** Apply confirmed with the marked template. Only fires on Apply (which is
   *  disabled while nothing is marked); closing the sheet discards. */
  onApply: (template: TemplateOption) => void;
}

/**
 * "See all" for `/mv/room`'s Start-from-a-Template row (product owner,
 * 2026-11-27): every template at once, as the same 4:3 tiles the row uses.
 *
 * Tapping a tile only MARKS it (tap the marked one again to clear it); the
 * description is not touched until Apply, which is disabled while nothing is
 * marked (product owner, 2026-11-27), and closing the sheet discards the mark.
 * Apply is a header check on phones (`MvSheet`'s `confirm`) and the gradient CTA
 * below on desktop and tablet.
 *
 * On tablet and phone the page's own row opens this sheet instead of applying (a tap on
 * a tile there passes `initialId`), so the template is looked at, then applied.
 *
 * TWO LAYOUTS (product owner, 2026-11-30). Desktop is the grid. Tablet and phone
 * have no hover to preview with, so they get the earlier Template sheet's shape: one
 * main display of the template last tapped (its clip, playing) over a single row of the
 * same 4:3 tiles with the tick on the marked one. The display follows the last tap
 * whether that tap marked or cleared a tile. Sizing: `.mv-template-list*` in
 * `designer-overrides.css`; the tiles are the row's own `.mv-create__tpl*`.
 */
export function TemplateListSheet({
  open,
  onClose,
  selectedId,
  initialId = null,
  layout = "auto",
  onApply,
}: Props) {
  const narrow = useMediaQuery(COMPACT_QUERY);
  const compact = layout === "compact" || narrow;

  // The mark starts as whatever is applied each time the sheet opens, and the main
  // display on that template (or the first). Adjusted during render, not in an effect
  // (`react-hooks/set-state-in-effect`).
  const startId = initialId ?? selectedId;
  const [pendingId, setPendingId] = useState<string | null>(startId);
  const [shownId, setShownId] = useState<string>(startId ?? TEMPLATES[0].id);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setPendingId(startId);
      setShownId(startId ?? TEMPLATES[0].id);
    }
  }

  const marked = TEMPLATES.find((t) => t.id === pendingId) ?? null;
  const shown = TEMPLATES.find((t) => t.id === shownId) ?? TEMPLATES[0];
  const apply = () => {
    if (marked) onApply(marked);
  };

  // ── Desktop grid ──
  const gridRef = useRef<HTMLDivElement>(null);
  // Fades the grid at whichever edge has more to scroll to (product owner, 2026-11-27).
  // Only the desktop grid scrolls; the compact layout fits and must not be masked.
  const bodyRef = useEdgeFadeY<HTMLDivElement>(open && !compact);
  // Opening on a long list with the applied template below the fold: scroll the
  // sheet so it is in view.
  useEffect(() => {
    if (!open || compact) return;
    gridRef.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [open, compact]);

  // ── Tablet / phone row ──
  const rowRef = useEdgeFade<HTMLDivElement>(open && compact);
  // Opening on the main display's template: centre it in the row.
  useEffect(() => {
    if (!open || !compact) return;
    const i = TEMPLATES.findIndex((t) => t.id === (startId ?? TEMPLATES[0].id));
    (rowRef.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({
      block: "nearest",
      inline: "center",
    });
    // Run on open only; the row's own taps reveal their tile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, compact]);

  const reduceMotion =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  return (
    <MvSheet
      open={open}
      onClose={onClose}
      label="All templates"
      title="Templates"
      variant="mv-template-list"
      // Phones: Apply is the check in the sheet's header, top right (product owner,
      // 2026-11-27) — `MvSheet` draws it only on a phone. Desktop and tablet get the
      // button below instead, and the sheet's own Cancel / Confirm footer is hidden in
      // CSS so the two do not double up.
      confirm={{ onConfirm: apply, disabled: !marked, ariaLabel: "Apply" }}
    >
      <div
        ref={bodyRef}
        className={`mv-sheet__body${compact ? " mv-template-list__body--compact" : ""}`}
      >
        {compact ? (
          <>
            <div className="mv-template-list__stage">
              {shown.video && !reduceMotion ? (
                <video
                  key={shown.id}
                  className="mv-template-list__stage-media"
                  src={shown.video}
                  poster={shown.cover}
                  autoPlay
                  muted
                  loop
                  playsInline
                  aria-label={shown.name}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="mv-template-list__stage-media" src={shown.cover} alt={shown.name} />
              )}
            </div>
            {/* Previous / Next on hover (product owner, 2026-12-08), as /mv/room's rows:
                the wrapper carries the row's sideways bleed (so the faded ends stay at
                the sheet's edges); the arrows line up with the display above. */}
            <div className="mv-create__row-wrap mv-template-list__row-wrap">
              <div ref={rowRef} className="mv-create__tpl-row mv-template-list__row edge-fade">
                {TEMPLATES.map((t) => {
                  const on = pendingId === t.id;
                  return (
                    <TemplateTile
                      key={t.id}
                      template={t}
                      on={on}
                      previewOnHover={false}
                      motion={false}
                      onClick={(e) => {
                        revealInRow(e.currentTarget);
                        setShownId(t.id);
                        setPendingId(on ? null : t.id);
                      }}
                    />
                  );
                })}
              </div>
              <RowArrows rowRef={rowRef} />
            </div>
          </>
        ) : (
          <div ref={gridRef} className="mv-template-list__grid">
            {TEMPLATES.map((t) => {
              const on = pendingId === t.id;
              return (
                <TemplateTile
                  key={t.id}
                  template={t}
                  on={on}
                  onClick={() => setPendingId(on ? null : t.id)}
                />
              );
            })}
          </div>
        )}
      </div>
      <div className="mv-template-list__actions">
        <button
          type="button"
          className="button button--large button--primary"
          disabled={!marked}
          onClick={apply}
        >
          <span className="button__label">Apply</span>
        </button>
      </div>
    </MvSheet>
  );
}
