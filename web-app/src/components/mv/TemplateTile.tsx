"use client";
/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { useMediaQuery } from "@/lib/ssr";
import type { TemplateOption } from "@/lib/mv/mock";

/** The clip over the cover. Its own component so `playing` resets whenever it unmounts, and
 *  it fades in only once frames are actually moving — never a black frame over the cover. */
function TileVideo({ src }: { src: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <video
      className={`mv-create__tpl-video${playing ? " mv-create__tpl-video--playing" : ""}`}
      src={src}
      muted
      loop
      autoPlay
      playsInline
      aria-hidden="true"
      onPlaying={() => setPlaying(true)}
    />
  );
}

/**
 * A template thumbnail: 4:3 cover, name over a black fade, a tick when applied. Shared
 * by `/mv/room`'s row and its "See all" sheet so both read and behave the same.
 *
 * It moves (product owner, 2026-11-30), so the templates read as the room's headline row:
 *  · hovering with a mouse (or tabbing to it) plays its clip over the cover;
 *  · the SELECTED tile keeps playing, muted and looping, for as long as it is selected.
 * A clip is mounted only while it is wanted, so the 23 videos are never loaded up front —
 * each downloads on first hover or when selected. Touch has no hover, so a tap just selects;
 * reduced motion turns all of it off.
 */
export function TemplateTile({
  template,
  on,
  onClick,
  previewOnHover = true,
  motion = true,
}: {
  template: TemplateOption;
  /** Applied / marked: the purple ring and tick. */
  on: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Off where the sheet already shows the template on a main display. */
  previewOnHover?: boolean;
  /** The selected-tile autoplay. Off where the tile is a plain thumbnail
   *  (the Visual Style row) or the sheet already plays the template on a main display. */
  motion?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const start = () => {
    if (previewOnHover && template.video && !reduceMotion) setHovered(true);
  };
  const stop = () => setHovered(false);
  const showVideo = !!template.video && !reduceMotion && (hovered || (motion && on));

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
      {showVideo && template.video && <TileVideo src={template.video} />}
      <span className="mv-create__tpl-check" aria-hidden="true" />
      <span className="mv-create__tpl-name">{template.name}</span>
    </button>
  );
}
