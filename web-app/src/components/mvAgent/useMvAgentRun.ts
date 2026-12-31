"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SurveyAnswer, SurveyQ } from "@/lib/agent/engine";
import type { Song } from "@/lib/mv/types";
import { SAMPLE_SONGS } from "@/lib/mv/mock";
import {
  AUTO_STEPS,
  SEGMENTS,
  STORY_CONCEPT,
  VISUAL_STYLE_CHOICES,
  type StepId,
  type VisualStyle,
} from "@/lib/mvAgent/content";

/**
 * The MV Agent's demo run: a scripted conversation that fills the workspace
 * step by step — Asset › Story › Storyboard › MV — in Guide me (the Agent asks
 * before each step) or Auto (it makes every call and only reports). The
 * backend is not built (DEP-2), so timing and content are fixtures.
 *
 * The run is one async script. Every pause in it goes through `wait`, which
 * also honours Pause (the send button turns into ⏸ while the Agent works,
 * Figma 6926:57511) and stops for good when the page unmounts.
 */

export type ClipState = "locked" | "editable" | "generating" | "ready";

export type MvMsg =
  | { id: number; role: "user"; text: string }
  | {
      id: number;
      role: "agent";
      text: string;
      /** Auto mode's running list (Figma 6942:56044). */
      checklist?: { label: string; done: boolean }[];
      /** "You can leave this page." under a list or progress card. */
      note?: string;
      /** The clips progress card (Figma "Agent Chat/Clips Card"). */
      clips?: { done: number; total: number };
      /** Phones: "View in Workspace →" jumps to this step. */
      view?: StepId;
    };

export type StepStatus = "todo" | "current" | "done";

export interface MvRunState {
  messages: MvMsg[];
  /** The step the run has reached. */
  step: StepId;
  status: Record<StepId, StepStatus>;
  song: Song | null;
  style: VisualStyle | null;
  scenesReady: boolean;
  /** Story › which part is being written; null when none is. */
  writing: "concept" | "outline" | "script" | null;
  concept: boolean;
  outline: boolean;
  script: boolean;
  /** Storyboard cards' clip state, one per segment; null until made. */
  clips: ClipState[] | null;
  mvReady: boolean;
  survey: { key: number; qs: SurveyQ[] } | null;
  /** The Agent is working (send is ⏸). */
  running: boolean;
  paused: boolean;
  /** Agent "thinking" dots under the last message. */
  thinking: boolean;
}

const INITIAL: MvRunState = {
  messages: [],
  step: "asset",
  status: { asset: "current", story: "todo", storyboard: "todo", mv: "todo" },
  song: null,
  style: null,
  scenesReady: false,
  writing: null,
  concept: false,
  outline: false,
  script: false,
  clips: null,
  mvReady: false,
  survey: null,
  running: false,
  paused: false,
  thinking: false,
};

const ORDER: StepId[] = ["asset", "story", "storyboard", "mv"];

export interface RunOptions {
  prompt: string;
  mode: "guide" | "auto";
  song: Song | null;
  /** Reopen a saved project at a point of the run, without the timing. */
  resume?: "done" | "storyboard" | null;
}

class Stopped extends Error {}

