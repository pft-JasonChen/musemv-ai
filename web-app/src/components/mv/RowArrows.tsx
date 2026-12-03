"use client";

import { useEffect, useState, type RefObject } from "react";
import { IconButton } from "@/components/ui/IconButton";

/**
 * Previous / Next for one of the MV room's horizontal rows — Template, Sample
 * Characters and Style Reference (product owner, 2026-12-02). Each arrow is
 * rendered only while the row can still scroll that way, and a click steps by
 * the row's visible width, the same "page" step Home's rails use
 * (`NewMVsSection.tsx`, YMW260909P0008).
 *
 * The parent must wrap the scroller in `.mv-create__row-wrap` (position:
 * relative) and render this as the scroller's sibling, not its child — inside
 * the scroller the buttons would scroll away and fall under its `.edge-fade`
 * mask. Shown on hover, like Home's rails; hidden on touch-only devices, where
 * the row is swiped (designer-overrides.css).
 */
export function RowArrows({
  rowRef,
  prevClass = "mv-create__row-prev",
  nextClass = "mv-create__row-next",
}: {
  rowRef: RefObject<HTMLElement | null>;
  /** Wrapper classes — another block's own arrow skin (e.g. Home's `.new-mvs__previous`). */
  prevClass?: string;
  nextClass?: string;
}) {
  const [edges, setEdges] = useState({ back: false, forward: false });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => {
      const max = row.scrollWidth - row.clientWidth;
      const back = row.scrollLeft > 2;
      const forward = max - row.scrollLeft > 2;
      setEdges((e) => (e.back === back && e.forward === forward ? e : { back, forward }));
    };
    update();
    row.addEventListener("scroll", update, { passive: true });
    // Belt and braces, as Home's rails do: a window resize re-measures even when
    // the observer below is late (it waits for a rendered frame).
    window.addEventListener("resize", update);
    // Tiles are added and removed (an uploaded style, a picked template's own
    // tile), and their widths follow the row's — watch both.
    const ro = new ResizeObserver(update);
    ro.observe(row);
    const mo = new MutationObserver(() => {
      ro.disconnect();
      ro.observe(row);
      for (const child of Array.from(row.children)) ro.observe(child);
      update();
    });
    mo.observe(row, { childList: true });
    for (const child of Array.from(row.children)) ro.observe(child);
    return () => {
      row.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro.disconnect();
      mo.disconnect();
    };
  }, [rowRef]);

  const step = (direction: -1 | 1) => {
    const row = rowRef.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth, behavior: "smooth" });
  };

  return (
    <>
      {edges.back && (
        <div className={prevClass}>
          <IconButton
            size="large"
            variant="ghost"
            icon="ic_arrow_left"
            label="Previous"
            onClick={() => step(-1)}
          />
        </div>
      )}
      {edges.forward && (
        <div className={nextClass}>
          <IconButton
            size="large"
            variant="ghost"
            icon="ic_arrow_right"
            label="Next"
            onClick={() => step(1)}
          />
        </div>
      )}
    </>
  );
}
