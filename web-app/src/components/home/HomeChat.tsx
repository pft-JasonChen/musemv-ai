"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useCredits } from "@/components/providers/CreditsProvider";
import { useSubscribe } from "@/components/providers/SubscribeProvider";
import { useMvFlow } from "@/components/providers/MvFlowProvider";
import { useSongFlow } from "@/components/providers/SongFlowProvider";
import { localePath } from "@/lib/i18n/config";
import { useMediaQuery, PHONE_QUERY } from "@/lib/ssr";
import { DpIcon } from "@/components/ui/DpIcon";
import { PhotoPicker } from "@/components/agent/PhotoPicker";
import { AGENT_PROMPT_KEY, IMG, PICK_CELL } from "@/lib/agent/content";
import {
  AGENT_FILES,
  AGENT_NAME,
  agentsForFiles,
  cardSummary,
  classify,
  DEFAULT_SETTINGS,
  filesQuestion,
  FOLLOW_UP,
  formatLength,
  hasIdea,
  ideaWords,
  imageName,
  MAX_IDEA,
  MV_MODELS,
  MV_RATIOS,
  MV_RESOLUTIONS,
  MV_TYPES,
  readyReply,
  SHORTS_LENGTHS,
  SHORTS_RATIOS,
  SHORTS_RESOLUTIONS,
  SONG_MODES,
  SONG_VOCALS,
  TYPE_NAME,
  TYPE_OPTIONS,
  unclearReply,
  unsupportedFiles,
  withMvModel,
  type AgentKind,
  type CardSettings,
  type ChatFiles,
} from "@/lib/home/genericAgent";
import type { GuideMode } from "./ComposerMenu";

/** What Home's input sends into the chat (PRD §4). `kind` is the type chip
 *  the user picked, if any; `settings` what the desktop input already set
 *  (AG-15). */
export type ChatStart = {
  text: string;
  kind: AgentKind | null;
  files: ChatFiles;
  settings?: Partial<CardSettings>;
  guide: GuideMode;
};

type Msg =
  | { id: number; role: "user"; text: string; files?: ChatFiles }
  | {
      id: number;
      role: "agent";
      text: string;
      options?: "types" | "files";
      agents?: AgentKind[];
      card?: boolean;
      error?: string;
    };

/** `Omit` over each member, so a new message can carry its own fields. */
type NewMsg = Msg extends infer M ? (M extends Msg ? Omit<M, "id"> : never) : never;

type Card = {
  kind: AgentKind;
  settings: CardSettings;
  idea: string;
  notUsed: string[];
  expanded: boolean;
};

const HOME_PLACEHOLDER = "Tell me what you want to make: a music video, a short video or a song…";
const THINK_MS = 900;
/** The demo photos a "+" adds, in turn (the picker's sample cut). */
const DEMO_IMAGES = [IMG.picked, IMG.bag, IMG.pet, IMG.sample, IMG.product];

const join = (a: string, b: string) => (a && b ? `${a}\n${b}` : a || b);
const mergeFiles = (a: ChatFiles, b: ChatFiles): ChatFiles => ({
  song: b.song ?? a.song,
  images: [...a.images, ...b.images],
});

/**
 * Home's AI chat (home redesign PRD §4, Figma "AI chat and assignment card",
 * 2026-12-28): after Send the page becomes a conversation with the Generic
 * Agent, which hands the work to the MV Agent, the Shorts Agent or AI Song
 * through an "Assign to …" card. Nothing is charged and nothing leaves Home
 * until Confirm (SUP-7, AI-9). Not kept: leaving Home ends it (SUP-6).
 */
