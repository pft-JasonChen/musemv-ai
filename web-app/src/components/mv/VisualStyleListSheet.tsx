"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { MvSheet } from "./MvSheet";
import { useEdgeFadeY } from "@/components/agent/useEdgeFadeY";
import { VISUAL_STYLES } from "@/lib/mv/mock";

type Sample = (typeof VISUAL_STYLES)[number];

interface Props {
  open: boolean;
  onClose: () => void;
  /** The sample selected in the row right now, if any. */
  selectedUrl: string | null;
  /** Apply confirmed with the marked sample. Only fires on Apply (disabled while nothing is
   *  marked); closing the sheet discards. */
  onApply: (sample: Sample) => void;
}

/**
 * "See all" for `/mv/room`'s Visual Style row (product owner, 2026-11-30): every sample
 * image at once. Same shape as the Templates and Characters sheets — tap marks one (tap it
 * again to clear), nothing reaches the row until Apply, closing discards — and their shell,
 * Apply button and bottom fade (`.mv-template-list*`). Apply is the header check on phones.
 */
export function VisualStyleListSheet({ open, onClose, selectedUrl, onApply }: Props) {
  // Starts from the selected sample each time it opens — adjusted during render, not in
  // an effect (`react-hooks/set-state-in-effect`).
  const [pendingUrl, setPendingUrl] = useState<string | null>(selectedUrl);
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) setPendingUrl(selectedUrl);
  }

  const bodyRef = useEdgeFadeY<HTMLDivElement>(open);
  const marked = VISUAL_STYLES.find((s) => s.url === pendingUrl) ?? null;
  const apply = () => {
    if (marked) onApply(marked);
  };

  return (
    <MvSheet
      open={open}
      onClose={onClose}
      label="All style references"
      title="Style Reference"
      variant="mv-template-list"
      confirm={{ onConfirm: apply, disabled: !marked, ariaLabel: "Apply" }}
    >
      <div ref={bodyRef} className="mv-sheet__body">
        <div className="mv-template-list__grid">
          {VISUAL_STYLES.map((s) => {
            const on = pendingUrl === s.url;
            return (
              <button
                key={s.url}
                type="button"
                className={`mv-create__tpl${on ? " mv-create__tpl--active mv-create__tpl--checked" : ""}`}
                aria-pressed={on}
                onClick={() => setPendingUrl(on ? null : s.url)}
              >
                <img src={s.url} alt="" className="mv-create__tpl-thumb" />
                <span className="mv-create__tpl-check" aria-hidden="true" />
                <span className="mv-create__tpl-name">{s.name}</span>
              </button>
            );
          })}
        </div>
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
