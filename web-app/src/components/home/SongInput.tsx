"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSongFlow } from "@/components/providers/SongFlowProvider";
import { DpIcon } from "@/components/ui/DpIcon";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { localePath } from "@/lib/i18n/config";
import { useMediaQuery, PHONE_QUERY } from "@/lib/ssr";
import { DESCRIPTION_MAX, isSongReady, songCost, type SongMode } from "@/lib/mv/types";
import { SongStyleSheet } from "./SongStyleSheet";
import type { ChatStart } from "./HomeChat";

/** Home opens Song in Simple (PRD Q5 / SUP-4) — once per document, so a
 *  later switch to Custom sticks while the user moves around the site. */
let simpleApplied = false;

/**
 * The Song type of Home's composer — the home redesign PRD's desktop input
 * (Scott's final design, confirmed by Cyrus 2026-12-29; Figma Guideline_YCM
 * 7202:69319):
 *
 * · Custom / Simple and the Instrumental toggle on top; Simple first (Q5).
 * · Custom only: "Song Style" opens `SongStyleSheet`; once picked, the button
 *   reads the picks instead ("Jazz / Calm / Male").
 * · Create shows the credit cost but spends nothing here (SUP-4, SUP-7): it
 *   opens AI Song (`/song/create`) with what was typed and picked, where the
 *   user presses Create to generate. No Idea and no Enhance on Home (CHIP-6).
 * · Phones keep the simple input: the text and a plain Send, no cost shown.
 *
 * State is `SongFlowProvider`'s `songCompose` — the one `/song/create` reads —
 * so nothing is copied between the two screens.
 */
