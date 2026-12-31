"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { DpIcon } from "@/components/ui/DpIcon";
import { useDialogTransition, useEscapeToClose } from "@/components/ui/useDialogTransition";
import { PHONE_QUERY, useMediaQuery } from "@/lib/ssr";
import { ASSET_SCENES, SEGMENTS, type StoryPart } from "@/lib/mvAgent/content";

/** A character the story can @mention: the run's Asset › Character list. */
export interface MentionCharacter {
  name: string;
  url: string;
}

const STORY_MAX = 2500;

/** "00:25.00 - 01:05.00" → "00:25–01:05". */
const shortTime = (t: string) =>
  t
    .split(" - ")
    .map((x) => x.split(".")[0])
    .join("–");

const charName = (chars: MentionCharacter[], i: number) => chars[i]?.name || `Character ${i + 1}`;

const mentionLabel = (p: Exclude<StoryPart, { t: "text" }>, chars: MentionCharacter[]) =>
  `@${p.t === "scene" ? (ASSET_SCENES[p.i]?.name ?? `Scene ${p.i + 1}`) : charName(chars, p.i)}`;

export const storyLength = (parts: StoryPart[], chars: MentionCharacter[]) =>
  parts.reduce((n, p) => n + (p.t === "text" ? p.v.length : mentionLabel(p, chars).length), 0);

/** Compares two stories: same text and the same mentions in the same places. */
const storyKey = (parts: StoryPart[]) =>
  parts.map((p) => (p.t === "text" ? p.v : `\u0000${p.t}${p.i}\u0000`)).join("");

const isEmpty = (parts: StoryPart[]) => parts.every((p) => p.t === "text" && p.v.trim() === "");

/** A mention of a character the run doesn't have reads as plain "she" /
 *  "She" instead of a chip that points at nothing. */
const withCharacters = (parts: StoryPart[], chars: MentionCharacter[]): StoryPart[] => {
  const out: StoryPart[] = [];
  for (const p of parts) {
    if (p.t !== "char" || chars[p.i]) {
      out.push(p.t === "text" ? { ...p } : p);
      continue;
    }
    const last = out[out.length - 1];
    const prev = last?.t === "text" ? last.v : "";
    const word = !last || /[.!?]\s*$/.test(prev) ? "She" : "she";
    if (last?.t === "text") last.v += word;
    else out.push({ t: "text", v: word });
  }
  return out.reduce<StoryPart[]>((acc, p) => {
    const last = acc[acc.length - 1];
    if (p.t === "text" && last?.t === "text") last.v += p.v;
    else acc.push(p.t === "text" ? { ...p } : p);
    return acc;
  }, []);
};

/** "Agent Input/Chip": Scene = green with a square thumb, Character = purple
 *  with a round one, so the type is not told by colour alone. */
function chipNode(p: Exclude<StoryPart, { t: "text" }>, chars: MentionCharacter[]) {
  const chip = document.createElement("span");
  chip.className = `mva-mention mva-mention--${p.t}`;
  chip.contentEditable = "false";
  chip.dataset.kind = p.t;
  chip.dataset.i = String(p.i);
  const url = p.t === "scene" ? ASSET_SCENES[p.i]?.thumb : chars[p.i]?.url;
  if (url) {
    const img = document.createElement("img");
    img.className = "mva-mention__thumb";
    img.src = url;
    img.alt = "";
    chip.append(img);
  }
  const label = document.createElement("span");
  label.textContent = mentionLabel(p, chars);
  chip.append(label);
  return chip;
}

function buildNodes(parts: StoryPart[], chars: MentionCharacter[]) {
  const nodes: Node[] = [];
  for (const p of parts) {
    if (p.t !== "text") {
      nodes.push(chipNode(p, chars));
      continue;
    }
    p.v.split("\n").forEach((line, k) => {
      if (k > 0) nodes.push(document.createElement("br"));
      if (line) nodes.push(document.createTextNode(line));
    });
  }
  return nodes;
}

/** The editor's DOM back to story parts (chips → mentions, <br>/<div> → "\n"). */
function readParts(root: Node): StoryPart[] {
  const out: StoryPart[] = [];
  const push = (v: string) => {
    if (!v) return;
    const last = out[out.length - 1];
    if (last?.t === "text") last.v += v;
    else out.push({ t: "text", v });
  };
  const walk = (n: Node) =>
    n.childNodes.forEach((c) => {
      if (c.nodeType === Node.TEXT_NODE) push((c.textContent ?? "").replace(/\u00a0/g, " "));
      else if (c instanceof HTMLElement) {
        const kind = c.dataset.kind;
        if (kind === "scene" || kind === "char") out.push({ t: kind, i: Number(c.dataset.i) });
        else if (c.tagName === "BR") push("\n");
        else {
          if (c.tagName === "DIV" && out.length) push("\n");
          walk(c);
        }
      }
    });
  walk(root);
  return out;
}

