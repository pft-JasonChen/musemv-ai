"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { DpIcon } from "@/components/ui/DpIcon";

/** Closes a popup on a press outside `ref` or on Esc, while `open`. */
export function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref, close]);
}

/**
 * A dropdown in the Home composer's bar — Figma Guideline_YCM "Agent Input /
 * Style Picker" (trigger) and "Agent Input / MV Settings" + "Mode Menu"
 * (panels, 2026-12-28): the trigger is an icon, a 14px label and a ›; the
 * panel is a #212127 card with a white-15% stroke and a 20px radius, 8px
 * under the trigger. `panelClassName` sets the panel's width and padding.
 * Closes on an outside press, Esc, or once a single choice is picked (the
 * caller passes `close` to its rows).
 */
export function ComposerMenu({
  label,
  icon,
  chevron = "right",
  align = "left",
  className = "",
  panelClassName = "",
  triggerLabel,
  children,
}: {
  /** What the trigger reads, e.g. "Mix" or "Seedance 2.0 · 16:9 · 720p". */
  label: ReactNode;
  icon?: string;
  chevron?: "right" | "down";
  align?: "left" | "right";
  className?: string;
  panelClassName?: string;
  /** The trigger's accessible name when `label` is not enough on its own. */
  triggerLabel?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [close] = useState(() => () => setOpen(false));
  useDismiss(open, ref, close);

  return (
    <div className={`home-menu ${className}`} ref={ref}>
      <button
        type="button"
        className="home-menu__trigger"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        aria-label={triggerLabel}
        onClick={() => setOpen((o) => !o)}
      >
        {icon && <DpIcon name={icon} className="home-menu__icon" />}
        <span className="home-menu__label">{label}</span>
        <DpIcon
          name={chevron === "down" ? "ic_chevron-down" : "ic_chevron-right"}
          className="home-menu__chevron"
        />
      </button>
      {open && (
        <div
          id={id}
          className={`home-menu__panel home-menu__panel--${align} ${panelClassName}`}
          role="group"
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

/** One choice in a list panel (MV type, Guide me / Auto): a bold name, a
 *  line under it, and a purple check on the current one. */
export function MenuOption({
  selected,
  disabled,
  sub,
  onSelect,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  sub?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      className={`home-menu__option${selected ? " home-menu__option--on" : ""}`}
      onClick={onSelect}
    >
      <span className="home-menu__option-text">
        <span className="home-menu__option-name">{children}</span>
        {sub && <span className="home-menu__option-sub">{sub}</span>}
      </span>
      {selected && <DpIcon name="ic_check" className="home-menu__check" />}
    </button>
  );
}

/** A choice chip in a settings panel ("Selection / Chip", Size=Small). */
export function MenuChip({
  selected,
  disabled,
  onSelect,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      className={`home-menu__chip${selected ? " home-menu__chip--on" : ""}`}
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

/** A titled group in a settings panel (Model, Aspect ratio, Quality). */
export function MenuSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="home-menu__section" role="group" aria-label={title}>
      <p className="home-menu__section-title">{title}</p>
      <div className="home-menu__chips">{children}</div>
    </div>
  );
}

export type GuideMode = "guide" | "auto";

/**
 * "Guide me / Auto" beside Send (CHIP-8, Figma "Agent Input / Mode Picker" +
 * "Mode Menu"): shown with Music Video, Creator Shorts or Marketing Shorts;
 * never for the Generic Agent, never with Song, and never on phones (CSS) —
 * phones always use Guide me. Every fresh Home starts on Guide me (SUP-26).
 */
export function GuideModeMenu({
  value,
  onChange,
}: {
  value: GuideMode;
  onChange: (v: GuideMode) => void;
}) {
  return (
    <ComposerMenu
      className="home-menu--guide"
      panelClassName="home-menu__panel--list"
      label={value === "guide" ? "Guide me" : "Auto"}
      chevron="down"
      align="right"
    >
      {(close) => (
        <>
          <MenuOption
            selected={value === "guide"}
            sub="I'll check with you at each step."
            onSelect={() => {
              onChange("guide");
              close();
            }}
          >
            Guide me
          </MenuOption>
          <MenuOption
            selected={value === "auto"}
            sub="I'll make every choice and create your video."
            onSelect={() => {
              onChange("auto");
              close();
            }}
          >
            Auto
          </MenuOption>
        </>
      )}
    </ComposerMenu>
  );
}
