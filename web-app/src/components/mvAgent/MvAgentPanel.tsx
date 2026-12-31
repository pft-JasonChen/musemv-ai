"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { DpIcon } from "@/components/ui/DpIcon";
import type { CharacterPhoto } from "@/lib/api/schemas";
import {
  ASSET_SCENES,
  MV_RESULT,
  SEGMENTS,
  STEPS,
  STORY_CONCEPT,
  STORY_OUTLINE,
  type StepId,
} from "@/lib/mvAgent/content";
import type { MvRunState } from "./useMvAgentRun";
import { MvTitleDialog, type MvTitleSettings } from "./MvTitleDialog";
import { ChangeCoverDialog } from "@/components/mv/ChangeCoverDialog";
import { CharacterListSheet } from "@/components/mv/CharacterListSheet";
import { PhotoPicker } from "@/components/agent/PhotoPicker";
import { MvSourceMenu } from "@/components/home/MvAddMenu";
import { useMediaQuery, PHONE_QUERY } from "@/lib/ssr";
import { MAX_CHARACTERS } from "@/lib/mv/types";
import { EnhanceButton } from "@/components/ui/EnhanceButton";
import { useCredits } from "@/components/providers/CreditsProvider";
import { useSubscribe } from "@/components/providers/SubscribeProvider";
import { randomCoverImage } from "@/lib/mv/mock";
import { COST_COVER, DESCRIPTION_MAX } from "@/lib/mv/types";
import type { CoverSource, FrameScene } from "@/lib/mv/customCover";

/**
 * The MV Agent's workspace — Figma "MV Agent — Panel tabs" (6849:45416):
 * "Agent Panel/Stepper" over one step's content.
 *
 * · The stepper's Done and Current steps are tabs; Todo steps are not
 *   clickable. The selected step follows the run until the user picks one.
 * · Most Edits — a section's ✎ —
 *   write a starter request into the chat input (`onEdit`): the Agent is
 *   edited by talking to it. Story Concept and Story Outline are the
 *   exception on the Story step: their ✎ opens the block for typing in place
 *   (Figma Agent Panel/Text Block › Editing, 6845:3030), and the chat input
 *   gets an "Editing" chip so the change can be asked of the Agent instead
 *   (product owner, 2026-12-31). The MV step's Edit opens
 *   the Edit Title & Subtitles editor (`MvTitleDialog`), and Change cover
 *   opens the shared Change Cover sheet (`ChangeCoverDialog`, as /mv/edit).
 *   A Storyboard card's Edit opens Edit Story (`MvStoryDialog`, Figma
 *   7456:284706) on that scene (`onEditScene`); a scene being updated shows
 *   "Updating scene…" on its card and can't be edited until it is done.
 */
