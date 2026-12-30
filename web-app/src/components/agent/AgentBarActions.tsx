"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCredits } from "@/components/providers/CreditsProvider";
import { useSubscribe } from "@/components/providers/SubscribeProvider";
import { useIsMounted } from "@/lib/ssr";
import { DpIcon } from "@/components/ui/DpIcon";
import { useDismiss } from "@/components/home/ComposerMenu";

/** One past chat with an agent, as the Chats sheet lists it. */
export type ChatEntry = {
  id: string;
  title: string;
  group: "Today" | "Yesterday" | "Before";
};

const GROUPS: ChatEntry["group"][] = ["Today", "Yesterday", "Before"];

/**
 * The phone header's right side on the two agent landing pages, `/shorts`
 * and `/mv` (product owner, 2026-12-29): the credit balance, which opens Buy
 * Credits, and Chats, a bottom sheet of that agent's past chats grouped by
 * day, with New chat on top (Figma "AI Music Video — Chats", 7247:34757).
 */
export function AgentBarActions<T extends ChatEntry>({
  chats,
  onOpen,
  onNewChat,
}: {
  chats: T[];
  onOpen: (chat: T) => void;
  /** Takes the user back to the page's composer. */
  onNewChat: () => void;
}) {
  const { credits } = useCredits();
  const { openBuyCredits } = useSubscribe();
  const mounted = useIsMounted();
  const [open, setOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // Renames are prototype-only: they last until the page reloads.
  const [names, setNames] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [close] = useState(() => () => {
    setOpen(false);
    setMenuFor(null);
    setEditing(null);
  });
  useDismiss(open, panelRef, close);

  // The page under the sheet does not scroll while it is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const titleOf = (c: T) => names[c.id] ?? c.title;
  const saveName = (c: T, value: string) => {
    const name = value.trim();
    if (name) setNames((n) => ({ ...n, [c.id]: name }));
    setEditing(null);
  };

  return (
    <>
      <button
        type="button"
        className="agent-page__coin"
        aria-label="Credits"
        onClick={() => openBuyCredits()}
      >
        <img src="/assets/icons/ui/ic_credit.svg" alt="" />
        <span>{credits}</span>
      </button>
      <button
        type="button"
        className="agent-bar__chats"
        aria-label="Chats"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <DpIcon name="ic_chat" className="agent-bar__chats-icon" />
      </button>
      {open &&
        mounted &&
        createPortal(
          <div className="home-add-sheet">
            <div className="home-add-sheet__scrim" aria-hidden="true" />
            <div
              ref={panelRef}
              className="home-add-sheet__panel agent-chats"
              role="dialog"
              aria-modal="true"
              aria-label="Chats"
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest(".agent-chats__more, .agent-chats__menu"))
                  setMenuFor(null);
              }}
            >
              <span className="home-add-sheet__handle" aria-hidden="true" />
              <h2 className="agent-chats__title">Chats</h2>
              <div className="agent-chats__new-wrap">
                <button
                  type="button"
                  className="agent-chats__new"
                  onClick={() => {
                    close();
                    onNewChat();
                  }}
                >
                  <DpIcon name="ic_add" className="agent-chats__new-icon" />
                  New chat
                </button>
              </div>
              <div className="agent-chats__list">
                {chats.length === 0 && <p className="agent-chats__empty">No chats yet.</p>}
                {GROUPS.map((group) => {
                  const rows = chats.filter((c) => c.group === group);
                  if (!rows.length) return null;
                  return (
                    <section key={group} className="agent-chats__group" aria-label={group}>
                      <h3 className="agent-chats__label">{group}</h3>
                      <ul className="agent-chats__rows">
                        {rows.map((c) => (
                          <li key={c.id} className="agent-chats__row">
                            {editing === c.id ? (
                              <input
                                className="agent-chats__rename"
                                aria-label="Chat name"
                                defaultValue={titleOf(c)}
                                maxLength={80}
                                autoFocus
                                onFocus={(e) => e.currentTarget.select()}
                                onBlur={(e) => saveName(c, e.currentTarget.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveName(c, e.currentTarget.value);
                                  if (e.key === "Escape") {
                                    e.stopPropagation();
                                    setEditing(null);
                                  }
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                className="agent-chats__open"
                                onClick={() => {
                                  close();
                                  onOpen({ ...c, title: titleOf(c) });
                                }}
                              >
                                {titleOf(c)}
                              </button>
                            )}
                            <button
                              type="button"
                              className="agent-chats__more"
                              aria-label={`More options for ${titleOf(c)}`}
                              aria-haspopup="menu"
                              aria-expanded={menuFor === c.id}
                              onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}
                            >
                              <img src="/assets/icons/ui/ic_more.svg" alt="" />
                            </button>
                            {menuFor === c.id && (
                              <div className="agent-chats__menu" role="menu">
                                <button
                                  type="button"
                                  role="menuitem"
                                  className="agent-chats__menu-item"
                                  onClick={() => {
                                    setMenuFor(null);
                                    setEditing(c.id);
                                  }}
                                >
                                  Rename
                                </button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
