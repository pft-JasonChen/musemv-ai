"use client";
/* eslint-disable react-hooks/set-state-in-effect -- intentional one-time hydration of persisted storyboard from localStorage on mount */

// AI MV flow state: compose form, storyboard editing, generation progress and
// result. Generation goes through the MuseApi contract (@/lib/api) — this
// provider owns no fake timers; it polls jobs like a real client would.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, pollJob } from "@/lib/api";
import { StoryboardSchema } from "@/lib/api/schemas";
import {
  createMvCost,
  effectiveDurationSec,
  generateMvCost,
  resolutionOf,
  scriptCost,
  COST_MERGE,
  DEFAULT_COMPOSE,
  emptyCharacterNames,
  GENERATING_MV_TITLE,
  type ComposeState,
  type MvJob,
  type Storyboard,
} from "@/lib/mv/types";
import {
  takePrototypeEffects,
  commitPrototypeMvVersion,
  activatePrototypeEffects,
  getPrototypeEffects,
} from "@/lib/mv/prototypeTextEffects";
import { useHistory } from "./HistoryProvider";
import { useCredits } from "./CreditsProvider";
import { IDLE_GEN, toGen, type Gen } from "./progress";

interface MvFlowValue {
  compose: ComposeState;
  setCompose: React.Dispatch<React.SetStateAction<ComposeState>>;
  patchCompose: (p: Partial<ComposeState>) => void;
  gen: Gen;
  storyboard: Storyboard | null;
  setStoryboard: React.Dispatch<React.SetStateAction<Storyboard | null>>;
  saveStoryboard: (sb: Storyboard) => void;
  storyboardDirty: boolean;
  resultUrl: string | null;
  /**
   * The opened creation's real date, for `/mv/result`'s date line
   * (YMW260916P0024). Only ever set by `useOpenCreation` when hydrating an
   * ALREADY-FINISHED render (same trigger as `setResultUrl`, see below) — a
   * fresh in-session render never sets it, so `/mv/result` falls back to
   * "just now" exactly when that is still true.
   *
   * C4 addition, not a rename — see `docs/CHANGELOG-RD.md`.
   */
  resultDate: string | null;
  setResultDate: React.Dispatch<React.SetStateAction<string | null>>;
  /**
   * Per-slot character names, page-local by DESIGN in the UI that edits them
   * (`MvRoom.tsx`'s own note explains why a name is not a `CharacterPhoto`
   * field — C2 is frozen) but lifted up here, not into `MvRoom`'s own state,
   * because it has to survive the navigation to `/mv/thinking` / `/mv/creating`
   * that actually starts generation. `startStoryboard`/`startRender` read it
   * at that moment and persist it onto the History row (`YMW260911P0007`).
   */
  characterNames: string[];
  setCharacterNames: React.Dispatch<React.SetStateAction<string[]>>;
  /**
   * Hydrate the flow with an ALREADY-FINISHED render, so `/mv/result` can be
   * opened for something the user made earlier instead of only for the video
   * this session just produced. `/history` uses it (with `setCompose`) to route
   * a done MV row at its own result screen; nothing else should.
   *
   * C4 addition, not a rename — see `docs/CHANGELOG-RD.md` 2026-08-06.
   */
  setResultUrl: React.Dispatch<React.SetStateAction<string | null>>;
  startStoryboard: () => void;
  startRender: () => void;
  /** Discard any prior storyboard/result before generating a brand-new MV (keeps the compose form). */
  resetForNewMv: () => void;
  /** Discard the prior rendered video before re-rendering the current storyboard. */
  /**
   * Which of spec 11's three render prices the next `/mv/creating` run pays.
   * `startRender` used to infer this from `jobId.current && storyboard`, which
   * cannot separate Generate MV (§3.4, `35 + N×sec`) from Merge MV (§3.6, flat
   * 10) — both arrive with a job id and a storyboard. So the caller states it.
   */
  /**
   * `source` is the History id of the MV being re-rendered, when there is one
   * (Merge from `/mv/edit?id=`). A Merge then REPLACES that History row in
   * place — same id, "Generating…" while it renders, then the merged video
   * (product owner, 2026-09-29) — instead of filing the render as a new row.
   * Optional, so every existing caller is unchanged. C4 additive.
   */
  resetForRerender: (intent: RenderIntent, source?: string) => void;
}

