"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import type { TemplateOption } from "@/lib/mv/mock";

/**
 * A template thumbnail: 4:3 cover, name over a black fade, a tick when applied. Shared
 * by `/mv/room`'s row and its "See all" sheet so both read and behave the same.
 *
 * Hovering it with a mouse (or tabbing to it) plays the template's
 * clip over the cover (product owner, 2026-11-30). The clip is mounted only while the
 * pointer is on the tile, so 23 videos are never loaded up front — each downloads on
 * first hover — and leaving stops and unmounts it. It fades in once it is actually
 * playing, so the cover is never replaced by a black frame. Touch has no hover, so a
 * tap just selects; reduced motion turns the preview off.
 */
export function TemplateTile({
  template,
  on,
  onClick,
  previewOnHover = true,
}: {
  template: TemplateOption;
  /** Applied / marked: the purple ring and tick. */
  on: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Off where the sheet already shows the template on a main display. */
  previewOnHover?: boolean;
}) {
  const [previewing, setPreviewing] = useState(false);
  const [playing, setPlaying] = useState(false);

  const start = () => {
    if (!previewOnHover || !template.video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPreviewing(true);
  };
  const stop = () => {
    setPreviewing(false);
    setPlaying(false);
  };

  return (
    <button
      type="button"
      className={`mv-create__tpl${on ? " mv-create__tpl--active mv-create__tpl--checked" : ""}`}
      aria-pressed={on}
      onClick={onClick}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") start();
      }}
      onPointerLeave={stop}
      onFocus={(e) => {
        // Keyboard focus only: a tile clicked with the mouse keeps focus, and must not
        // keep playing after the pointer has left.
        if (e.currentTarget.matches(":focus-visible")) start();
      }}
      onBlur={stop}
    >
      <img src={template.cover} alt="" className="mv-create__tpl-thumb" />
      {previewing && template.video && (
        <video
          className={`mv-create__tpl-video${playing ? " mv-create__tpl-video--playing" : ""}`}
          src={template.video}
          muted
          loop
          autoPlay
          playsInline
          aria-hidden="true"
          onPlaying={() => setPlaying(true)}
        />
      )}
      <span className="mv-create__tpl-check" aria-hidden="true" />
      <span className="mv-create__tpl-name">{template.name}</span>
    </button>
  );
}