export function SongInput({
  inputRef,
  starter,
  onStyleClear,
  onSend,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** With it, the bar opens with a "Song ✕" chip (pill mode). */
  /** The prompt a Song inspiration card wrote, if any — cleared with the style. */
  starter?: string | null;
  onStyleClear?: () => void;
  /** Home's AI chat (PRD AI-1): with the Song chip on, Send goes through the
   *  "Assign to AI Song" card first, carrying Mode and Vocals (AG-15). */
  onSend?: (start: ChatStart) => void;
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const { songCompose: s, patchSongCompose: patch } = useSongFlow();
  const isPhone = useMediaQuery(PHONE_QUERY);

  useEffect(() => {
    if (simpleApplied) return;
    simpleApplied = true;
    if (s.mode !== "simple" && !s.lyrics && !s.describe) patch({ mode: "simple" });
  }, [s.mode, s.lyrics, s.describe, patch]);

  // Phones have no Custom / Simple switch: what they type is the song idea.
  useEffect(() => {
    if (isPhone && s.mode !== "simple") patch({ mode: "simple" });
  }, [isPhone, s.mode, patch]);
  const [styleOpen, setStyleOpen] = useState(false);
  /** The sheet was opened by Create (no style yet): applying it goes on to create. */
  const [createAfterStyle, setCreateAfterStyle] = useState(false);
  const styleRef = useRef<HTMLButtonElement>(null);

  const custom = s.mode === "custom";
  const field = custom ? "lyrics" : "describe";
  const text = s[field];
  const cost = songCost(s.instrumental);
  const ready = isSongReady(s);
  /** Custom needs a Song Style — GENRE and MOOD — before it can create (product
   *  owner, 2026-12-08). */
  const hasStyle = !!s.genre && !!s.mood;
  const picks = [s.genre, s.mood, s.instrumental ? null : s.vocal].filter((p): p is string => !!p);

  /** Instrumental clears `vocal` — the same rule as `/song/create`. */
  const setInstrumental = (instrumental: boolean) =>
    patch(instrumental ? { instrumental, vocal: null } : { instrumental });

  // Home spends nothing (SUP-7): Create hands over to AI Song, where the
  // generation and its credit check happen.
  const create = () =>
    onSend
      ? onSend({
          text: (s.mode === "custom" ? s.lyrics : s.describe).trim(),
          kind: "song",
          files: { song: null, images: [] },
          settings: {
            song: {
              mode: s.mode === "custom" ? "Custom" : "Simple",
              vocals: s.instrumental ? "Instrumental" : "With vocals",
            },
          },
          guide: "guide",
        })
      : requireLogin(() => router.push(localePath(locale, "/song/create")));

  /** Create in Custom with no Song Style opens the sheet instead; ✓ there then
   *  carries on to create. ✕ just closes it. */
  const onCreate = () => {
    if (custom && !hasStyle) {
      setCreateAfterStyle(true);
      setStyleOpen(true);
      return;
    }
    create();
  };

  // Custom can Create with an empty box (`isSongReady`: Song Style alone is
  // enough, and Create asks for one if it is missing), so its hint says so
  // (product owner, 2026-10-30); Simple cannot.
  const placeholder = custom
    ? s.instrumental
      ? "Describe the mood or vibe of your instrumental, or leave it blank..."
      : "Describe your lyrics or song idea here, or leave it blank to let AI write it..."
    : "Describe the song you want to create...";

  if (isPhone) {
    const canSend = s.describe.trim().length > 0;
    return (
      <>
        <textarea
          ref={inputRef}
          className="agent-composer__input agent-song__input"
          placeholder="Describe the song you want to create..."
          aria-label="Describe the song you want to create..."
          maxLength={DESCRIPTION_MAX}
          value={s.describe}
          onChange={(e) => patch({ describe: e.target.value })}
          rows={3}
        />
        <div className="agent-composer__bar">
          <span />
          <button
            type="button"
            className={`agent-composer__create agent-composer__create--icon${canSend ? " agent-composer__create--on" : ""}`}
            disabled={!canSend}
            onClick={create}
            aria-label="Create"
          >
            <DpIcon name="ic_arrow_right" className="agent-composer__create-icon" />
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="agent-song__head">
        <div className="tabs agent-song__tabs" role="tablist" aria-label="Song mode">
          {(["custom", "simple"] as SongMode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={s.mode === m}
              className={`tabs__tab${s.mode === m ? " tabs__tab--active" : ""}`}
              onClick={() => patch({ mode: m })}
            >
              {m === "custom" ? "Custom" : "Simple"}
            </button>
          ))}
        </div>
        <ToggleSwitch label="Instrumental" checked={s.instrumental} onChange={setInstrumental} />
      </div>

      <textarea
        ref={inputRef}
        className="agent-composer__input agent-song__input"
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={DESCRIPTION_MAX}
        value={text}
        onChange={(e) => patch({ [field]: e.target.value })}
        rows={3}
      />

      {/* Song Style (Custom only) on the left, Create with its cost on the
          right (final design 7202:69319). */}
      <div
        className={`agent-composer__bar agent-song__bar${custom ? " agent-song__bar--style" : ""}`}
      >
        {custom && (
          // Once picked, the › becomes a ✕ that clears the style (product
          // owner, 2026-11-02), as on the MV tab's Templates.
          <div className="agent-song__style-group">
            <button
              ref={styleRef}
              type="button"
              className="agent-song__style"
              aria-haspopup="dialog"
              onClick={() => {
                setCreateAfterStyle(false);
                setStyleOpen(true);
              }}
            >
              <DpIcon name="ic_song" className="agent-song__style-icon" />
              <span className="agent-song__style-label">
                {picks.length === 0
                  ? "Song Style"
                  : picks.map((p, i) => (
                      <span key={p}>
                        {i > 0 && <span className="agent-song__style-sep"> / </span>}
                        {p}
                      </span>
                    ))}
              </span>
              {picks.length === 0 && (
                <DpIcon name="ic_chevron-right" className="agent-song__style-chevron" />
              )}
            </button>
            {picks.length > 0 && (
              <button
                type="button"
                className="agent-song__style-x"
                aria-label="Remove song style"
                onClick={() => {
                  // A box still holding the inspiration card's starter goes
                  // too; anything the user wrote stays.
                  const clear = (f: "describe" | "lyrics") =>
                    starter && s[f] === starter ? { [f]: "" } : {};
                  patch({
                    genre: "",
                    mood: "",
                    vocal: null,
                    ...clear("describe"),
                    ...clear("lyrics"),
                  });
                  onStyleClear?.();
                  styleRef.current?.focus();
                }}
              >
                <DpIcon name="ic_close" className="agent-song__style-x-icon" />
              </button>
            )}
          </div>
        )}
        <div className="agent-song__cta">
          <button
            type="button"
            className={`agent-composer__create agent-composer__create--song${ready ? " agent-composer__create--on" : ""}`}
            disabled={!ready}
            onClick={onCreate}
            aria-label={`Create, ${cost} credits`}
          >
            Create
            <span className="agent-composer__credit" aria-hidden="true">
              <img src="/assets/icons/ui/ic_credit.svg" alt="" />
              {cost}
            </span>
          </button>
        </div>
      </div>

      <SongStyleSheet
        open={styleOpen}
        value={{ genre: s.genre, mood: s.mood, vocal: s.vocal, title: s.title }}
        instrumental={s.instrumental}
        onApply={(st) => {
          patch(st);
          setStyleOpen(false);
          if (createAfterStyle) {
            setCreateAfterStyle(false);
            create();
          }
        }}
        onClose={() => {
          setStyleOpen(false);
          setCreateAfterStyle(false);
        }}
      />
    </>
  );
}