export function MvAgentPanel({
  s,
  title,
  characters,
  selected,
  onSelect,
  onEdit,
  onPublish,
  onToast,
  onAddCharacters,
  onSetSamples,
  story,
  storyEdit,
  onStoryEdit,
  onStorySave,
  onEditScene,
  updatingScenes,
}: {
  s: MvRunState;
  /** A Storyboard card's Edit: open Edit Story on scene `i`. */
  onEditScene: (i: number) => void;
  /** Scenes being re-made after an Edit Story update. */
  updatingScenes: ReadonlySet<number>;
  /** Story Concept / Outline text as it stands (the user may have saved edits). */
  story: Record<StoryKey, string>;
  /** The block open for typing, if any. */
  storyEdit: StoryKey | null;
  /** Open a block for typing (`key`), or close it without saving (`null`). */
  onStoryEdit: (key: StoryKey | null) => void;
  onStorySave: (key: StoryKey, text: string) => void;
  title: string;
  characters: { photo: CharacterPhoto; name: string }[];
  /** Upload / Library: adds photos after the ones already there. */
  onAddCharacters: (urls: string[]) => void;
  /** Use a Sample: the picks replace the sample characters. */
  onSetSamples: (picks: { url: string; name: string }[]) => void;
  selected: StepId;
  onSelect: (id: StepId) => void;
  onEdit: (request: string) => void;
  onPublish: () => void;
  onToast: (message: string) => void;
}) {
  return (
    <div className="mva-panel">
      <div className="mva-stepper" role="tablist" aria-label="MV steps">
        {STEPS.map((st, i) => {
          const status = s.status[st.id];
          const on = selected === st.id;
          return (
            <button
              key={st.id}
              type="button"
              role="tab"
              aria-selected={on}
              disabled={status === "todo"}
              className={`mva-step mva-step--${status}${on ? " mva-step--on" : ""}`}
              onClick={() => onSelect(st.id)}
            >
              <span className="mva-step__track" aria-hidden="true">
                <span className={`mva-step__line${i === 0 ? " mva-step__line--first" : ""}`} />
                <span className="mva-step__dot">
                  {status === "done" && !on ? (
                    <DpIcon name="ic_check" className="mva-step__check" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={`mva-step__line mva-step__line--right${
                    i === STEPS.length - 1 ? " mva-step__line--last" : ""
                  }`}
                />
              </span>
              <span className="mva-step__label">{st.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mva-panel__body" role="tabpanel">
        {selected === "asset" && (
          <AssetTab
            s={s}
            characters={characters}
            onEdit={onEdit}
            onAddCharacters={onAddCharacters}
            onSetSamples={onSetSamples}
          />
        )}
        {selected === "story" && (
          <StoryTab
            s={s}
            onEdit={onEdit}
            story={story}
            editing={storyEdit}
            onStoryEdit={onStoryEdit}
            onStorySave={onStorySave}
          />
        )}
        {selected === "storyboard" && (
          <StoryboardTab s={s} onEditScene={onEditScene} updating={updatingScenes} />
        )}
        {selected === "mv" && <MvTab title={title} onPublish={onPublish} onToast={onToast} />}
      </div>
    </div>
  );
}

function Section({
  title,
  edit,
  children,
}: {
  title: string;
  edit?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="mva-sec" aria-label={title}>
      <div className="mva-sec__hd">
        <h3 className="mva-sec__title">{title}</h3>
        {edit && (
          <button
            type="button"
            className="mva-sec__edit"
            aria-label={`Edit ${title}`}
            onClick={edit}
          >
            <DpIcon name="ic_edit" className="mva-sec__edit-icon" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

/** "Waiting for …" / "Writing …" placeholder card (dashed). */
function Pending({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mva-pending">
      <p className="mva-pending__title">{title}</p>
      <p className="mva-pending__sub">{sub}</p>
    </div>
  );
}

const WAVE_BARS = 64;
const fmtTime = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/**
 * Asset › Music. Playing fills the waveform up to the playhead (played bars
 * purple, the rest grey) and the time reads "0:12 / 1:54" once started; it
 * goes back to the bare duration when the song ends (product owner, 2026-12-31).
 */
function SongRow({ s, onEdit }: { s: MvRunState; onEdit: (r: string) => void }) {
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0); // seconds played
  const [frac, setFrac] = useState(0); // 0–1 of the track
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const song = s.song;
  if (!song)
    return <Pending title="Waiting for a song" sub="The Agent will ask which song to use." />;
  const toggle = () => {
    if (!audio.current) {
      const a = new Audio(song.url);
      a.ontimeupdate = () => {
        const total = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : song.durationSec;
        setPos(Math.min(a.currentTime, song.durationSec));
        setFrac(Math.min(a.currentTime / total, 1));
      };
      a.onended = () => {
        setPlaying(false);
        setPos(0);
        setFrac(0);
      };
      audio.current = a;
    }
    if (playing) {
      audio.current.pause();
      setPlaying(false);
    } else {
      audio.current.play().then(
        () => setPlaying(true),
        () => setPlaying(false),
      );
    }
  };
  const started = playing || pos > 0;
  const playedBars = Math.ceil(frac * WAVE_BARS);
  return (
    <div className="mva-song">
      <button
        type="button"
        className="mva-song__play"
        aria-label={playing ? `Pause ${song.title}` : `Play ${song.title}`}
        onClick={toggle}
      >
        <DpIcon name={playing ? "ic_pause" : "ic_play"} className="mva-song__play-icon" />
      </button>
      <div className="mva-song__main">
        <div className="mva-song__row">
          <span className="mva-song__title">{song.title}</span>
          <span className="mva-song__time">
            {started ? `${fmtTime(pos)} / ${fmtTime(song.durationSec)}` : fmtTime(song.durationSec)}
          </span>
        </div>
        <span className="mva-song__wave" aria-hidden="true">
          {Array.from({ length: WAVE_BARS }, (_, i) => (
            <i
              key={i}
              className={i < playedBars ? "mva-song__bar--played" : undefined}
              style={{ height: `${30 + ((i * 37) % 70)}%` }}
            />
          ))}
        </span>
      </div>
      <button
        type="button"
        className="mva-sec__edit mva-sec__edit--fill"
        aria-label="Change song"
        onClick={() => onEdit("Use a different song: ")}
      >
        <DpIcon name="ic_edit" className="mva-sec__edit-icon" />
      </button>
    </div>
  );
}

function AssetTab({
  s,
  characters,
  onEdit,
  onAddCharacters,
  onSetSamples,
}: {
  s: MvRunState;
  characters: { photo: CharacterPhoto; name: string }[];
  onEdit: (r: string) => void;
  onAddCharacters: (urls: string[]) => void;
  onSetSamples: (picks: { url: string; name: string }[]) => void;
}) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [addOpen, setAddOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploads = characters.filter((c) => !c.photo.fromSample).length;
  return (
    <>
      <Section title="Music">
        <SongRow s={s} onEdit={onEdit} />
      </Section>
      <Section
        title="Visual Style"
        edit={s.style ? () => onEdit("Change the visual style to ") : undefined}
      >
        {s.style ? (
          <div className="mva-card mva-style">
            <img className="mva-style__img" src={s.style.thumb} alt="" />
            <p className="mva-card__name">{s.style.name}</p>
            <p className="mva-card__desc">{s.style.desc}</p>
          </div>
        ) : (
          <Pending title="Picking a visual style…" sub="It will appear here when it's ready." />
        )}
      </Section>
      <Section title="Character">
        <div className="mva-chars">
          {characters.map((c, i) => (
            <div key={c.photo.id} className="mva-char">
              <img className="mva-char__img" src={c.photo.url} alt="" />
              <span className="mva-char__name">@{c.name || `Character ${i + 1}`}</span>
            </div>
          ))}
          {characters.length < MAX_CHARACTERS && (
            /* Add asks where the photo comes from first — Upload (this
               device), Library (photo album) or Use a Sample (Sample
               Characters) — product owner, 2026-12-31. */
            <MvSourceMenu
              isPhone={isPhone}
              open={addOpen}
              onOpenChange={setAddOpen}
              title="Add Character"
              options={[
                {
                  key: "upload",
                  icon: "ic_upload",
                  label: "Upload",
                  onSelect: () => fileRef.current?.click(),
                },
                {
                  key: "library",
                  icon: "ic_media",
                  label: "Library",
                  onSelect: () => setLibraryOpen(true),
                },
                {
                  key: "sample",
                  icon: "ic_account",
                  label: "Use a Sample",
                  onSelect: () => setSamplesOpen(true),
                },
              ]}
            >
              <button
                type="button"
                className="mva-char mva-char--add"
                aria-haspopup="true"
                aria-expanded={addOpen}
                onClick={() => setAddOpen((o) => !o)}
              >
                <span className="mva-char__img mva-char__img--add">
                  <DpIcon name="ic_add" className="mva-char__add-icon" />
                </span>
                <span className="mva-char__name mva-char__name--add">Add</span>
              </button>
            </MvSourceMenu>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) onAddCharacters(files.map((f) => URL.createObjectURL(f)));
          }}
        />
        <PhotoPicker
          sheet={libraryOpen ? "recents" : null}
          onClose={() => setLibraryOpen(false)}
          onPick={(url) => {
            setLibraryOpen(false);
            onAddCharacters([url]);
          }}
        />
        <CharacterListSheet
          open={samplesOpen}
          onClose={() => setSamplesOpen(false)}
          initialPicked={characters.filter((c) => c.photo.fromSample).map((c) => c.photo.url)}
          maxPick={MAX_CHARACTERS - uploads}
          onApply={(picks) => {
            setSamplesOpen(false);
            onSetSamples(picks);
          }}
        />
      </Section>
      <Section title="Scene" edit={s.scenesReady ? () => onEdit("Change the scenes: ") : undefined}>
        {s.scenesReady ? (
          <div className="mva-scenes">
            {ASSET_SCENES.map((sc) => (
              <div key={sc.name} className="mva-card mva-scene">
                <img className="mva-scene__img" src={sc.thumb} alt="" />
                <p className="mva-card__name">{sc.name}</p>
                <p className="mva-card__desc mva-card__desc--clip">{sc.desc}</p>
              </div>
            ))}
          </div>
        ) : (
          <Pending title="Setting up the scenes…" sub="They will appear here when they're ready." />
        )}
      </Section>
    </>
  );
}

function StoryTab({
  s,
  onEdit,
  story,
  editing,
  onStoryEdit,
  onStorySave,
}: {
  s: MvRunState;
  onEdit: (r: string) => void;
  story: Record<StoryKey, string>;
  editing: StoryKey | null;
  onStoryEdit: (key: StoryKey | null) => void;
  onStorySave: (key: StoryKey, text: string) => void;
}) {
  const editor = (key: StoryKey) => (
    <TextBlockEditor
      label={STORY_LABEL[key]}
      value={story[key]}
      onCancel={() => onStoryEdit(null)}
      onSave={(text) => onStorySave(key, text)}
    />
  );
  return (
    <>
      <Section
        title="Story Concept"
        edit={s.concept && editing !== "concept" ? () => onStoryEdit("concept") : undefined}
      >
        {s.concept && editing === "concept" ? (
          editor("concept")
        ) : s.concept ? (
          <div className="mva-card mva-text">
            <p className="mva-text__title">{STORY_CONCEPT.title}</p>
            <p className="mva-text__body">{story.concept}</p>
          </div>
        ) : s.writing === "concept" ? (
          <Pending title="Writing the story concept…" sub="It will appear here when it's ready." />
        ) : (
          <Pending
            title="Waiting for the assets"
            sub="Your story concept will appear here once generated."
          />
        )}
      </Section>
      <Section
        title="Story Outline"
        edit={s.outline && editing !== "outline" ? () => onStoryEdit("outline") : undefined}
      >
        {s.outline && editing === "outline" ? (
          editor("outline")
        ) : s.outline ? (
          <div className="mva-card mva-text">
            <p className="mva-text__body">{story.outline}</p>
          </div>
        ) : s.writing === "outline" ? (
          <Pending title="Writing the story outline…" sub="It will appear here when it's ready." />
        ) : (
          <Pending
            title="Waiting for concept"
            sub="The outline can be generated once the concept is ready."
          />
        )}
      </Section>
      <Section
        title="Timed Script"
        edit={s.script ? () => onEdit("Change the timed script: ") : undefined}
      >
        {s.script ? (
          <div className="mva-list">
            {SEGMENTS.map((seg, i) => (
              // "Agent Panel/Storyboard Card", Status=Script (Figma 6847:3151 /
              // 6847:3077): time + lyric on one line, no preview, no Edit (the
              // section header edits the whole script).
              <div key={seg.title} className="mva-card mva-seg mva-seg--script">
                <span className="mva-seg__num">{i + 1}</span>
                <p className="mva-seg__time">
                  <span className="mva-seg__clock">{seg.time}</span>
                  <span className="mva-seg__lyric">{seg.lyric}</span>
                </p>
                <div className="mva-seg__body">
                  <p className="mva-seg__title mva-seg__title--l">{seg.title}</p>
                  <p className="mva-seg__desc">{seg.shot}</p>
                </div>
              </div>
            ))}
          </div>
        ) : s.writing === "script" ? (
          <Pending title="Writing the timed script…" sub="It will appear here when it's ready." />
        ) : (
          <Pending
            title="Waiting for outline"
            sub="Scripts can be generated once the outline is ready."
          />
        )}
      </Section>
    </>
  );
}

export type StoryKey = "concept" | "outline";

export const STORY_LABEL: Record<StoryKey, string> = {
  concept: "Story Concept",
  outline: "Story Outline",
};

/** The text as the Agent first wrote it. */
export const STORY_START: Record<StoryKey, string> = {
  concept: STORY_CONCEPT.text,
  outline: STORY_OUTLINE,
};

const TEXT_MAX = 2500;

/**
 * Figma "Agent Panel/Text Block", State=Editing (6845:3015 / 6899:4135): the
 * block's text in place, an accent outline, an n/2500 counter, Cancel + Save.
 * Esc cancels; Save is off until the text has changed.
 */
function TextBlockEditor({
  label,
  value,
  onCancel,
  onSave,
}: {
  label: string;
  value: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const trimmed = text.trim();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // Grow with the text instead of scrolling inside the card.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  return (
    <div className="mva-card mva-text mva-text--editing">
      <textarea
        ref={ref}
        className="mva-text__input"
        aria-label={label}
        rows={2}
        maxLength={TEXT_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <div className="mva-text__ft">
        <span className="mva-text__count">
          {text.length}/{TEXT_MAX}
        </span>
        <button type="button" className="mva-pill" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="mva-pill mva-pill--accent"
          disabled={!trimmed || trimmed === value}
          onClick={() => onSave(trimmed)}
        >
          Save
        </button>
      </div>
    </div>
  );
}

function StoryboardTab({
  s,
  onEditScene,
  updating,
}: {
  s: MvRunState;
  onEditScene: (i: number) => void;
  updating: ReadonlySet<number>;
}) {
  if (!s.clips)
    return (
      <Section title="Storyboard">
        <Pending
          title="Waiting for the story"
          sub="The storyboard is made once the timed script is ready."
        />
      </Section>
    );
  const clips = s.clips;
  return (
    <Section title="Storyboard">
      <div className="mva-list">
        {SEGMENTS.map((seg, i) => {
          const c = clips[i];
          const busy = c === "generating" || updating.has(i);
          return (
            // "Agent Panel/Storyboard Card" (Figma 6838:3076). One DOM, two grids:
            // desktop puts the number in a left column and Edit as a pill under
            // the text; phones put number · time · ready · Edit (icon) on one
            // 28px row with the text and a 96×54 preview below it.
            <div key={seg.title} className="mva-card mva-seg mva-seg--board">
              <span className="mva-seg__num">{i + 1}</span>
              <p className="mva-seg__time">
                {seg.time}
                {c === "ready" && !updating.has(i) && (
                  <span role="img" aria-label="Clip ready" className="mva-seg__ready-wrap">
                    <DpIcon name="ic_circle_check" className="mva-seg__ready" />
                  </span>
                )}
              </p>
              <div className="mva-seg__body">
                <p className="mva-seg__title mva-seg__title--l">{seg.title}</p>
                <p className="mva-seg__desc">{seg.desc}</p>
              </div>
              <div className="mva-seg__acts">
                <button
                  type="button"
                  className="mva-pill"
                  disabled={busy}
                  onClick={() => onEditScene(i)}
                >
                  Edit
                </button>
              </div>
              <button
                type="button"
                className="mva-seg__edit-icon"
                aria-label={`Edit scene ${i + 1}`}
                disabled={busy}
                onClick={() => onEditScene(i)}
              >
                <DpIcon name="ic_edit" className="mva-seg__edit-glyph" />
              </button>
              {/* The frame opens Edit Story too, like the card's Edit
                  (product owner, 2026-12-31); not while the scene is busy. */}
              <button
                type="button"
                className="mva-seg__preview"
                aria-label={`Edit scene ${i + 1}: ${seg.title}`}
                disabled={busy}
                onClick={() => onEditScene(i)}
              >
                {c === "generating" ? (
                  <span className="mva-seg__busy">
                    <DpIcon name="ic_refresh" className="mva-seg__busy-icon" />
                    <span className="mva-seg__busy-label">Generating…</span>
                  </span>
                ) : updating.has(i) ? (
                  // Figma "Storyboard · Scene 1 updating" (7456:285569): the old
                  // frame stays, dimmed, under the refresh icon.
                  <>
                    <img className="mva-seg__img" src={seg.thumb} alt="" />
                    <span className="mva-seg__busy mva-seg__busy--over">
                      <DpIcon name="ic_refresh" className="mva-seg__busy-icon" />
                      <span className="mva-seg__busy-label">Updating scene…</span>
                    </span>
                  </>
                ) : (
                  <>
                    <img className="mva-seg__img" src={seg.thumb} alt="" />
                    {c === "ready" && (
                      <span className="mva-seg__play" aria-hidden="true">
                        <DpIcon name="ic_play" className="mva-seg__play-icon" />
                      </span>
                    )}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/** "mm:ss.cc" → seconds. */
const toSec = (t: string) => {
  const [m, sec] = t.trim().split(":");
  return Number(m) * 60 + Number(sec);
};

/** Change Cover's Video Frame timeline: one stretch per storyboard segment, all
 *  cut from the finished MV (the demo's one clip loops inside each). */
const MV_FRAME_SCENES: FrameScene[] = SEGMENTS.map((s) => {
  const [a, b] = s.time.split("-");
  return { video: MV_RESULT.video, thumb: s.thumb, length: toSec(b) - toSec(a) || 5 };
});

const COVER_PROMPT = `${STORY_CONCEPT.title} — ${STORY_CONCEPT.text}`;

function MvTab({
  title,
  onPublish,
  onToast,
}: {
  title: string;
  onPublish: () => void;
  onToast: (message: string) => void;
}) {
  // Edit opens "Agent Editor/Edit Title & Subtitles" (Figma 6983:60061 / 6983:60289).
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState<MvTitleSettings>(() => ({
    title,
    titleOn: true,
    author: "Scott Wu",
    authorOn: true,
    titleEffect: "legacy_static",
    subtitleOn: true,
    subtitleStyle: "legacy_static",
    watermarkOn: true,
  }));
  const shownTitle = text.title.trim() || title;
  // Change cover opens the same Change Cover sheet as /mv/edit (2026-12-30).
  const { credits, addCredits } = useCredits();
  const { openBuyCredits } = useSubscribe();
  const [coverOpen, setCoverOpen] = useState(false);
  const [cover, setCover] = useState<CoverSource>({ kind: "ai" });
  const [aiCover, setAiCover] = useState(MV_RESULT.poster);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverPrompt, setCoverPrompt] = useState(COVER_PROMPT);
  const coverUrl = cover.kind === "ai" ? aiCover : cover.url;
  function recreateCover() {
    if (coverBusy) return;
    if (credits < COST_COVER) {
      setCoverOpen(false);
      openBuyCredits();
      return;
    }
    setCoverBusy(true);
    addCredits(-COST_COVER);
    const next = randomCoverImage();
    window.setTimeout(() => {
      setAiCover(next);
      setCoverBusy(false);
    }, 2200);
  }
  const coverPromptBox = (
    <div className="mv-edit__input-box">
      <textarea
        className="mv-edit__textarea"
        maxLength={DESCRIPTION_MAX}
        value={coverPrompt}
        onChange={(e) => setCoverPrompt(e.target.value)}
        aria-label="Cover description"
      />
      <div className="mv-edit__input-footer">
        <EnhanceButton
          value={coverPrompt}
          kind="storyboard"
          onEnhanced={setCoverPrompt}
          bem="mv-edit"
        />
        <span className="mv-edit__char-count">
          {coverPrompt.length}/{DESCRIPTION_MAX}
        </span>
        {coverPrompt.length > 0 && (
          <button
            type="button"
            className="mv-edit__clear-btn"
            onClick={() => setCoverPrompt("")}
            aria-label="Clear cover prompt"
          >
            <DpIcon name="ic_close" className="mv-edit__clear-icon" />
          </button>
        )}
      </div>
      <div className="mv-edit__divider" />
      <button
        type="button"
        className="mv-edit__regen-btn"
        onClick={recreateCover}
        disabled={coverBusy}
      >
        <DpIcon
          name="ic_refresh"
          className={`mv-edit__regen-icon${coverBusy ? " mv-edit__enhance-icon--spinning" : ""}`}
        />
        <span>Recreate</span>
        <span className="mv-edit__regen-credits">
          <img src="/assets/icons/ui/ic_credit.svg" alt="" />
          {COST_COVER}
        </span>
      </button>
    </div>
  );
  return (
    <>
      <MvTitleDialog
        open={editing}
        onClose={() => setEditing(false)}
        onSave={(next) => {
          setText(next);
          setEditing(false);
          onToast("Title & subtitles saved.");
        }}
        saved={text}
        videoSrc={MV_RESULT.video}
        poster={MV_RESULT.poster}
      />
      <ChangeCoverDialog
        open={coverOpen}
        onClose={() => setCoverOpen(false)}
        ratio="16:9"
        frameScenes={MV_FRAME_SCENES}
        cover={cover}
        currentCoverUrl={coverUrl}
        aiCoverUrl={aiCover}
        aiCoverLoading={coverBusy}
        aiCoverPanel={coverPromptBox}
        onApply={(next) => {
          setCover(next);
          setCoverOpen(false);
          onToast("Cover updated.");
        }}
        onError={onToast}
      />
      <section className="mva-sec" aria-label="MV">
        <div className="mva-sec__hd">
          <h3 className="mva-sec__title">{shownTitle}</h3>
          <button
            type="button"
            className="mva-pill mva-pill--icon"
            aria-haspopup="dialog"
            onClick={() => setEditing(true)}
          >
            <DpIcon name="ic_edit" className="mva-pill__icon" />
            Edit
          </button>
        </div>
        <video
          className="mva-mv__video"
          src={MV_RESULT.video}
          poster={coverUrl}
          controls
          playsInline
          preload="metadata"
        />
        <div className="mva-mv__acts">
          <a
            className="mva-mv__btn mva-mv__btn--primary"
            href={MV_RESULT.video}
            download={`${shownTitle}.mp4`}
          >
            <DpIcon name="ic_download" className="mva-mv__btn-icon" />
            Download
          </a>
          <button type="button" className="mva-mv__btn" onClick={onPublish}>
            <DpIcon name="ic_publish" className="mva-mv__btn-icon" />
            Publish
          </button>
        </div>
      </section>
      <section className="mva-sec" aria-label="MV Cover">
        <div className="mva-sec__hd">
          <h3 className="mva-sec__title">MV Cover</h3>
        </div>
        <div className="mva-cover">
          <img className="mva-cover__img" src={coverUrl} alt="" />
          <span className="mva-cover__note">Generated after the final MV</span>
          <button
            type="button"
            className="mva-pill"
            aria-haspopup="dialog"
            onClick={() => setCoverOpen(true)}
          >
            Change cover
          </button>
        </div>
      </section>
    </>
  );
}