export function useMvAgentRun(opts: RunOptions | null) {
  const [s, setS] = useState<MvRunState>(INITIAL);
  const patch = useCallback((p: Partial<MvRunState> | ((x: MvRunState) => Partial<MvRunState>)) => {
    setS((x) => ({ ...x, ...(typeof p === "function" ? p(x) : p) }));
  }, []);

  const fast = useRef(false);
  const paused = useRef(false);
  const resumeFn = useRef<(() => void) | null>(null);
  const answer = useRef<((a: SurveyAnswer[]) => void) | null>(null);
  /** The open survey's "Skip the rest and generate". */
  const skipRest = useRef<(() => void) | null>(null);
  /** Set by Skip the rest: every later question takes its suggested answer. */
  const autoRest = useRef(false);
  const reply = useRef<((text: string) => void) | null>(null);
  const nextId = useRef(1);

  const setPaused = useCallback(
    (v: boolean) => {
      paused.current = v;
      patch({ paused: v });
      if (!v) {
        resumeFn.current?.();
        resumeFn.current = null;
      }
    },
    [patch],
  );

  useEffect(() => {
    if (!opts) return;
    const o = opts;
    // One token per run: React's dev double-mount starts a second run, and
    // the first must stop at its next pause instead of writing into it.
    const token = { alive: true };
    paused.current = false;
    autoRest.current = false;

    const wait = async (ms: number) => {
      if (!token.alive) throw new Stopped();
      if (!fast.current) await new Promise<void>((r) => window.setTimeout(r, ms));
      while (paused.current && token.alive) await new Promise<void>((r) => (resumeFn.current = r));
      if (!token.alive) throw new Stopped();
    };
    const say = (m: Omit<Extract<MvMsg, { role: "agent" }>, "id" | "role">) => {
      const id = nextId.current++;
      patch((x) => ({ messages: [...x.messages, { id, role: "agent", ...m }] }));
      return id;
    };
    const user = (text: string) =>
      patch((x) => ({ messages: [...x.messages, { id: nextId.current++, role: "user", text }] }));
    const edit = (id: number, p: Partial<Extract<MvMsg, { role: "agent" }>>) =>
      patch((x) => ({
        messages: x.messages.map((m) => (m.id === id && m.role === "agent" ? { ...m, ...p } : m)),
      }));
    const think = async (ms = 900) => {
      patch({ thinking: true });
      await wait(ms);
      patch({ thinking: false });
    };
    /** Each question's suggested row — what the agent would pick. */
    const defaults = (qs: SurveyQ[]): SurveyAnswer[] =>
      qs.map((q) => {
        const k = Math.min(q.pick ?? 0, q.options.length - 1);
        return { label: q.label ?? "", value: q.options[k].title, index: k };
      });
    const ask = (qs: SurveyQ[]) => {
      // After "Skip the rest and generate" the agent answers for the user.
      if (autoRest.current) return Promise.resolve(defaults(qs));
      // A reopened project runs instantly only up to its first question.
      fast.current = false;
      patch({ survey: { key: nextId.current++, qs }, running: false });
      return new Promise<SurveyAnswer[]>((resolve) => {
        const close = () => {
          answer.current = null;
          skipRest.current = null;
          patch({ survey: null, running: true });
        };
        answer.current = (a) => {
          close();
          const picked = a.map((x) => x.value).join(" · ");
          if (picked) user(picked);
          resolve(a);
        };
        skipRest.current = () => {
          close();
          autoRest.current = true;
          user("Skip the rest and generate");
          say({ text: "Got it. I'll make the rest of the calls and generate your MV." });
          resolve(defaults(qs));
        };
      });
    };
    const reach = (step: StepId) =>
      patch((x) => {
        const i = ORDER.indexOf(step);
        const status = { ...x.status };
        ORDER.forEach((id, j) => (status[id] = j < i ? "done" : j === i ? "current" : "todo"));
        return { step, status };
      });
    const finish = () =>
      patch((x) => ({ status: { ...x.status, mv: "done" }, mvReady: true, running: false }));

    const makeClips = async (msgId: number | null) => {
      patch({ clips: SEGMENTS.map(() => "generating") });
      for (let i = 0; i < SEGMENTS.length; i++) {
        await wait(1100);
        patch((x) => ({
          clips: x.clips?.map((c, j) => (j === i ? "ready" : c)) ?? null,
        }));
        if (msgId !== null) edit(msgId, { clips: { done: i + 1, total: SEGMENTS.length } });
      }
    };

    const auto = async (song: Song) => {
      const steps = AUTO_STEPS.map((label) => ({ label, done: false }));
      const tick = (id: number, n: number) =>
        edit(id, { checklist: steps.map((x, i) => ({ ...x, done: i < n })) });
      const id = say({
        text: "I will make every creative call for you.",
        checklist: steps.slice(0, 1),
        note: "You can leave this page.",
        view: "story",
      });
      const show = (n: number) =>
        edit(id, { checklist: steps.slice(0, n + 1).map((x, i) => ({ ...x, done: i < n })) });
      patch({ song, scenesReady: true });
      reach("story");
      patch({ writing: "concept" });
      await wait(1400);
      patch({ concept: true, writing: "outline" });
      show(1);
      await wait(1400);
      patch({ outline: true, writing: null, style: VISUAL_STYLE_CHOICES[0] });
      show(2);
      await wait(900);
      show(3);
      patch({ writing: "script" });
      await wait(1500);
      patch({ script: true, writing: null });
      show(4);
      await wait(900);
      show(5);
      reach("storyboard");
      patch({ clips: SEGMENTS.map(() => "editable") });
      await wait(1000);
      show(6);
      await makeClips(null);
      show(7);
      reach("mv");
      await wait(1200);
      tick(id, steps.length);
      edit(id, { note: undefined });
    };

    /** "Waits for the user": the next typed message moves the run on. */
    const heard = () => {
      patch({ running: false });
      return new Promise<string>((r) => {
        reply.current = (text) => {
          reply.current = null;
          patch({ running: true });
          r(text);
        };
      });
    };

    const guide = async (song: Song | null) => {
      // A project reopened at its storyboard skips the earlier questions.
      const quick = o.resume === "storyboard";
      let picked = song;
      if (!picked) {
        say({
          text: "Let's start with your song — the whole MV follows it. Which one should I use?",
        });
        const options = SAMPLE_SONGS.slice(0, 3);
        const [a] = await ask([
          {
            label: "Song",
            q: "Pick a song for your MV",
            auto: true,
            options: options.map((x) => ({ title: x.title })),
          },
        ]);
        picked = options[Math.max(0, a.index)] ?? options[0];
        await think();
      }
      patch({ song: picked, scenesReady: true, style: VISUAL_STYLE_CHOICES[0] });
      say({
        text: `I set up the assets for "${picked.title}": a visual style, your characters and four scenes. Take a look in the workspace.`,
        view: "asset",
      });
      if (!quick) {
        const [look] = await ask([
          {
            label: "Visual style",
            q: "Which look should the MV have?",
            auto: true,
            options: VISUAL_STYLE_CHOICES.map((v) => ({ title: v.name, sub: v.desc })),
            free: "Describe another look…",
          },
        ]);
        if (look.index > 0) patch({ style: VISUAL_STYLE_CHOICES[look.index] });
        await think();
      }

      reach("story");
      say({ text: "Great. I'm writing the story now.", view: "story" });
      patch({ writing: "concept" });
      await wait(1400);
      patch({ concept: true, writing: "outline" });
      await wait(1400);
      patch({ outline: true, writing: "script" });
      await wait(1500);
      patch({ script: true, writing: null });
      say({
        text: `Here's the story: "${STORY_CONCEPT.title}", with a timed script for ${SEGMENTS.length} segments that follows your song.`,
        view: "story",
      });
      if (!quick) {
        await ask([
          {
            label: "Story",
            q: "Happy with the story?",
            options: [{ title: "Yes, make the storyboard" }, { title: "Make it more upbeat" }],
            free: "Tell me what to change…",
          },
        ]);
        await think();
      }

      reach("storyboard");
      patch({ clips: SEGMENTS.map(() => "editable") });
      say({
        text: `Here is the storyboard for ${SEGMENTS.length} segments. Edit any scene, or tell me to make the video clips.`,
        view: "storyboard",
      });
      const [go] = await ask([
        {
          label: "Video clips",
          q: `Make the ${SEGMENTS.length} video clips now?`,
          options: [{ title: "Yes, make the clips" }, { title: "Not yet — I'll edit first" }],
        },
      ]);
      if (go.index === 1) {
        await think(600);
        say({ text: "Sure. Edit any scene, then tell me when to make the clips." });
        await heard();
      }
      await think(600);
      const id = say({
        text: `Making the ${SEGMENTS.length} video clips now.`,
        clips: { done: 0, total: SEGMENTS.length },
        note: "You can leave this page.",
        view: "storyboard",
      });
      await makeClips(id);
      edit(id, { note: undefined });
      reach("mv");
      await wait(1200);
    };

    const run = async () => {
      // Yield once before writing anything, so a run whose mount was undone
      // (dev double-mount) never adds its first message.
      await new Promise<void>((r) => window.setTimeout(r, 0));
      if (!token.alive) throw new Stopped();
      fast.current = !!o.resume;
      patch({ running: true });
      user(o.prompt);
      await think();
      const song = o.song ?? (o.mode === "auto" || o.resume ? SAMPLE_SONGS[0] : null);
      if (o.mode === "auto" || o.resume === "done") await auto(song ?? SAMPLE_SONGS[0]);
      else await guide(song);
      finish();
      say({
        text: `All ${SEGMENTS.length} clips are done. Your MV is ready in the MV tab. To change it, tell me here, such as "Change the visual style".`,
        view: "mv",
      });
      // Free chat once the run is over: every message gets an acknowledgement.
      for (;;) {
        await heard();
        await think();
        say({
          text: "Got it. Editing from chat arrives with the MV Agent backend — for now this demo keeps your current MV.",
        });
        patch({ running: false });
      }
    };

    run().catch((e) => {
      if (!(e instanceof Stopped)) throw e;
    });
    return () => {
      token.alive = false;
      resumeFn.current?.();
    };
    // `opts` is read once per mount; the page builds it from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts === null]);

  /** The survey's Next. */
  const submit = useCallback((a: SurveyAnswer[]) => answer.current?.(a), []);

  /** The survey's "Skip the rest and generate": Auto mode from here on. */
  const skip = useCallback(() => skipRest.current?.(), []);

  /** A typed message: answers an open survey, else talks to the Agent. */
  const send = useCallback((text: string) => {
    if (answer.current) {
      answer.current([{ label: "", value: text, index: -1 }]);
      return;
    }
    if (reply.current) {
      setS((x) => ({
        ...x,
        messages: [...x.messages, { id: nextId.current++, role: "user", text }],
      }));
      reply.current(text);
    }
  }, []);

  return { s, submit, skip, send, setPaused };
}
