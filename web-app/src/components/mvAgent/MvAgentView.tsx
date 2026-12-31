"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DetailNavbar } from "@/components/shell/DetailNavbar";
import { AgentSurvey } from "@/components/agent/AgentSurvey";
import { DpIcon } from "@/components/ui/DpIcon";
import { useCredits } from "@/components/providers/CreditsProvider";
import { useSubscribe } from "@/components/providers/SubscribeProvider";
import { useMvFlow } from "@/components/providers/MvFlowProvider";
import { useMediaQuery, PHONE_QUERY } from "@/lib/ssr";
import {
  RECENT_MV_PROJECTS,
  SCENE_STORIES,
  type StepId,
  type StoryPart,
} from "@/lib/mvAgent/content";
import { MAX_CHARACTERS } from "@/lib/mv/types";
import { MvAgentPanel, STORY_LABEL, STORY_START, type StoryKey } from "./MvAgentPanel";
import { MvStoryDialog } from "./MvStoryDialog";
import { useMvAgentRun, type MvMsg, type RunOptions } from "./useMvAgentRun";

/**
 * `/mv/agent` — the MV Agent chat room (Figma "MV Agent — Desktop, Tablet &
 * Phone layouts", 6822:44401; Auto mode 6942:56043).
 *
 * · Desktop / tablet: chat on the left, the workspace (stepper + the current
 *   step's content) on the right, 50 / 50 by default with a draggable divider.
 * · Phones: one column with a Chat / Workspace switch under the bar; a red dot
 *   on Workspace when the run has moved on since it was last opened, and
 *   "View in Workspace →" under the Agent's messages.
 *
 * Entry: Create on Home's or `/mv`'s Music Video composer (prompt, song and
 * characters come from `MvFlowProvider.compose`; `?mode=auto` for Auto), or a
 * Recent project on `/mv` (`?project=<id>`, reopened where it left off).
 * A cold load with neither starts the Figma demo prompt, so the room is never
 * empty for a reviewer opening the URL directly.
 */
const DEMO_PROMPT = "Make a night-drive MV about old memories, using our song.";

