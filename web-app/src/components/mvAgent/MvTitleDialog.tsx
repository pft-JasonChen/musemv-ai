"use client";
/* eslint-disable @next/next/no-img-element */

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { DpIcon } from "@/components/ui/DpIcon";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { useDialogTransition, useEscapeToClose } from "@/components/ui/useDialogTransition";
import { PHONE_QUERY, useMediaQuery } from "@/lib/ssr";
import {
  SUBTITLE_STYLES,
  TITLE_EFFECTS,
  type SubtitleStyleId,
  type TitleEffectId,
} from "@/lib/mv/textEffects";

/** What the editor saves. The MV tab keeps the last saved copy. */
export interface MvTitleSettings {
  title: string;
  titleOn: boolean;
  author: string;
  authorOn: boolean;
  titleEffect: TitleEffectId;
  subtitleOn: boolean;
  subtitleStyle: SubtitleStyleId;
  watermarkOn: boolean;
}

const TEXT_MAX = 60;
/** Credits a re-render with new text costs (Figma "Button/Pill - Credits", 7024:61871). */
export const TITLE_SAVE_COST = 10;
/** The sample lyric line drawn on the preview. */
const SAMPLE_SUBTITLE = "Under the silver moonlight, we dance";

type Tab = "title" | "subtitles";

/**
 * Figma "Agent Editor/Edit Title & Subtitles" (6982:6388), opened by the MV
 * step's Edit (Desktop 6983:60061, Phone 6983:60289). Desktop: a centred
 * dialog, preview left and settings right. Phone: a bottom sheet. Save stays
 * disabled until something differs from the saved settings.
 *
 * Not the `/mv/edit` dialog (`components/mv/EditTitleSubtitleDialog`): that one
 * is an older design with its own e2e. This one also edits the MV title and
 * author text, and adds Show watermark.
 *
 * The draft lives in the body, which unmounts on close, so ✕ / Escape / the
 * backdrop throw it away and the next open starts from the saved settings.
 */
export function MvTitleDialog({
  open,
  onClose,
  onSave,
  saved,
  videoSrc,
  poster,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (next: MvTitleSettings) => void;
  saved: MvTitleSettings;
  videoSrc: string;
  poster: string;
}) {
  const { mounted, visible } = useDialogTransition(open);
  const [wasOpen, setWasOpen] = useState(open);
  const [session, setSession] = useState(0);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }
  useEscapeToClose(open, onClose);

  if (!mounted || typeof document === "undefined") return null;
  return createPortal(
    <Body
      key={session}
      open={open}
      visible={visible}
      onClose={onClose}
      onSave={onSave}
      saved={saved}
      videoSrc={videoSrc}
      poster={poster}
    />,
    document.body,
  );
}