export function HomeChat({ start, onExit }: { start: ChatStart; onExit: () => void }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const { credits } = useCredits();
  const { openBuyCredits } = useSubscribe();
  const { compose, patchCompose } = useMvFlow();
  const { patchSongCompose } = useSongFlow();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const [draft, setDraft] = useState("");
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [picker, setPicker] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** Every file sent so far, for rendering (the ref below is for replies). */
  const [chatFiles, setChatFiles] = useState<ChatFiles>({ song: null, images: [] });

  // The conversation so far, read by the replies (refs: a reply runs after a
  // timer, on whatever the latest state is).
  const convo = useRef({
    kind: start.kind,
    idea: "",
    files: { song: null, images: [] } as ChatFiles,
    askedFollowUp: false,
    pendingKind: null as AgentKind | null,
    failed: false,
  });
  const cardRef = useRef<Card | null>(null);
  useEffect(() => {
    cardRef.current = card;
  }, [card]);
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  // AI-10: new messages scroll into view.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const last = el.lastElementChild;
    last?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, thinking, card?.expanded]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const push = (m: NewMsg) => setMsgs((list) => [...list, { ...m, id: nextId.current++ } as Msg]);
  /** Options under a message are answered once, then go (Figma 7193:79028). */
  const settle = (id: number) =>
    setMsgs((list) =>
      list.map((m) => (m.id === id && m.role === "agent" ? { ...m, options: undefined } : m)),
    );
  const think = (then: () => void) => {
    setThinking(true);
    timers.current.push(
      window.setTimeout(() => {
        setThinking(false);
        then();
      }, THINK_MS),
    );
  };

  // ── Replies ──────────────────────────────────────────────────────────────

  const showCard = (kind: AgentKind, notUsed: string[]) => {
    const c = convo.current;
    c.kind = kind;
    // AG-15: what the desktop input set rides along for the type it was set
    // for; any other agent starts from its defaults (AG-4, AG-8).
    const carried = kind === start.kind ? start.settings : undefined;
    const settings: CardSettings = {
      mv: { ...DEFAULT_SETTINGS.mv, ...(carried?.mv ?? {}) },
      shorts: { ...DEFAULT_SETTINGS.shorts, ...(carried?.shorts ?? {}) },
      song: { ...DEFAULT_SETTINGS.song, ...(carried?.song ?? {}) },
    };
    // One card at a time: an older one leaves the conversation.
    setMsgs((list) => list.map((m) => (m.role === "agent" && m.card ? { ...m, card: false } : m)));
    setCard({ kind, settings, idea: c.idea, notUsed, expanded: false });
    push({ role: "agent", text: readyReply(kind), card: true });
  };

  /** Type known: one follow-up if the idea is thin (AI-3), the file question
   *  if the agent cannot use a file (AG-3), else the card. */
  const proceed = (kind: AgentKind) => {
    const c = convo.current;
    c.kind = kind;
    if (!hasIdea(c.idea) && !c.askedFollowUp) {
      c.askedFollowUp = true;
      push({ role: "agent", text: FOLLOW_UP[kind] });
      return;
    }
    const bad = unsupportedFiles(kind, c.files);
    if (bad.length) {
      c.pendingKind = kind;
      push({ role: "agent", text: filesQuestion(kind, bad), options: "files" });
      return;
    }
    showCard(kind, []);
  };

  const route = (text: string) => {
    const c = convo.current;
    // ST-8 demo: "[fail]" fails the first reply, as on the other screens.
    if (/\[fail\]/i.test(text) && !c.failed) {
      c.failed = true;
      push({ role: "agent", text: "Something went wrong. Please try again.", error: text });
      return;
    }
    const intent = text ? classify(text) : ({ type: "unclear" } as const);
    // Only words about the idea go on the card: "Make a music video" alone
    // names the type and nothing else.
    const clean = text.replace(/\[fail\]/gi, "").trim();
    if (intent.type !== "greeting" && ideaWords(clean) > 0) c.idea = join(c.idea, clean);
    if (!c.kind) {
      if (intent.type !== "kind") {
        push({ role: "agent", text: unclearReply(intent), options: "types" });
        return;
      }
      c.kind = intent.kind;
    }
    proceed(c.kind);
  };

  const userSays = (text: string, files: ChatFiles = { song: null, images: [] }) => {
    const c = convo.current;
    c.files = mergeFiles(c.files, files);
    setChatFiles(c.files);
    const hasFiles = !!files.song || files.images.length > 0;
    // Typing instead of tapping answers the open options too: they go.
    setMsgs((list) =>
      list.map((m) =>
        m.role === "agent" && (m.options || m.agents)
          ? { ...m, options: undefined, agents: undefined }
          : m,
      ),
    );
    // A chip's Send can carry settings alone (Custom lyrics left blank): no
    // empty bubble then.
    if (text || hasFiles) push({ role: "user", text, files: hasFiles ? files : undefined });
    const open = cardRef.current;
    if (open) {
      // AI-8: once the card is up, more words and files go into it.
      think(() => {
        setCard((cur) => (cur ? { ...cur, idea: join(cur.idea, text) } : cur));
        c.idea = join(c.idea, text);
        const bad = unsupportedFiles(open.kind, c.files);
        if (bad.length > open.notUsed.length)
          setCard((cur) => (cur ? { ...cur, notUsed: bad } : cur));
        push({ role: "agent", text: "Added to the card." });
      });
      return;
    }
    think(() => route(text));
  };

  // The first message: what Home's input sent. Deferred a tick and cancelled
  // on cleanup, so Strict Mode's mount → unmount → mount sends it once.
  useEffect(() => {
    const id = window.setTimeout(() => userSays(start.text.trim(), start.files), 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Answers to options ───────────────────────────────────────────────────

  const pickType = (msgId: number, kind: AgentKind, label: string) => {
    settle(msgId);
    push({ role: "user", text: label });
    think(() => proceed(kind));
  };
  const filesYes = (msgId: number) => {
    settle(msgId);
    push({ role: "user", text: "Yes, continue" });
    const c = convo.current;
    const kind = c.pendingKind!;
    think(() => showCard(kind, unsupportedFiles(kind, c.files)));
  };
  const filesNo = (msgId: number) => {
    settle(msgId);
    push({ role: "user", text: "No, show other agents" });
    const c = convo.current;
    const agents = agentsForFiles(c.files).filter((k) => k !== c.pendingKind);
    think(() =>
      agents.length
        ? push({
            role: "agent",
            text:
              agents.length === 1
                ? "This agent can use all your files:"
                : "These agents can use all your files:",
            agents,
          })
        : push({
            role: "agent",
            text: "None of the agents can use all your files. Pick another agent, or remove the files and start again.",
            options: "types",
          }),
    );
  };
  const pickAgent = (msgId: number, kind: AgentKind) => {
    setMsgs((list) =>
      list.map((m) => (m.id === msgId && m.role === "agent" ? { ...m, agents: undefined } : m)),
    );
    push({ role: "user", text: AGENT_NAME[kind] });
    think(() => showCard(kind, []));
  };
  const retry = (msgId: number, text: string) => {
    setMsgs((list) => list.filter((m) => m.id !== msgId));
    think(() => route(text));
  };

  // ── The card ─────────────────────────────────────────────────────────────

  /** AG-8: another agent; settings go back to its defaults, the idea stays. */
  const reassign = (kind: AgentKind) => {
    const c = convo.current;
    c.idea = card?.idea ?? c.idea;
    c.askedFollowUp = true;
    setCard(null);
    setMsgs((list) => list.map((m) => (m.role === "agent" && m.card ? { ...m, card: false } : m)));
    push({ role: "user", text: AGENT_NAME[kind] });
    think(() => proceed(kind));
  };

  const confirm = () => {
    if (!card) return;
    const idea = card.idea.trim();
    requireLogin(() => {
      if (card.kind === "mv") {
        const s = card.settings.mv;
        patchCompose({
          description: idea,
          mvType:
            s.mvType === "Mix"
              ? "hybrid"
              : s.mvType === "Storytelling"
                ? "storytelling"
                : "singing",
          settings: {
            ...compose.settings,
            ratio: s.ratio,
            resolution: s.resolution === "1080p" || s.resolution === "4K" ? "High" : "Standard",
          },
        });
        router.push(
          localePath(locale, start.guide === "auto" ? "/mv/agent?mode=auto" : "/mv/agent"),
        );
      } else if (card.kind === "shorts") {
        try {
          sessionStorage.setItem(AGENT_PROMPT_KEY, idea);
        } catch {
          // Storage blocked: the Agent falls back to its default flow.
        }
        router.push(localePath(locale, "/agent?flow=prompt"));
      } else {
        const custom = card.settings.song.mode === "Custom";
        // SUP-4: Simple puts the idea in "Describe", Custom in the lyrics.
        patchSongCompose({
          mode: custom ? "custom" : "simple",
          instrumental: card.settings.song.vocals === "Instrumental",
          ...(custom ? { lyrics: idea } : { describe: idea }),
        });
        router.push(localePath(locale, "/song/create"));
      }
    });
  };

  // ── Input ────────────────────────────────────────────────────────────────

  const canSend = !thinking && (draft.trim() !== "" || draftImages.length > 0);
  const send = () => {
    if (!canSend) return;
    userSays(draft.trim(), { song: null, images: draftImages });
    setDraft("");
    setDraftImages([]);
  };
  const addImage = () => {
    const total = convo.current.files.images.length + draftImages.length;
    if (total >= 5) {
      setToast("You can add up to 5 images."); // ST-7
      return;
    }
    setPicker(true);
  };

  const imageOffset = (msgIndex: number) =>
    msgs
      .slice(0, msgIndex)
      .reduce((n, m) => n + (m.role === "user" ? (m.files?.images.length ?? 0) : 0), 0);

  return (
    <div className={`home-chat${isPhone ? " home-chat--phone" : ""}`}>
      {isPhone && (
        <header className="home-chat__bar">
          <button type="button" className="home-chat__back" aria-label="Back" onClick={onExit}>
            <DpIcon name="ic_arrow_left" className="home-chat__back-icon" />
          </button>
          <p className="home-chat__title">AI Agent</p>
          <button
            type="button"
            className="agent-page__coin"
            aria-label="Credits"
            onClick={() => openBuyCredits()}
          >
            <img src="/assets/icons/ui/ic_credit.svg" alt="" />
            <span>{credits}</span>
          </button>
        </header>
      )}

      <div className="home-chat__list" ref={listRef} aria-live="polite">
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={m.id} className="agent-msg agent-msg--user">
              {m.files && <FileRow files={m.files} offset={imageOffset(i)} />}
              {m.text && <div className="agent-bub">{m.text}</div>}
            </div>
          ) : m.error !== undefined ? (
            <div key={m.id} className="home-chat__error" role="alert">
              <DpIcon name="ic_alert" className="home-chat__error-icon" />
              <span>{m.text}</span>
              <button
                type="button"
                className="home-chat__pill"
                onClick={() => retry(m.id, m.error!)}
              >
                Try again
              </button>
            </div>
          ) : (
            <div key={m.id} className="agent-msg agent-msg--agent">
              <AgentHead />
              <p className="agent-tx">{m.text}</p>
              {m.options === "types" && (
                <div className="home-chat__options">
                  {TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.kind}
                      type="button"
                      className="home-chat__pill"
                      onClick={() => pickType(m.id, o.kind, o.label)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
              {m.options === "files" && (
                <div className="home-chat__options">
                  <button type="button" className="home-chat__pill" onClick={() => filesYes(m.id)}>
                    Yes, continue
                  </button>
                  <button type="button" className="home-chat__pill" onClick={() => filesNo(m.id)}>
                    No, show other agents
                  </button>
                </div>
              )}
              {m.agents && (
                <div className="home-chat__agents">
                  {m.agents.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="home-chat__agent"
                      onClick={() => pickAgent(m.id, k)}
                    >
                      <span className="home-chat__agent-name">{AGENT_NAME[k]}</span>
                      <span className="home-chat__agent-desc">{AGENT_FILES[k]}</span>
                    </button>
                  ))}
                </div>
              )}
              {m.card && card && (
                <AssignCard
                  card={card}
                  files={chatFiles}
                  isPhone={isPhone}
                  onChange={(c) => setCard(c)}
                  onReassign={reassign}
                  onConfirm={confirm}
                />
              )}
            </div>
          ),
        )}
        {thinking && (
          <p className="home-chat__thinking" role="status">
            <span className="home-chat__spinner" aria-hidden="true" />
            Thinking…
          </p>
        )}
      </div>

      <div className="home-chat__dock">
        <div className="agent-composer__card home-chat__input">
          <div className="agent-composer__top">
            {draftImages.length > 0 && (
              <div className="home-chat__draft">
                {draftImages.map((src, i) => (
                  <span key={i} className="home-chat__draft-img">
                    <img src={src} alt="" />
                    <button
                      type="button"
                      className="home-chat__draft-x"
                      aria-label={`Remove image ${i + 1}`}
                      onClick={() => setDraftImages((l) => l.filter((_, j) => j !== i))}
                    >
                      <DpIcon name="ic_close" className="home-chat__draft-x-icon" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <textarea
              ref={fieldRef}
              className="agent-composer__input"
              placeholder={HOME_PLACEHOLDER}
              aria-label="Message"
              rows={isPhone ? 2 : 1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
            />
          </div>
          <div className="agent-composer__bar">
            <div className="agent-composer__tools">
              <button
                type="button"
                className="agent-composer__add"
                aria-label="Add photo"
                onClick={addImage}
              >
                <DpIcon name="ic_add" className="agent-composer__add-icon" />
              </button>
            </div>
            <button
              type="button"
              className={`agent-composer__create agent-composer__create--icon${canSend ? " agent-composer__create--on" : ""}`}
              aria-label="Send"
              disabled={!canSend}
              onClick={send}
            >
              <DpIcon name="ic_arrow_right" className="agent-composer__create-icon" />
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="agent-page__toast" role="status">
          {toast}
        </div>
      )}

      <PhotoPicker
        sheet={picker ? "recents" : null}
        hintCell={PICK_CELL.model}
        onPick={() => {
          setDraftImages((l) => {
            const n = convo.current.files.images.length + l.length;
            return [...l, DEMO_IMAGES[n % DEMO_IMAGES.length]];
          });
          setPicker(false);
        }}
        onClose={() => setPicker(false)}
      />
    </div>
  );
}

function AgentHead() {
  return (
    <div className="agent-msg__hd">
      <span className="agent-avatar" aria-hidden="true">
        <DpIcon name="ic_star" className="agent-avatar__icon" />
      </span>
      <span>AI Agent</span>
    </div>
  );
}

/** A user message's files: Song, then Image 1…5 (SUP-30). */
function FileRow({ files, offset }: { files: ChatFiles; offset: number }) {
  return (
    <div className="home-chat__files">
      {files.song && (
        <figure className="home-chat__file">
          <img src={files.song.art} alt="" />
          <figcaption>Song</figcaption>
        </figure>
      )}
      {files.images.map((src, i) => (
        <figure key={i} className="home-chat__file">
          <img src={src} alt="" />
          <figcaption>{imageName(offset + i)}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * "Assign to …" (PRD AI-5 … AI-7, AG-6 … AG-9, SUP-31; Figma component
 * "Assignment card", 7193:78223 / 78428). Collapsed: title, summary, Edit and
 * Confirm. Edit opens every setting of that agent, the idea and "Not the right
 * agent?"; Edit becomes Done. No Guide me / Auto on the card (AG-11).
 */
function AssignCard({
  card,
  files,
  isPhone,
  onChange,
  onReassign,
  onConfirm,
}: {
  card: Card;
  files: ChatFiles;
  isPhone: boolean;
  onChange: (c: Card) => void;
  onReassign: (k: AgentKind) => void;
  onConfirm: () => void;
}) {
  const { kind, settings, expanded } = card;
  const tooLong = card.idea.length > MAX_IDEA;
  const set = <K extends AgentKind>(k: K, patch: Partial<CardSettings[K]>) =>
    onChange({ ...card, settings: { ...settings, [k]: { ...settings[k], ...patch } } });
  const usedImages = files.images.filter((_, i) => !card.notUsed.includes(imageName(i)));
  const refs = kind === "song" ? [] : usedImages;

  const actions = (
    <div className="ga-card__actions">
      <button
        type="button"
        className="ga-card__btn"
        aria-expanded={expanded}
        onClick={() => onChange({ ...card, expanded: !expanded })}
      >
        {expanded ? "Done" : "Edit"}
      </button>
      <button
        type="button"
        className="ga-card__btn ga-card__btn--primary"
        disabled={tooLong}
        onClick={onConfirm}
      >
        Confirm
      </button>
    </div>
  );

  if (!expanded)
    return (
      <section className="ga-card" aria-label={`Assign to ${AGENT_NAME[kind]}`}>
        <div className="ga-card__head">
          <div className="ga-card__titles">
            <h3 className="ga-card__title">Assign to {AGENT_NAME[kind]}</h3>
            <p className="ga-card__summary">{cardSummary(kind, settings, files)}</p>
          </div>
          {actions}
        </div>
      </section>
    );

  const others = (["mv", "shorts", "song"] as AgentKind[]).filter((k) => k !== kind);
  return (
    <section
      className={`ga-card ga-card--open${isPhone ? " ga-card--phone" : ""}`}
      aria-label={`Assign to ${AGENT_NAME[kind]}`}
    >
      <h3 className="ga-card__title">Assign to {AGENT_NAME[kind]}</h3>
      <div className="ga-card__body">
        <Row label="Type">
          <span>{TYPE_NAME[kind]}</span>
        </Row>
        {kind === "mv" && (
          <>
            <Row label="Song">
              {files.song ? (
                <span>{files.song.title}</span>
              ) : (
                <span className="ga-card__muted">Add later in MV Agent</span>
              )}
            </Row>
            <Pills
              label="Model"
              options={MV_MODELS}
              value={settings.mv.model}
              onPick={(v) =>
                onChange({ ...card, settings: { ...settings, mv: withMvModel(settings.mv, v) } })
              }
            />
            <Pills
              label="Aspect ratio"
              options={MV_RATIOS}
              value={settings.mv.ratio}
              onPick={(v) => set("mv", { ratio: v })}
            />
            <Pills
              label="Resolution"
              options={MV_RESOLUTIONS}
              value={settings.mv.resolution}
              disabled={settings.mv.model === "Seedance 2.5" ? ["4K"] : []}
              onPick={(v) => set("mv", { resolution: v })}
            />
            {files.song && (
              <Row label="Length">
                <span>{formatLength(files.song.durationSec)}</span>
              </Row>
            )}
            <Pills
              label="MV type"
              options={MV_TYPES}
              value={settings.mv.mvType}
              onPick={(v) => set("mv", { mvType: v })}
            />
          </>
        )}
        {kind === "shorts" && (
          <>
            <Pills
              label="Aspect ratio"
              options={SHORTS_RATIOS}
              value={settings.shorts.ratio}
              onPick={(v) => set("shorts", { ratio: v })}
            />
            <Pills
              label="Resolution"
              options={SHORTS_RESOLUTIONS}
              value={settings.shorts.resolution}
              onPick={(v) => set("shorts", { resolution: v })}
            />
            <Pills
              label="Length"
              options={SHORTS_LENGTHS}
              value={settings.shorts.length}
              onPick={(v) => set("shorts", { length: v })}
            />
          </>
        )}
        {kind === "song" && (
          <>
            <Pills
              label="Mode"
              options={SONG_MODES}
              value={settings.song.mode}
              onPick={(v) => set("song", { mode: v })}
            />
            <Pills
              label="Vocals"
              options={SONG_VOCALS}
              value={settings.song.vocals}
              onPick={(v) => set("song", { vocals: v })}
            />
          </>
        )}
        {card.notUsed.length > 0 && (
          <Row label="Not used">
            <span className="ga-card__muted">{card.notUsed.join(", ")}</span>
          </Row>
        )}
        {refs.length > 0 && (
          <Row label="Refs">
            <span className="ga-card__refs">
              {refs.map((src, i) => (
                <img key={i} src={src} alt={imageName(i)} />
              ))}
            </span>
          </Row>
        )}
        <label className="ga-card__idea">
          <span className="ga-card__idea-label">Idea</span>
          <textarea
            className="ga-card__idea-field"
            rows={2}
            value={card.idea}
            onChange={(e) => onChange({ ...card, idea: e.target.value })}
          />
          {tooLong && (
            <span className="ga-card__warn">
              Shorten your idea to {MAX_IDEA.toLocaleString("en-US")} characters to continue.
            </span>
          )}
        </label>
      </div>
      <div className="ga-card__foot">
        <p className="ga-card__switch">
          Not the right agent?
          {others.map((k) => (
            <button key={k} type="button" className="ga-card__link" onClick={() => onReassign(k)}>
              {AGENT_NAME[k]}
            </button>
          ))}
        </p>
        {actions}
      </div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ga-card__row">
      <span className="ga-card__label">{label}</span>
      <div className="ga-card__value">{children}</div>
    </div>
  );
}

function Pills<T extends string>({
  label,
  options,
  value,
  disabled = [],
  onPick,
}: {
  label: string;
  options: readonly T[];
  value: T;
  disabled?: T[];
  onPick: (v: T) => void;
}) {
  return (
    <div className="ga-card__row">
      <span className="ga-card__label" id={`ga-${label}`}>
        {label}
      </span>
      <div
        className="ga-card__value ga-card__pills"
        role="radiogroup"
        aria-labelledby={`ga-${label}`}
      >
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === value}
            disabled={disabled.includes(o)}
            className={`ga-card__pill${o === value ? " ga-card__pill--on" : ""}`}
            onClick={() => onPick(o)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