export function MvAgentView() {
  const { credits } = useCredits();
  const { openBuyCredits } = useSubscribe();
  const { compose, patchCompose, characterNames, setCharacterNames } = useMvFlow();
  const isPhone = useMediaQuery(PHONE_QUERY);

  // Read once on mount: the query string is only needed to start the run, so
  // no `useSearchParams` (AGENTS.md → Architecture).
  const [opts, setOpts] = useState<(RunOptions & { title: string | null }) | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const project = RECENT_MV_PROJECTS.find((p) => p.id === q.get("project"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL after hydration
    setOpts({
      prompt: project ? `Make "${project.title}".` : compose.description.trim() || DEMO_PROMPT,
      mode: q.get("mode") === "auto" ? "auto" : "guide",
      song: compose.song,
      resume: project?.resume ?? null,
      title: project?.title ?? (compose.settings.title.text.trim() || null),
    });
    // The compose snapshot at entry is what the run starts from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { s, submit, skip, send, setPaused } = useMvAgentRun(opts);
  const title = opts?.title ?? s.song?.title ?? "New Music Video";

  // The panel follows the run; a step the user picks holds until the run
  // reaches the next one.
  const [picked, setPicked] = useState<{ step: StepId; at: StepId } | null>(null);
  const selected = picked && picked.at === s.step ? picked.step : s.step;
  const select = (step: StepId) => setPicked({ step, at: s.step });

  // Phones: Chat / Workspace.
  const [tab, setTab] = useState<"chat" | "workspace">("chat");
  const [seen, setSeen] = useState<StepId>("asset");
  const news = s.step !== seen || (s.mvReady && seen !== "mv");
  const openWorkspace = (step?: StepId) => {
    if (step) select(step);
    setTab("workspace");
    setSeen(s.mvReady ? "mv" : s.step);
  };

  // Story › Concept / Outline: the block being edited in place. While it is
  // open the chat input carries an "Editing" chip, so the change can be typed
  // in the block or described to the Agent (product owner, 2026-12-31).
  const [story, setStory] = useState<Record<StoryKey, string>>(STORY_START);
  const [storyEdit, setStoryEdit] = useState<StoryKey | null>(null);

  const [draft, setDraft] = useState("");
  const fieldRef = useRef<HTMLInputElement>(null);
  const canSend = draft.trim().length > 0 && !s.running;
  const doSend = () => {
    if (!canSend) return;
    send(storyEdit ? `Change the ${STORY_LABEL[storyEdit]}: ${draft.trim()}` : draft.trim());
    setDraft("");
    setStoryEdit(null);
  };
  const edit = (request: string) => {
    setStoryEdit(null);
    setDraft(request);
    setTab("chat");
    window.setTimeout(() => fieldRef.current?.focus(), 0);
  };
  // Edit Story (a Storyboard card's Edit): the scene it opened on, each
  // scene's story text, and the scenes being re-made after an Update.
  const [sceneEdit, setSceneEdit] = useState<number | null>(null);
  const [lastScene, setLastScene] = useState(0);
  const [sceneStories, setSceneStories] = useState<StoryPart[][]>(SCENE_STORIES);
  const [updatingScenes, setUpdatingScenes] = useState<ReadonlySet<number>>(new Set());
  const closeScene = useCallback(() => setSceneEdit(null), []);
  const openScene = (i: number) => {
    setLastScene(i);
    setSceneEdit(i);
  };
  /** Update: save the changed stories and re-make those scenes (demo: 4s). */
  const updateScenes = (changed: Map<number, StoryPart[]>) => {
    setSceneStories((cur) => cur.map((p, i) => changed.get(i) ?? p));
    const ids = [...changed.keys()];
    setUpdatingScenes((cur) => new Set([...cur, ...ids]));
    setToast(ids.length === 1 ? `Updating scene ${ids[0] + 1}…` : `Updating ${ids.length} scenes…`);
    window.setTimeout(() => {
      setUpdatingScenes((cur) => new Set([...cur].filter((i) => !ids.includes(i))));
    }, 4000);
  };

  const saveStory = (key: StoryKey, text: string) => {
    setStory((cur) => ({ ...cur, [key]: text }));
    setStoryEdit(null);
    setToast(`${STORY_LABEL[key]} updated.`);
  };

  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep the newest message in view.
  const listRef = useRef<HTMLDivElement>(null);
  const count = s.messages.length;
  const lastLen = JSON.stringify(s.messages[count - 1] ?? "").length;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [count, lastLen, s.thinking, s.survey]);

  // Draggable divider (desktop): the chat column's share, 30 – 70%.
  const splitRef = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(50);
  const drag = (e: React.PointerEvent) => {
    const box = splitRef.current?.getBoundingClientRect();
    if (!box) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) =>
      setSplit(Math.min(70, Math.max(30, ((ev.clientX - box.left) / box.width) * 100)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const characters = compose.photos.map((photo, i) => ({
    photo,
    name: characterNames[i] || "",
  }));

  /** Character › Add › Upload / Library: new photos go after the current
   *  ones, up to MAX_CHARACTERS (the rest are dropped with a toast). */
  const addCharacters = (urls: string[]) => {
    const room = MAX_CHARACTERS - compose.photos.length;
    if (urls.length > room) setToast(`You can add up to ${MAX_CHARACTERS} characters.`);
    const added = urls.slice(0, Math.max(0, room)).map((url) => ({ id: crypto.randomUUID(), url }));
    if (!added.length) return;
    patchCompose({ photos: [...compose.photos, ...added] });
    setToast(added.length === 1 ? "Character added." : `${added.length} characters added.`);
  };
  /** Character › Add › Use a Sample: the picks replace the sample characters,
   *  after the user's own photos (the Home composer's rule). */
  const setSampleCharacters = (picks: { url: string; name: string }[]) => {
    const kept = compose.photos
      .map((photo, i) => ({ photo, name: characterNames[i] ?? "" }))
      .filter((x) => !x.photo.fromSample);
    const room = picks.slice(0, Math.max(0, MAX_CHARACTERS - kept.length));
    patchCompose({
      photos: [
        ...kept.map((x) => x.photo),
        ...room.map((p) => ({ id: crypto.randomUUID(), url: p.url, fromSample: true })),
      ],
    });
    const names = [...kept.map((x) => x.name), ...room.map((p) => p.name)];
    setCharacterNames((cur) => cur.map((n, i) => names[i] ?? ""));
  };

  return (
    <div className="agent-page mva-page">
      <DetailNavbar
        title={title}
        fallbackPath="/mv"
        mobileAction={
          <button
            type="button"
            className="agent-page__coin"
            aria-label="Credits"
            onClick={() => openBuyCredits()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/icons/ui/ic_credit.svg" alt="" />
            <span>{credits}</span>
          </button>
        }
      />

      {isPhone && (
        <div className="mva-switch" role="tablist" aria-label="View">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "chat"}
            className={`mva-switch__tab${tab === "chat" ? " mva-switch__tab--on" : ""}`}
            onClick={() => setTab("chat")}
          >
            Chat
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "workspace"}
            className={`mva-switch__tab${tab === "workspace" ? " mva-switch__tab--on" : ""}`}
            onClick={() => openWorkspace()}
          >
            Workspace
            {news && tab === "chat" && <span className="mva-switch__dot" aria-label="New" />}
          </button>
        </div>
      )}

      <div
        ref={splitRef}
        className={`mva-split${isPhone ? ` mva-split--${tab}` : ""}`}
        style={{ "--mva-chat": `${split}%` } as React.CSSProperties}
      >
        <section className="mva-chat" aria-label="Chat">
          <div className="agent-page__scroll" ref={listRef}>
            <div className="agent-page__list mva-list" aria-live="polite">
              {s.messages.map((m) => (
                <Message key={m.id} msg={m} isPhone={isPhone} onView={openWorkspace} />
              ))}
              {s.thinking && (
                <div className="agent-msg agent-msg--think">
                  <AgentHead busy />
                  <p className="agent-think">
                    Thinking &amp; analyzing
                    <span className="agent-think__dots" aria-hidden="true">
                      <b />
                      <b />
                      <b />
                      <b />
                    </span>
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="mva-dock">
            {s.survey && (
              <AgentSurvey key={s.survey.key} qs={s.survey.qs} onSubmit={submit} onAuto={skip} />
            )}
            <div className="agent-input">
              {storyEdit && (
                <div className="mva-edit-chip">
                  <DpIcon name="ic_edit" className="mva-edit-chip__icon" />
                  <span className="mva-edit-chip__label">
                    <span className="mva-edit-chip__verb">Editing</span>
                    {STORY_LABEL[storyEdit]}
                  </span>
                  <button
                    type="button"
                    className="mva-edit-chip__close"
                    aria-label="Stop editing"
                    onClick={() => setStoryEdit(null)}
                  >
                    <DpIcon name="ic_close" className="mva-edit-chip__close-icon" />
                  </button>
                </div>
              )}
              <input
                ref={fieldRef}
                className="agent-input__field"
                placeholder={
                  storyEdit
                    ? `Or describe the change to ${STORY_LABEL[storyEdit]} here…`
                    : "Type your message here…"
                }
                aria-label="Message"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    doSend();
                  }
                }}
              />
              <div className="agent-input__bar">
                <button
                  type="button"
                  className="agent-input__photo"
                  aria-label="Add"
                  onClick={() => setToast("Adding files in chat is coming soon.")}
                >
                  <DpIcon name="ic_add" className="agent-input__photo-icon" />
                </button>
                {s.running || s.paused ? (
                  // While the Agent works, Send becomes Pause (Figma 6926:57511).
                  <button
                    type="button"
                    className="mva-pause"
                    aria-label={s.paused ? "Resume" : "Pause"}
                    onClick={() => setPaused(!s.paused)}
                  >
                    <DpIcon name={s.paused ? "ic_play" : "ic_pause"} className="mva-pause__icon" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`agent-send${canSend ? " agent-send--on" : ""}`}
                    aria-label="Send"
                    disabled={!canSend}
                    onClick={doSend}
                  >
                    <DpIcon name="ic_arrow_right" className="agent-send__icon" />
                  </button>
                )}
              </div>
              {s.paused && (
                <div className="agent-page__toast" role="status">
                  Paused. Tap ▶ to continue.
                </div>
              )}
              {toast && !s.paused && (
                <div className="agent-page__toast" role="status">
                  {toast}
                </div>
              )}
            </div>
          </div>
        </section>

        {!isPhone && (
          <div
            className="mva-divider"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat and workspace"
            aria-valuenow={Math.round(split)}
            aria-valuemin={30}
            aria-valuemax={70}
            tabIndex={0}
            onPointerDown={drag}
            onDoubleClick={() => setSplit(50)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") setSplit((v) => Math.max(30, v - 5));
              if (e.key === "ArrowRight") setSplit((v) => Math.min(70, v + 5));
            }}
          />
        )}

        <section className="mva-work" aria-label="Workspace">
          <MvAgentPanel
            s={s}
            title={title}
            characters={characters}
            selected={selected}
            onSelect={select}
            onEdit={edit}
            onPublish={() => setToast("Publishing arrives with the MV Agent backend.")}
            onToast={setToast}
            onAddCharacters={addCharacters}
            onSetSamples={setSampleCharacters}
            story={story}
            storyEdit={storyEdit}
            onStoryEdit={setStoryEdit}
            onStorySave={saveStory}
            onEditScene={openScene}
            updatingScenes={updatingScenes}
          />
          <MvStoryDialog
            open={sceneEdit !== null}
            scene={sceneEdit ?? lastScene}
            stories={sceneStories}
            updating={updatingScenes}
            chars={characters.map((c, i) => ({
              name: c.name || `Character ${i + 1}`,
              url: c.photo.url,
            }))}
            onClose={closeScene}
            onUpdate={updateScenes}
          />
          {/* Phones hide the chat column (and its toast) while Workspace is shown,
              so Workspace actions — Change cover, Edit title — confirm here. */}
          {isPhone && tab === "workspace" && toast && (
            <div className="agent-page__toast mva-work__toast" role="status">
              {toast}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function AgentHead({ busy = false }: { busy?: boolean }) {
  return (
    <div className="agent-msg__hd">
      <span className={`agent-avatar${busy ? " agent-avatar--busy" : ""}`} aria-hidden="true">
        <DpIcon name="ic_star" className="agent-avatar__icon" />
      </span>
      <span>AI Agent</span>
    </div>
  );
}

function Message({
  msg,
  isPhone,
  onView,
}: {
  msg: MvMsg;
  isPhone: boolean;
  onView: (step: StepId) => void;
}) {
  if (msg.role === "user")
    return (
      <div className="agent-msg agent-msg--user">
        <div className="agent-bub">{msg.text}</div>
      </div>
    );
  const working = !!msg.checklist && msg.checklist.some((c) => !c.done);
  return (
    <div className="agent-msg agent-msg--agent" data-msg={msg.id}>
      <AgentHead busy={working || (!!msg.clips && msg.clips.done < msg.clips.total)} />
      <div className="agent-msg__body">
        <p className="agent-tx">{msg.text}</p>
      </div>
      <Acts text={msg.text} />
      {msg.checklist && (
        <ul className="mva-check">
          {msg.checklist.map((c) => (
            <li key={c.label} className={`mva-check__item${c.done ? "" : " mva-check__item--now"}`}>
              {c.done ? (
                <DpIcon name="ic_check" className="mva-check__icon" />
              ) : (
                <span className="mva-spin" aria-hidden="true" />
              )}
              {c.done ? c.label : `${nowLabel(c.label)}…`}
            </li>
          ))}
        </ul>
      )}
      {/* Progress only while clips are generating — once every clip is done the
          next message says so, and a full bar adds nothing (2026-12-30). */}
      {msg.clips && msg.clips.done < msg.clips.total && (
        <div className="mva-clips" role="status">
          <div className="mva-clips__row">
            <b>Generating {msg.clips.total} clips</b>
            <span>
              {msg.clips.done} of {msg.clips.total} done
            </span>
          </div>
          <span className="mva-clips__bar">
            <i style={{ width: `${(msg.clips.done / msg.clips.total) * 100}%` }} />
          </span>
        </div>
      )}
      {msg.note && <p className="mva-note">{msg.note}</p>}
      {isPhone && msg.view && (
        <button type="button" className="mva-view" onClick={() => onView(msg.view!)}>
          {msg.view === "mv" ? "View MV" : "View in Workspace"}
          <DpIcon name="ic_arrow_right" className="mva-view__icon" />
        </button>
      )}
    </div>
  );
}

/** "Wrote the timed script: 6 scenes" → "Writing the timed script". */
function nowLabel(done: string) {
  const base = done.split(":")[0];
  const map: Record<string, string> = {
    Wrote: "Writing",
    Picked: "Picking",
    Set: "Setting",
    Created: "Creating",
    Made: "Making",
    Put: "Putting",
  };
  const [verb, ...rest] = base.split(" ");
  return [map[verb] ?? verb, ...rest].join(" ");
}

function Acts({ text }: { text: string }) {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="agent-acts">
      <button
        type="button"
        aria-label="Copy"
        onClick={() => {
          navigator.clipboard?.writeText(text).catch(() => {});
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        }}
      >
        <DpIcon name={copied ? "ic_check" : "ic_copy"} className="agent-acts__icon" />
      </button>
      <button
        type="button"
        aria-label="Good"
        aria-pressed={vote === "up"}
        onClick={() => setVote(vote === "up" ? null : "up")}
      >
        <DpIcon name={vote === "up" ? "ic_like_on" : "ic_like_off"} className="agent-acts__icon" />
      </button>
      <button
        type="button"
        aria-label="Bad"
        aria-pressed={vote === "down"}
        onClick={() => setVote(vote === "down" ? null : "down")}
      >
        <DpIcon
          name={vote === "down" ? "ic_dislike_on" : "ic_dislike_off"}
          className="agent-acts__icon"
        />
      </button>
    </div>
  );
}