function Body({
  open,
  visible,
  onClose,
  onSave,
  saved,
  videoSrc,
  poster,
}: {
  open: boolean;
  visible: boolean;
  onClose: () => void;
  onSave: (next: MvTitleSettings) => void;
  saved: MvTitleSettings;
  videoSrc: string;
  poster: string;
}) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [tab, setTab] = useState<Tab>("title");
  const [draft, setDraft] = useState<MvTitleSettings>(saved);
  // The stage fits the video by its own ratio (Figma Ratio=16:9 / 9:16).
  const [ratio, setRatio] = useState(16 / 9);
  const set = (patch: Partial<MvTitleSettings>) => setDraft((d) => ({ ...d, ...patch }));
  // The card follows its content's height in px, so a tab switch (Title ⇄
  // Subtitles) eases the sheet's height instead of jumping (`height` can't
  // transition from `auto`).
  const innerRef = useRef<HTMLDivElement>(null);
  const [innerH, setInnerH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setInnerH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dirty = (Object.keys(saved) as (keyof MvTitleSettings)[]).some(
    (k) => draft[k] !== saved[k],
  );
  const canSave = dirty && (!draft.titleOn || draft.title.trim() !== "");

  const close = (
    <button type="button" className="mva-tsd__close" onClick={onClose} aria-label="Close">
      <DpIcon name="ic_close" className="mva-tsd__close-icon" />
    </button>
  );

  const showTitle = draft.titleOn && draft.title.trim() !== "";
  const showAuthor = draft.authorOn && draft.author.trim() !== "";

  return (
    <div className={`mva-tsd${visible ? " mva-tsd--visible" : ""}`}>
      <div className="mva-tsd__scrim" onClick={onClose} aria-hidden="true" />
      <div
        className="mva-tsd__card"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Title & Subtitles"
        inert={!open}
        style={innerH == null ? undefined : { height: innerH }}
      >
        <div ref={innerRef} className="mva-tsd__inner">
          {isPhone && <span className="mva-tsd__handle" aria-hidden="true" />}
          <div className="mva-tsd__hd">
            {isPhone ? close : <span className="mva-tsd__spacer" aria-hidden="true" />}
            <h2 className="mva-tsd__title">Edit Title &amp; Subtitles</h2>
            {isPhone ? <span className="mva-tsd__spacer" aria-hidden="true" /> : close}
          </div>

          <div className="mva-tsd__body">
            <div className="mva-tsd__stage">
              <div className="mva-tsd__screen" style={{ "--r": ratio } as CSSProperties}>
                {open && (
                  <video
                    className="mva-tsd__video"
                    src={videoSrc}
                    poster={poster}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth && v.videoHeight) setRatio(v.videoWidth / v.videoHeight);
                    }}
                  />
                )}
                {draft.watermarkOn && (
                  <img
                    className="mva-tsd__watermark"
                    src="/assets/brand/ycm_watermark_hor.svg"
                    alt=""
                  />
                )}
                {(showTitle || showAuthor) && (
                  <div className="mva-tsd__ov-title" aria-hidden="true">
                    {showTitle && <span className="mva-tsd__ov-name">{draft.title}</span>}
                    {showAuthor && <span className="mva-tsd__ov-author">{draft.author}</span>}
                  </div>
                )}
                {draft.subtitleOn && (
                  <p className="mva-tsd__ov-sub" aria-hidden="true">
                    {SAMPLE_SUBTITLE}
                  </p>
                )}
              </div>
            </div>

            <div className="mva-tsd__settings">
              <div className="mva-tsd__seg" role="tablist" aria-label="Edit">
                {(["title", "subtitles"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    className={`mva-tsd__seg-btn${tab === t ? " mva-tsd__seg-btn--on" : ""}`}
                    onClick={() => setTab(t)}
                  >
                    {t === "title" ? "Title" : "Subtitles"}
                  </button>
                ))}
              </div>

              <div className="mva-tsd__content">
                {tab === "title" ? (
                  <>
                    <TextField
                      label="MV title"
                      value={draft.title}
                      on={draft.titleOn}
                      onText={(title) => set({ title })}
                      onToggle={(titleOn) => set({ titleOn })}
                    />
                    <TextField
                      label="Author name"
                      value={draft.author}
                      on={draft.authorOn}
                      onText={(author) => set({ author })}
                      onToggle={(authorOn) => set({ authorOn })}
                    />
                    <Looks
                      label="Title effect"
                      options={TITLE_EFFECTS}
                      value={draft.titleEffect}
                      disabled={!draft.titleOn && !draft.authorOn}
                      onPick={(id) => set({ titleEffect: id as TitleEffectId })}
                    />
                  </>
                ) : (
                  <>
                    <div className="mva-tsd__row">
                      <span className="mva-tsd__label">Show subtitles</span>
                      <ToggleSwitch
                        checked={draft.subtitleOn}
                        ariaLabel="Show subtitles"
                        onChange={(subtitleOn) => set({ subtitleOn })}
                      />
                    </div>
                    <Looks
                      label="Subtitle effect"
                      options={SUBTITLE_STYLES}
                      value={draft.subtitleStyle}
                      disabled={!draft.subtitleOn}
                      onPick={(id) => set({ subtitleStyle: id as SubtitleStyleId })}
                    />
                  </>
                )}
              </div>

              <div className="mva-tsd__row">
                <span className="mva-tsd__label">Show watermark</span>
                <ToggleSwitch
                  checked={draft.watermarkOn}
                  ariaLabel="Show watermark"
                  onChange={(watermarkOn) => set({ watermarkOn })}
                />
              </div>
              <button
                type="button"
                className="mva-tsd__save"
                disabled={!canSave}
                onClick={() => onSave(draft)}
              >
                Save
                <span className="mva-tsd__cost">
                  <img src="/assets/icons/ui/ic_credit.svg" alt="" />
                  {TITLE_SAVE_COST}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  on,
  onText,
  onToggle,
}: {
  label: string;
  value: string;
  on: boolean;
  onText: (v: string) => void;
  onToggle: (v: boolean) => void;
}) {
  return (
    <div className="mva-tsd__field">
      <div className="mva-tsd__row">
        <span className="mva-tsd__label">{label}</span>
        <ToggleSwitch checked={on} ariaLabel={`Show ${label.toLowerCase()}`} onChange={onToggle} />
      </div>
      <div className={`mva-tsd__input${on ? "" : " mva-tsd__input--off"}`}>
        <input
          type="text"
          value={value}
          maxLength={TEXT_MAX}
          disabled={!on}
          aria-label={label}
          onChange={(e) => onText(e.target.value)}
        />
        <span className="mva-tsd__count">
          {value.length}/{TEXT_MAX}
        </span>
        {value && on && (
          <button
            type="button"
            className="mva-tsd__clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => onText("")}
          >
            <DpIcon name="ic_close" className="mva-tsd__clear-icon" />
          </button>
        )}
      </div>
    </div>
  );
}

function Looks({
  label,
  options,
  value,
  disabled,
  onPick,
}: {
  label: string;
  options: readonly { id: string; label: string; thumb: string }[];
  value: string;
  disabled: boolean;
  onPick: (id: string) => void;
}) {
  return (
    <div className="mva-tsd__looks">
      <span className="mva-tsd__label">{label}</span>
      <div
        className={`mva-tsd__grid${disabled ? " mva-tsd__grid--off" : ""}`}
        role="radiogroup"
        aria-label={label}
        aria-disabled={disabled}
      >
        {options.map((o) => {
          const on = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={o.label}
              disabled={disabled}
              className={`mva-tsd__look${on ? " mva-tsd__look--on" : ""}`}
              onClick={() => onPick(o.id)}
            >
              <img src={o.thumb} alt="" />
              {on && (
                <span className="mva-tsd__look-check" aria-hidden="true">
                  <DpIcon name="ic_check" className="mva-tsd__look-check-icon" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
