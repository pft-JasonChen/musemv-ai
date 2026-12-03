"use client";

import { useEffect, useRef } from "react";
import { TEMPLATES, type TemplateOption } from "@/lib/mv/mock";
import { DpIcon } from "@/components/ui/DpIcon";
import { TemplateTile } from "./TemplateTile";

/**
 * `/mv/room`'s right rail on desktop (product owner, 2026-12-03): the templates,
 * in place of My Creations (which `/history` already lists). Below 1024px the
 * rail is hidden (`.mv-create__side`) and the panel's own template row stays.
 *
 * Why the rail, and how it is laid out for that:
 *  · It is sticky, so the whole catalogue stays beside the form while the
 *    user fills it in — a template can be tried at any point, not only when
 *    the page is scrolled to one row.
 *  · Every template at once, two per row at the clips' 4:3, scrolling inside
 *    the rail. No horizontal row to page through, no "See all" for a list
 *    that is already all there. Hover plays the clip (`TemplateTile`).
 *  · "See all" (Home's own `section-header__see-all`) opens the Templates
 *    sheet: the big preview and the prompt, the closer look a 176px tile
 *    cannot give. The applied template is the ringed tile here and the chip
 *    (with its ✕) in the Idea box — no extra line under the title (product
 *    owner, 2026-12-03).
 */
export function TemplateRail({
  selectedId,
  onPick,
  onSeeAll,
}: {
  selectedId: string | null;
  /** A tile click: apply it, or unselect it when it is the applied one. */
  onPick: (t: TemplateOption) => void;
  onSeeAll: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  // Fade the list's top / bottom edge while there is more to scroll that way —
  // the vertical twin of the rows' `.edge-fade`.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const update = () => {
      const t = el.scrollTop > 2;
      const b = el.scrollHeight - el.clientHeight - el.scrollTop > 2;
      el.dataset.fade = `${t ? "t" : ""}${b ? "b" : ""}`;
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  // However a template got applied (here, the sheet, or carried in from Home),
  // its tile is scrolled into the list's view. The list only — never the page.
  useEffect(() => {
    const list = listRef.current;
    const tile = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!list || !tile) return;
    const top = tile.offsetTop - list.offsetTop;
    const bottom = top + tile.offsetHeight;
    const pad = 48; // clear of the faded edge
    if (top < list.scrollTop + pad) list.scrollTop = Math.max(0, top - pad);
    else if (bottom > list.scrollTop + list.clientHeight - pad)
      list.scrollTop = bottom - list.clientHeight + pad;
  }, [selectedId]);

  return (
    <aside className="mv-create__side mv-tpl-rail" aria-label="Templates">
      <div className="mv-create__side-header">
        <p className="mv-create__side-title">Templates</p>
        <button
          type="button"
          className="section-header__see-all mv-create__see-all"
          onClick={onSeeAll}
        >
          See all
          <DpIcon name="ic_chevron-right" className="section-header__see-all-icon" />
        </button>
      </div>
      <div ref={listRef} className="mv-tpl-rail__list">
        {TEMPLATES.map((t) => (
          <TemplateTile
            key={t.id}
            template={t}
            on={t.id === selectedId}
            onClick={() => onPick(t)}
          />
        ))}
      </div>
    </aside>
  );
}
