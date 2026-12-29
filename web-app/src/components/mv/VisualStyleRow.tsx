"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef } from "react";
import { DpIcon } from "@/components/ui/DpIcon";
import { useEdgeFade } from "@/components/agent/useEdgeFade";
import { RowArrows } from "./RowArrows";
import { revealInRow } from "@/lib/revealInRow";
import { VISUAL_STYLES, type TemplateOption } from "@/lib/mv/mock";
import { TemplateTile } from "./TemplateTile";

/** The user's own photo, in the first tile. */
export interface VisualStyleValue {
  url: string;
  name: string;
}

/**
 * `/mv/room`'s "Visual Style" row (product owner, 2026-11-30): reference images for the
 * look of the video — and ONE of them is selected at a time.
 *
 *  1. The user's own tile. Empty, it is the upload slot; filled, it shows their photo with
 *     the tick (top right, when selected) and a ✕ (bottom right) that deletes it.
 *  2. The applied template, as a tile of its own right beside it — dynamic: it is there
 *     only while a template is applied. It never replaces the user's photo.
 *  3. Our samples.
 *
 * Tapping a tile selects it and deselects whatever was selected; tapping the selected one
 * deselects it. One scroller, with the template row's tile size and edge fade.
 */
export function VisualStyleRow({
  value,
  template,
  customSelected,
  templateSelected,
  sampleUrl,
  onUpload,
  onToggleCustom,
  onToggleTemplate,
  onPickSample,
  onDelete,
}: {
  value: VisualStyleValue | null;
  /** The applied template, or null — its tile shows only while there is one. */
  template: TemplateOption | null;
  customSelected: boolean;
  templateSelected: boolean;
  /** The selected sample, or null. At most one of the three selections is set. */
  sampleUrl: string | null;
  onUpload: (file: File) => void;
  onToggleCustom: () => void;
  onToggleTemplate: () => void;
  onPickSample: (sample: { name: string; url: string } | null) => void;
  onDelete: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const fadeRef = useEdgeFade<HTMLDivElement>();
  // A sample picked from the "See all" sheet may be off-screen in this row: bring it in.
  useEffect(() => {
    if (!sampleUrl) return;
    const tile = fadeRef.current?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (tile) revealInRow(tile);
  }, [sampleUrl, fadeRef]);

  return (
    <>
      <div className="mv-create__row-wrap">
        <div ref={fadeRef} className="mv-create__tpl-row mv-create__tpl-row--compact edge-fade">
          {value ? (
            <div
              className={`mv-create__tpl mv-create__tpl--filled${
                customSelected ? " mv-create__tpl--active mv-create__tpl--checked" : ""
              }`}
            >
              {/* The tile is one button (select / deselect) and the ✕ a sibling over it —
                  never a button inside a button. */}
              <button
                type="button"
                className="mv-create__tpl-main"
                aria-pressed={customSelected}
                onClick={(e) => {
                  // The button sits inside the tile; the tile is the row's child.
                  const tile = e.currentTarget.parentElement;
                  if (tile) revealInRow(tile);
                  onToggleCustom();
                }}
              >
                <img src={value.url} alt="" className="mv-create__tpl-thumb" />
                <span className="mv-create__tpl-check" aria-hidden="true" />
                <span className="mv-create__tpl-name">{value.name}</span>
              </button>
              {/* The frosted circle button of a filled Character Photo slot. */}
              <button
                type="button"
                className="mv-create__photo-circle-btn mv-create__tpl-action mv-create__tpl-action--bottom"
                aria-label={`Delete ${value.name}`}
                onClick={onDelete}
              >
                <DpIcon name="ic_close" className="mv-create__photo-circle-icon" />
              </button>
            </div>
          ) : (
            // Dressed as the 2nd Character slot's empty state: the frosted circle with the
            // plus, and the same type, so the two upload affordances read as one.
            <button
              type="button"
              className="mv-create__tpl mv-create__tpl--upload mv-create__photo-add mv-create__photo-add--tertiary"
              aria-label="Upload photo"
              onClick={(e) => {
                revealInRow(e.currentTarget);
                fileRef.current?.click();
              }}
            >
              <span className="mv-create__photo-add-circle">
                <DpIcon name="ic_add" className="mv-create__photo-add-icon" />
              </span>
              {/* " photo" is dropped on phones (CSS) — the tile there is 92px and the full
                  label fills it edge to edge. */}
              <span className="mv-create__photo-add-text">
                Upload<span className="mv-create__photo-add-noun"> photo</span>
              </span>
            </button>
          )}
          {template && (
            <TemplateTile
              template={template}
              on={templateSelected}
              onClick={(e) => {
                revealInRow(e.currentTarget);
                onToggleTemplate();
              }}
              // A plain image here (product owner, 2026-11-30): no ▶ badge, no autoplay, and no
              // hover preview either — the row is for stills.
              previewOnHover={false}
              motion={false}
            />
          )}
          {VISUAL_STYLES.map((s) => {
            const on = sampleUrl === s.url;
            return (
              <button
                key={s.url}
                type="button"
                className={`mv-create__tpl${on ? " mv-create__tpl--active mv-create__tpl--checked" : ""}`}
                aria-pressed={on}
                onClick={(e) => {
                  revealInRow(e.currentTarget);
                  onPickSample(on ? null : s);
                }}
              >
                <img src={s.url} alt="" className="mv-create__tpl-thumb" />
                <span className="mv-create__tpl-check" aria-hidden="true" />
                <span className="mv-create__tpl-name">{s.name}</span>
              </button>
            );
          })}
        </div>
        <RowArrows rowRef={fadeRef} />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png"
        className="mv-create__file-input"
        aria-label="Upload a style reference photo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
          e.target.value = "";
        }}
      />
    </>
  );
}