/**
 * Figma "Agent Editor/Edit Story" (6866:3906), opened by a Storyboard card's
 * Edit (MV Agent — Edit Story, 7456:284706). One column on both devices:
 * the scene's preview, its story text, the scene thumbnails and Update.
 * Desktop: a 600px dialog. Phone: a full-height bottom sheet.
 *
 * Each scene keeps its own draft while the user moves between thumbnails, so
 * nothing typed is lost; Update sends every changed scene at once and stays
 * grey until one differs. A scene that is still updating can't be picked.
 * ✕ / Escape / the backdrop throw the drafts away.
 */
export function MvStoryDialog({
  open,
  scene,
  stories,
  updating,
  chars,
  onClose,
  onUpdate,
}: {
  open: boolean;
  /** The scene whose Edit opened the dialog. */
  scene: number;
  stories: StoryPart[][];
  updating: ReadonlySet<number>;
  chars: MentionCharacter[];
  onClose: () => void;
  onUpdate: (changed: Map<number, StoryPart[]>) => void;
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
      start={scene}
      saved={stories.map((p) => withCharacters(p, chars))}
      updating={updating}
      chars={chars}
      onClose={onClose}
      onUpdate={onUpdate}
    />,
    document.body,
  );
}

function Body({
  open,
  visible,
  start,
  saved,
  updating,
  chars,
  onClose,
  onUpdate,
}: {
  open: boolean;
  visible: boolean;
  start: number;
  saved: StoryPart[][];
  updating: ReadonlySet<number>;
  chars: MentionCharacter[];
  onClose: () => void;
  onUpdate: (changed: Map<number, StoryPart[]>) => void;
}) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [idx, setIdx] = useState(start);
  const [drafts, setDrafts] = useState(saved);
  const seg = SEGMENTS[idx];

  const changed = drafts.map((_, i) => i).filter((i) => storyKey(drafts[i]) !== storyKey(saved[i]));
  const canUpdate = changed.length > 0 && changed.every((i) => !isEmpty(drafts[i]));

  const close = (
    <button type="button" className="mva-tsd__close" onClick={onClose} aria-label="Close">
      <DpIcon name="ic_close" className="mva-tsd__close-icon" />
    </button>
  );

  return (
    <div className={`mva-tsd mva-tsd--story${visible ? " mva-tsd--visible" : ""}`}>
      <div className="mva-tsd__scrim" onClick={onClose} aria-hidden="true" />
      <div
        className="mva-tsd__card"
        role="dialog"
        aria-modal="true"
        aria-label="Edit Story"
        inert={!open}
      >
        <div className="mva-tsd__inner">
          {isPhone && <span className="mva-tsd__handle" aria-hidden="true" />}
          <div className="mva-tsd__hd">
            {isPhone ? close : <span className="mva-tsd__spacer" aria-hidden="true" />}
            <div className="mva-esd__heading">
              <h2 className="mva-tsd__title">Edit Story</h2>
              <p className="mva-esd__sub">
                Scene {String(idx + 1).padStart(2, "0")} · {shortTime(seg.time)}
              </p>
            </div>
            {isPhone ? <span className="mva-tsd__spacer" aria-hidden="true" /> : close}
          </div>

          <div className="mva-esd__body">
            {/* "Agent Panel/Video Player", State=Preview: before the clip exists
                only the preview image shows — no play button, not clickable. */}
            <div className="mva-esd__player">
              <img className="mva-esd__poster" src={seg.thumb} alt={`Scene ${idx + 1} preview`} />
            </div>

            <div className="mva-esd__editor">
              <div className="mva-esd__editor-hd">
                <span className="mva-esd__label" id="mva-esd-story">
                  Story
                </span>
                <span className="mva-esd__count">
                  {storyLength(drafts[idx], chars)}/{STORY_MAX}
                </span>
              </div>
              <StoryInput
                key={idx}
                initial={drafts[idx]}
                chars={chars}
                onChange={(parts) => setDrafts((d) => d.map((x, i) => (i === idx ? parts : x)))}
              />
              <p className="mva-esd__hint">Type @ to mention a character or a scene.</p>
            </div>
          </div>

          <div className="mva-esd__ft">
            <SceneList current={idx} updating={updating} onPick={setIdx} />
            <button
              type="button"
              className="mva-esd__update"
              disabled={!canUpdate}
              onClick={() => {
                onUpdate(new Map(changed.map((i) => [i, drafts[i]])));
                onClose();
              }}
            >
              Update
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

type MentionOption = { kind: "scene" | "char"; i: number; name: string; url?: string };

/**
 * "Agent Editor/Story Editor": story text with inline @mention chips. Typing
 * @ opens a list of the run's characters and Asset scenes; picking one puts a
 * chip in place of the @query. Chips are single, uneditable units, so a
 * Backspace removes a whole mention.
 *
 * The text is uncontrolled (contentEditable): it is built once from `initial`
 * on mount (the parent re-keys it per scene) and read back on every input.
 */
function StoryInput({
  initial,
  chars,
  onChange,
}: {
  initial: StoryPart[];
  chars: MentionCharacter[];
  onChange: (parts: StoryPart[]) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const seed = useRef({ initial, chars });
  const mentionNode = useRef<Text | null>(null);
  const [menu, setMenu] = useState<{ q: string; at: number; x: number; y: number } | null>(null);
  const [hi, setHi] = useState(0);

  useLayoutEffect(() => {
    ref.current?.replaceChildren(...buildNodes(seed.current.initial, seed.current.chars));
  }, []);

  // Nothing is typed past STORY_MAX (a chip counts as its "@Name").
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const guard = (e: InputEvent) => {
      if (e.inputType.startsWith("insert") && e.inputType !== "insertFromPaste") {
        if (storyLength(readParts(el), seed.current.chars) >= STORY_MAX) e.preventDefault();
      }
    };
    el.addEventListener("beforeinput", guard);
    return () => el.removeEventListener("beforeinput", guard);
  }, []);

  const options: MentionOption[] = menu
    ? [
        ...chars.map((c, i) => ({
          kind: "char" as const,
          i,
          name: charName(chars, i),
          url: c.url,
        })),
        ...ASSET_SCENES.map((s, i) => ({ kind: "scene" as const, i, name: s.name, url: s.thumb })),
      ].filter((o) => o.name.toLowerCase().includes(menu.q.toLowerCase()))
    : [];

  /** Opens the list while the caret sits right after "@query". */
  const detectMention = () => {
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    if (
      !sel ||
      !sel.isCollapsed ||
      !node ||
      node.nodeType !== Node.TEXT_NODE ||
      !ref.current?.contains(node)
    ) {
      setMenu(null);
      return;
    }
    const before = (node.textContent ?? "").slice(0, sel.anchorOffset);
    const m = /(?:^|[\s\u00a0])@([^\s\u00a0@]{0,24})$/.exec(before);
    const box = wrapRef.current?.getBoundingClientRect();
    if (!m || !box) {
      setMenu(null);
      return;
    }
    const at = sel.anchorOffset - m[1].length - 1;
    const r = document.createRange();
    r.setStart(node, at);
    r.setEnd(node, at + 1);
    const rect = r.getBoundingClientRect();
    mentionNode.current = node as Text;
    setMenu({ q: m[1], at, x: rect.left - box.left, y: rect.bottom - box.top });
    setHi(0);
  };

  const sync = () => {
    if (ref.current) onChange(readParts(ref.current));
  };

  const pick = (o: MentionOption) => {
    const node = mentionNode.current;
    const sel = window.getSelection();
    if (!node || !menu || !sel || !ref.current) return;
    const r = document.createRange();
    r.setStart(node, menu.at);
    r.setEnd(node, Math.min(node.length, menu.at + 1 + menu.q.length));
    r.deleteContents();
    const space = document.createTextNode("\u00a0");
    r.insertNode(space);
    r.insertNode(chipNode({ t: o.kind, i: o.i }, chars));
    const caret = document.createRange();
    caret.setStart(space, 1);
    caret.collapse(true);
    sel.removeAllRanges();
    sel.addRange(caret);
    setMenu(null);
    ref.current.focus();
    sync();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (menu && options.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setHi((h) => (h + step + options.length) % options.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(options[Math.min(hi, options.length - 1)]);
        return;
      }
    }
    if (menu && e.key === "Escape") {
      // Closes the list, not the dialog.
      e.stopPropagation();
      setMenu(null);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      document.execCommand("insertLineBreak");
      sync();
    }
  };

  return (
    <div ref={wrapRef} className="mva-esd__field">
      <div
        ref={ref}
        className="mva-esd__input"
        role="textbox"
        aria-multiline="true"
        aria-labelledby="mva-esd-story"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        onInput={() => {
          sync();
          detectMention();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") detectMention();
        }}
        onClick={detectMention}
        onBlur={() => setMenu(null)}
        onPaste={(e) => {
          e.preventDefault();
          const el = ref.current;
          if (!el) return;
          const room = STORY_MAX - storyLength(readParts(el), chars);
          const text = e.clipboardData.getData("text/plain").slice(0, Math.max(0, room));
          if (text) document.execCommand("insertText", false, text);
        }}
      />
      {menu && options.length > 0 && (
        <ul
          className="mva-esd__menu"
          role="listbox"
          aria-label="Mention"
          style={{ left: menu.x, top: menu.y + 6 }}
        >
          {options.map((o, k) => (
            <li
              key={`${o.kind}${o.i}`}
              role="option"
              aria-selected={k === hi}
              className={`mva-esd__opt${k === hi ? " mva-esd__opt--on" : ""}`}
              // Keep the caret in the text while picking.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setHi(k)}
            >
              {o.url ? (
                <img
                  className={`mva-esd__opt-thumb mva-esd__opt-thumb--${o.kind}`}
                  src={o.url}
                  alt=""
                />
              ) : (
                <span className={`mva-esd__opt-thumb mva-esd__opt-thumb--${o.kind}`} />
              )}
              <span className="mva-esd__opt-name">{o.name}</span>
              <span className="mva-esd__opt-kind">{o.kind === "char" ? "Character" : "Scene"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * "Agent Editor/Scene List": one row of scene thumbs that scrolls sideways
 * and never wraps. A side fades out only where more scenes are hidden; on
 * desktop a < / > button on that fade scrolls one visible page. The selected
 * scene is kept in view. "Scene Thumb": Selected = 2px accent ring, Updating =
 * refresh icon, and that scene can't be picked.
 */
function SceneList({
  current,
  updating,
  onPick,
}: {
  current: number;
  updating: ReadonlySet<number>;
  onPick: (i: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  const measure = () => {
    const t = trackRef.current;
    if (!t) return;
    setEdge({
      start: t.scrollLeft <= 1,
      end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 1,
    });
  };

  useLayoutEffect(() => {
    const t = trackRef.current;
    if (!t) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(t);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const t = trackRef.current;
    const el = t?.children[current] as HTMLElement | undefined;
    if (!t || !el) return;
    if (el.offsetLeft < t.scrollLeft) t.scrollTo({ left: el.offsetLeft, behavior: "smooth" });
    else if (el.offsetLeft + el.offsetWidth > t.scrollLeft + t.clientWidth)
      t.scrollTo({ left: el.offsetLeft + el.offsetWidth - t.clientWidth, behavior: "smooth" });
  }, [current]);

  const page = (dir: 1 | -1) => {
    const t = trackRef.current;
    if (t) t.scrollBy({ left: dir * t.clientWidth, behavior: "smooth" });
  };

  return (
    <div
      className={`mva-esd__scenes${edge.start ? "" : " mva-esd__scenes--l"}${edge.end ? "" : " mva-esd__scenes--r"}`}
    >
      <div ref={trackRef} className="mva-esd__track" onScroll={measure}>
        {SEGMENTS.map((s, i) => {
          const busy = updating.has(i);
          return (
            <button
              key={s.title}
              type="button"
              className={`mva-esd__thumb${i === current ? " mva-esd__thumb--on" : ""}${busy ? " mva-esd__thumb--busy" : ""}`}
              aria-label={`Scene ${i + 1}${busy ? ", updating" : ""}`}
              aria-current={i === current ? "true" : undefined}
              disabled={busy}
              onClick={() => onPick(i)}
            >
              <img className="mva-esd__thumb-img" src={s.thumb} alt="" />
              <span className="mva-esd__thumb-num" aria-hidden="true">
                {i + 1}
              </span>
              {busy && (
                <span className="mva-esd__thumb-busy" aria-hidden="true">
                  <DpIcon name="ic_refresh" className="mva-esd__thumb-busy-icon" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <span className="mva-esd__fade mva-esd__fade--l" aria-hidden="true" />
      <span className="mva-esd__fade mva-esd__fade--r" aria-hidden="true" />
      {!edge.start && (
        <button
          type="button"
          className="mva-esd__page mva-esd__page--prev"
          aria-label="Previous scenes"
          onClick={() => page(-1)}
        >
          <DpIcon name="ic_chevron-left" className="mva-esd__page-icon" />
        </button>
      )}
      {!edge.end && (
        <button
          type="button"
          className="mva-esd__page mva-esd__page--next"
          aria-label="More scenes"
          onClick={() => page(1)}
        >
          <DpIcon name="ic_chevron-right" className="mva-esd__page-icon" />
        </button>
      )}
    </div>
  );
}
