"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DpIcon } from "@/components/ui/DpIcon";
import { useIsMounted } from "@/lib/ssr";
import { useDismiss } from "./ComposerMenu";

export type AddKind = "song" | "character" | "style";

const KIND_LABEL: Record<AddKind, string> = {
  song: "Song",
  character: "Character",
  style: "Style",
};

/**
 * The MV composer's `+` — Figma Guideline_YCM "Agent Input / Add Menu"
 * (7121:6998, 2026-12-28). Song, Character and Style each lead to Upload or
 * Library (Song adds My Songs); "Show me templates" acts at once.
 *
 * · Song shows only while there is no song.
 * · Character shows how many of its 4 slots are taken and is disabled (30%)
 *   once all 4 are; Style the same at 1 of 1.
 * · Desktop: a 240px dropdown under `+`, the submenu beside it, level with the
 *   row that opened it. Phones: a bottom sheet titled "Add"; a submenu
 *   replaces the list and gets a back button.
 *
 * Open state and the open submenu are the caller's. The empty Song slot has
 * its own one-level menu, `MvSongMenu` below (2026-12-29).
 */
export function MvAddMenu({
  isPhone,
  open,
  sub,
  onChange,
  hasSong,
  characters,
  maxCharacters,
  hasStyle,
  onUpload,
  onLibrary,
  onMySongs,
  onTemplates,
}: {
  isPhone: boolean;
  open: boolean;
  sub: AddKind | null;
  onChange: (open: boolean, sub: AddKind | null) => void;
  hasSong: boolean;
  characters: number;
  maxCharacters: number;
  hasStyle: boolean;
  onUpload: (kind: AddKind) => void;
  onLibrary: (kind: AddKind) => void;
  onMySongs: () => void;
  onTemplates: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const mounted = useIsMounted();
  // A stable close for `useDismiss` that always reaches the latest `onChange`.
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);
  const [stableClose] = useState(() => () => changeRef.current(false, null));
  useDismiss(open, isPhone ? sheetRef : wrapRef, stableClose);

  const charactersFull = characters >= maxCharacters;
  const rows: {
    kind: AddKind | "templates";
    icon: string;
    label: string;
    count?: string;
    disabled?: boolean;
  }[] = [
    ...(hasSong ? [] : [{ kind: "song" as const, icon: "ic_song", label: "Song" }]),
    {
      kind: "character",
      icon: "ic_account",
      label: "Character",
      count: characters > 0 ? `${characters}/${maxCharacters}` : undefined,
      disabled: charactersFull,
    },
    {
      kind: "style",
      icon: "ic_photo",
      label: "Style",
      count: hasStyle ? "1/1" : undefined,
      disabled: hasStyle,
    },
    { kind: "templates", icon: "ic_sparkles", label: "Show me templates" },
  ];
  const subRow = rows.findIndex((r) => r.kind === sub);

  const pick = (fn: () => void) => {
    onChange(false, null);
    fn();
  };

  const list = rows.map((r) => {
    const hasSub = r.kind !== "templates";
    return (
      <button
        key={r.kind}
        type="button"
        className={`home-add__row${sub === r.kind ? " home-add__row--on" : ""}`}
        disabled={r.disabled}
        aria-haspopup={hasSub ? "true" : undefined}
        aria-expanded={hasSub ? sub === r.kind : undefined}
        onMouseEnter={
          isPhone || r.disabled
            ? undefined
            : () => onChange(true, hasSub ? (r.kind as AddKind) : null)
        }
        onClick={() =>
          r.kind === "templates"
            ? pick(onTemplates)
            : onChange(true, sub === r.kind && !isPhone ? null : r.kind)
        }
      >
        <DpIcon name={r.icon} className="home-add__icon" />
        <span className="home-add__name">{r.label}</span>
        {r.count && <span className="home-add__count">{r.count}</span>}
        {hasSub && <DpIcon name="ic_chevron-right" className="home-add__chevron" />}
      </button>
    );
  });

  const subList = sub && (
    <>
      <button type="button" className="home-add__row" onClick={() => pick(() => onUpload(sub))}>
        <DpIcon name="ic_upload" className="home-add__icon" />
        <span className="home-add__name">Upload</span>
      </button>
      <button type="button" className="home-add__row" onClick={() => pick(() => onLibrary(sub))}>
        <DpIcon name="ic_media" className="home-add__icon" />
        <span className="home-add__name">Library</span>
      </button>
      {sub === "song" && (
        <button type="button" className="home-add__row" onClick={() => pick(onMySongs)}>
          <DpIcon name="ic_song" className="home-add__icon" />
          <span className="home-add__name">My Songs</span>
        </button>
      )}
    </>
  );

  const trigger = (
    <button
      type="button"
      className="agent-composer__add"
      aria-label="Add"
      aria-haspopup="true"
      aria-expanded={open}
      onClick={() => onChange(!open, null)}
    >
      <DpIcon name="ic_add" className="agent-composer__add-icon" />
    </button>
  );

  if (isPhone) {
    return (
      <div className="home-mv__plus">
        {trigger}
        {open &&
          mounted &&
          createPortal(
            <div className="home-add-sheet">
              <div className="home-add-sheet__scrim" aria-hidden="true" />
              <div
                ref={sheetRef}
                className="home-add-sheet__panel"
                role="dialog"
                aria-modal="true"
                aria-label={sub ? KIND_LABEL[sub] : "Add"}
              >
                <span className="home-add-sheet__handle" aria-hidden="true" />
                <div className="home-add-sheet__header">
                  <button
                    type="button"
                    className="home-add-sheet__close"
                    aria-label={sub ? "Back" : "Close"}
                    onClick={() => (sub ? onChange(true, null) : stableClose())}
                  >
                    <DpIcon
                      name={sub ? "ic_chevron-left" : "ic_close"}
                      className="home-add-sheet__close-icon"
                    />
                  </button>
                  <p className="home-add-sheet__title">{sub ? KIND_LABEL[sub] : "Add"}</p>
                  <span className="home-add-sheet__spacer" aria-hidden="true" />
                </div>
                <div className="home-add-sheet__list">{sub ? subList : list}</div>
              </div>
            </div>,
            document.body,
          )}
      </div>
    );
  }

  return (
    <div className="home-mv__plus" ref={wrapRef}>
      {trigger}
      {open && (
        <div className="home-add">
          <div className="home-add__menu" role="group" aria-label="Add">
            {list}
          </div>
          {sub && (
            <div
              className="home-add__menu home-add__menu--sub"
              role="group"
              aria-label={KIND_LABEL[sub]}
              style={{ marginTop: `${Math.max(0, subRow) * 44}px` }}
            >
              {subList}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * The empty Song slot's own menu (product owner, 2026-12-29): a click opens
 * the Song sources at once — Upload, Library, My Songs — instead of the `+`
 * menu's first level. Desktop: a dropdown under the slot. Phones: a bottom
 * sheet titled "Song" with a close button. `children` is the slot itself, so
 * a click on it toggles rather than closing-then-reopening.
 */
export function MvSongMenu({
  isPhone,
  open,
  onOpenChange,
  onUpload,
  onLibrary,
  onMySongs,
  children,
}: {
  isPhone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpload: () => void;
  onLibrary: () => void;
  onMySongs: () => void;
  children: React.ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const mounted = useIsMounted();
  const changeRef = useRef(onOpenChange);
  useEffect(() => {
    changeRef.current = onOpenChange;
  }, [onOpenChange]);
  const [stableClose] = useState(() => () => changeRef.current(false));
  useDismiss(open, isPhone ? sheetRef : wrapRef, stableClose);

  const pick = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };
  const rows = (
    <>
      <button type="button" className="home-add__row" onClick={() => pick(onUpload)}>
        <DpIcon name="ic_upload" className="home-add__icon" />
        <span className="home-add__name">Upload</span>
      </button>
      <button type="button" className="home-add__row" onClick={() => pick(onLibrary)}>
        <DpIcon name="ic_media" className="home-add__icon" />
        <span className="home-add__name">Library</span>
      </button>
      <button type="button" className="home-add__row" onClick={() => pick(onMySongs)}>
        <DpIcon name="ic_song" className="home-add__icon" />
        <span className="home-add__name">My Songs</span>
      </button>
    </>
  );

  return (
    <div className="home-mv__song-anchor" ref={wrapRef}>
      {children}
      {open && !isPhone && (
        <div className="home-add home-add--song">
          <div className="home-add__menu home-add__menu--sub" role="group" aria-label="Song">
            {rows}
          </div>
        </div>
      )}
      {open &&
        isPhone &&
        mounted &&
        createPortal(
          <div className="home-add-sheet">
            <div className="home-add-sheet__scrim" aria-hidden="true" />
            <div
              ref={sheetRef}
              className="home-add-sheet__panel"
              role="dialog"
              aria-modal="true"
              aria-label="Song"
            >
              <span className="home-add-sheet__handle" aria-hidden="true" />
              <div className="home-add-sheet__header">
                <button
                  type="button"
                  className="home-add-sheet__close"
                  aria-label="Close"
                  onClick={stableClose}
                >
                  <DpIcon name="ic_close" className="home-add-sheet__close-icon" />
                </button>
                <p className="home-add-sheet__title">Song</p>
                <span className="home-add-sheet__spacer" aria-hidden="true" />
              </div>
              <div className="home-add-sheet__list">{rows}</div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export type SourceOption = { key: string; icon: string; label: string; onSelect: () => void };

/**
 * A one-level "where from?" menu wrapped round its trigger — the same skin as
 * `MvSongMenu` (desktop dropdown under the trigger, phone bottom sheet with a
 * close button), with the caller's own rows. MV Agent's Character "Add" uses
 * it for Upload / Library / Use a Sample (product owner, 2026-12-31).
 */
export function MvSourceMenu({
  isPhone,
  open,
  onOpenChange,
  title,
  options,
  children,
}: {
  isPhone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  options: SourceOption[];
  children: React.ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const mounted = useIsMounted();
  const changeRef = useRef(onOpenChange);
  useEffect(() => {
    changeRef.current = onOpenChange;
  }, [onOpenChange]);
  const [stableClose] = useState(() => () => changeRef.current(false));
  useDismiss(open, isPhone ? sheetRef : wrapRef, stableClose);

  const rows = options.map((o) => (
    <button
      key={o.key}
      type="button"
      className="home-add__row"
      onClick={() => {
        onOpenChange(false);
        o.onSelect();
      }}
    >
      <DpIcon name={o.icon} className="home-add__icon" />
      <span className="home-add__name">{o.label}</span>
    </button>
  ));

  return (
    <div className="home-mv__song-anchor" ref={wrapRef}>
      {children}
      {open && !isPhone && (
        <div className="home-add home-add--song">
          <div className="home-add__menu home-add__menu--source" role="group" aria-label={title}>
            {rows}
          </div>
        </div>
      )}
      {open &&
        isPhone &&
        mounted &&
        createPortal(
          <div className="home-add-sheet">
            <div className="home-add-sheet__scrim" aria-hidden="true" />
            <div
              ref={sheetRef}
              className="home-add-sheet__panel"
              role="dialog"
              aria-modal="true"
              aria-label={title}
            >
              <span className="home-add-sheet__handle" aria-hidden="true" />
              <div className="home-add-sheet__header">
                <button
                  type="button"
                  className="home-add-sheet__close"
                  aria-label="Close"
                  onClick={stableClose}
                >
                  <DpIcon name="ic_close" className="home-add-sheet__close-icon" />
                </button>
                <p className="home-add-sheet__title">{title}</p>
                <span className="home-add-sheet__spacer" aria-hidden="true" />
              </div>
              <div className="home-add-sheet__list">{rows}</div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