export type RenderIntent = "create" | "generate" | "merge";

const Ctx = createContext<MvFlowValue | null>(null);

const STORAGE_KEY = "mv-storyboard";

export function MvFlowProvider({ children }: { children: React.ReactNode }) {
  const { upsertGenerating, markCompleted, markFailed } = useHistory();
  const { addCredits } = useCredits();
  const [compose, setCompose] = useState<ComposeState>(DEFAULT_COMPOSE);
  const [gen, setGen] = useState<Gen>(IDLE_GEN);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const renderIntent = useRef<RenderIntent>("create");
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultDate, setResultDate] = useState<string | null>(null);
  const [characterNames, setCharacterNames] = useState<string[]>(emptyCharacterNames);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const jobId = useRef<string | null>(null);
  // Merge re-renders a CREATION, which is not the same thing as a job.
  // `mergeTarget` is the History id being merged (set by `resetForRerender`);
  // `apiJobFor` maps a History id to the API job that last rendered it.
  // Seed rows (`h-…`) have no API job until their first Merge, so that Merge
  // creates one — and `jobId.current` is never reused for it, because opening
  // a History row does not reset `jobId`, so it can name an unrelated MV
  // generated earlier in the session (it re-rendered into THAT MV's record).
  const mergeTarget = useRef<string | null>(null);
  const apiJobFor = useRef(new Map<string, string>());
  const cancelPoll = useRef<(() => void) | null>(null);

  const patchCompose = useCallback(
    (p: Partial<ComposeState>) => setCompose((c) => ({ ...c, ...p })),
    [],
  );

  const saveStoryboard = useCallback((sb: Storyboard) => {
    const j = JSON.stringify(sb);
    try {
      localStorage.setItem(STORAGE_KEY, j);
    } catch {}
    setSavedJson(j);
  }, []);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    if (!saved) return;
    // Validate + backfill: a storyboard persisted before `story`/`lyrics`/`cover*`
    // existed is migrated to the current shape via the schema defaults.
    let parsed;
    try {
      parsed = StoryboardSchema.safeParse(JSON.parse(saved));
    } catch {
      return;
    }
    if (!parsed.success) return;
    const normalized = JSON.stringify(parsed.data);
    setStoryboard((cur) => cur ?? parsed.data);
    setSavedJson(normalized);
  }, []);

  useEffect(() => () => cancelPoll.current?.(), []);

  /** Track `job`, updating gen on every poll tick until it completes or fails.
   *  `onFail` runs on error so the caller can refund a credit charge (GL-01). */
  const track = useCallback(
    (job: MvJob, onDone: (job: MvJob) => void, onFail?: () => void, rowId: string = job.id) => {
      cancelPoll.current?.();
      jobId.current = job.id;
      setGen(toGen(job));
      cancelPoll.current = pollJob(() => api.getMvJob(job.id), {
        onUpdate: (j) => setGen(toGen(j)),
        onDone,
        onError: () => {
          setGen((g) => ({ ...g, status: "failed" }));
          markFailed(rowId);
          onFail?.();
        },
      });
    },
    [markFailed],
  );

  const startStoryboard = useCallback(() => {
    setResultUrl(null);
    setResultDate(null);
    // GL-01: charge on generation start; refund if the job fails so the "credits
    // were not charged" failure copy stays true.
    // §3.3 — priced off the SONG, in tiers, before any MV exists.
    const cost = scriptCost(compose.song ? effectiveDurationSec(compose.song) : 0);
    addCredits(-cost);
    const refund = () => addCredits(cost);
    void api
      .createMvJob({ mode: "storyboard_first", compose })
      .then((job) => {
        apiJobFor.current.set(job.id, job.id);
        upsertGenerating({
          id: job.id,
          kind: "mv",
          title: GENERATING_MV_TITLE,
          thumb: job.thumb,
          characterNames: characterNames.slice(0, compose.photos.length),
        });
        track(
          job,
          (done) => {
            if (!done.storyboard) return;
            setStoryboard(done.storyboard);
            setSavedJson(JSON.stringify(done.storyboard));
          },
          refund,
        );
      })
      .catch(() => {
        refund();
        setGen((g) => ({ ...g, status: "failed" }));
      });
  }, [compose, characterNames, track, upsertGenerating, addCredits]);

  const startRender = useCallback(() => {
    // GL-01: charge on start, refund on failure. WHICH price depends on how we
    // got here — see `RenderIntent`.
    const sec = compose.song ? effectiveDurationSec(compose.song) : 0;
    const res = resolutionOf(compose.settings);
    const cost =
      renderIntent.current === "merge"
        ? COST_MERGE
        : renderIntent.current === "generate"
          ? generateMvCost(compose.mvType, res, sec)
          : createMvCost(compose.mvType, res, sec);
    addCredits(-cost);
    const refund = () => addCredits(cost);
    const merging = renderIntent.current === "merge";
    const effectSnapshot = (merging ? takePrototypeEffects() : null) ?? {
      settings: compose.settings,
      song: compose.song,
      effects: getPrototypeEffects(),
    };
    const rowId = merging ? mergeTarget.current : null;
    const mergeJob = rowId ? apiJobFor.current.get(rowId) : undefined;
    const start = merging
      ? mergeJob && storyboard
        ? api.renderMvJob(mergeJob, storyboard)
        : // No job behind this creation yet (a seed row, or `/creator` with no
          // History id): make one and render the EDITED storyboard into it.
          api
            .createMvJob({ mode: "direct", compose })
            .then((job) => (storyboard ? api.renderMvJob(job.id, storyboard) : job))
      : jobId.current && storyboard
        ? api.renderMvJob(jobId.current, storyboard)
        : api.createMvJob({ mode: "direct", compose });
    void start
      .then((job) => {
        // The History row: the merged creation's own id, else the new job's.
        const row = rowId ?? job.id;
        apiJobFor.current.set(row, job.id);
        upsertGenerating({
          id: row,
          kind: "mv",
          // Only a brand-new row shows this. A live row being merged keeps its
          // own title (`upsertGenerating`, in place), and a seed row's card is
          // drawn from the seed, title included (`HistoryView`, `useMyCreations`)
          // — so the on-video caption is never mistaken for the row's name.
          title: GENERATING_MV_TITLE,
          thumb: job.thumb,
          characterNames: characterNames.slice(0, compose.photos.length),
        });
        track(
          job,
          (done) => {
            if (!done.resultUrl) return;
            setResultUrl(done.resultUrl);
            markCompleted(row, done.resultUrl);
            commitPrototypeMvVersion(row, effectSnapshot);
          },
          refund,
          row,
        );
      })
      .catch(() => {
        refund();
        setGen((g) => ({ ...g, status: "failed" }));
      });
  }, [compose, characterNames, storyboard, track, upsertGenerating, markCompleted, addCredits]);

  // A brand-new MV must discard any storyboard/result/job left over from a
  // previous flow, otherwise the generation screens' `alreadyDone` guard sees
  // stale state and skips generation (bouncing to the old result).
  const resetForNewMv = useCallback(() => {
    // A fresh MV always starts on the Create MV price (§3.2); the storyboard
    // route overwrites this when it reaches Generate MV.
    renderIntent.current = "create";
    activatePrototypeEffects();
    cancelPoll.current?.();
    jobId.current = null;
    setGen(IDLE_GEN);
    setStoryboard(null);
    setResultUrl(null);
    setResultDate(null);
  }, []);

  // Re-rendering keeps the current storyboard + job id but must clear the prior
  // rendered video so the render screen starts fresh instead of bouncing back.
  const resetForRerender = useCallback((intent: RenderIntent, source?: string) => {
    renderIntent.current = intent;
    mergeTarget.current = intent === "merge" ? (source ?? null) : null;
    cancelPoll.current?.();
    setGen(IDLE_GEN);
    setResultUrl(null);
    setResultDate(null);
  }, []);

  const storyboardDirty = storyboard != null && JSON.stringify(storyboard) !== savedJson;

  return (
    <Ctx.Provider
      value={{
        compose,
        setCompose,
        patchCompose,
        gen,
        storyboard,
        setStoryboard,
        saveStoryboard,
        storyboardDirty,
        resultUrl,
        setResultUrl,
        resultDate,
        setResultDate,
        characterNames,
        setCharacterNames,
        startStoryboard,
        startRender,
        resetForNewMv,
        resetForRerender,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useMvFlow() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMvFlow must be used within MvFlowProvider");
  return v;
}
