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
 * · Most Edits — a section's ✎, a storyboard card's Edit —
 *   write a starter request into the chat input (`onEdit`): the Agent is
 *   edited by talking to it. The MV step is the exception: its Edit opens
 *   the Edit Title & Subtitles editor (`MvTitleDialog`), and Change cover
 *   opens the shared Change Cover sheet (`ChangeCoverDialog`, as /mv/edit).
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
}: {
  s: MvRunState;
  title: string;
  characters: { photo: CharacterPhoto; name: string }[];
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
              <span className="mva-step__bar" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <div className="mva-panel__body" role="tabpanel">
        {selected === "asset" && <AssetTab s={s} characters={characters} onEdit={onEdit} />}
        {selected === "story" && <StoryTab s={s} onEdit={onEdit} />}
        {selected === "storyboard" && <StoryboardTab s={s} onEdit={onEdit} />}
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

function SongRow({ s, onEdit }: { s: MvRunState; onEdit: (r: string) => void }) {
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audio.current?.pause(), []);
  const song = s.song;
  if (!song)
    return <Pending title="Waiting for a song" sub="The Agent will ask which song to use." />;
  const toggle = () => {
    if (!audio.current) {
      audio.current = new Audio(song.url);
      audio.current.onended = () => setPlaying(false);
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
  const mins = Math.floor(song.durationSec / 60);
  const secs = String(Math.round(song.durationSec % 60)).padStart(2, "0");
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
            {mins}:{secs}
          </span>
        </div>
        <span
          className={`mva-song__wave${playing ? " mva-song__wave--on" : ""}`}
          aria-hidden="true"
        >
          {Array.from({ length: 64 }, (_, i) => (
            <i key={i} style={{ height: `${30 + ((i * 37) % 70)}%` }} />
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
}: {
  s: MvRunState;
  characters: { photo: CharacterPhoto; name: string }[];
  onEdit: (r: string) => void;
}) {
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
          {characters.length < 4 && (
            <button
              type="button"
              className="mva-char mva-char--add"
              onClick={() => onEdit("Add a character: ")}
            >
              <span className="mva-char__img mva-char__img--add">
                <DpIcon name="ic_add" className="mva-char__add-icon" />
              </span>
              <span className="mva-char__name mva-char__name--add">Add</span>
            </button>
          )}
        </div>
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

function StoryTab({ s, onEdit }: { s: MvRunState; onEdit: (r: string) => void }) {
  return (
    <>
      <Section
        title="Story Concept"
        edit={s.concept ? () => onEdit("Change the story concept: ") : undefined}
      >
        {s.concept ? (
          <div className="mva-card mva-text">
            <p className="mva-text__title">{STORY_CONCEPT.title}</p>
            <p className="mva-text__body">{STORY_CONCEPT.text}</p>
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
        edit={s.outline ? () => onEdit("Change the story outline: ") : undefined}
      >
        {s.outline ? (
          <div className="mva-card mva-text">
            <p className="mva-text__body">{STORY_OUTLINE}</p>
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

function StoryboardTab({ s, onEdit }: { s: MvRunState; onEdit: (r: string) => void }) {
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
          return (
            // "Agent Panel/Storyboard Card" (Figma 6838:3076). One DOM, two grids:
            // desktop puts the number in a left column and Edit as a pill under
            // the text; phones put number · time · ready · Edit (icon) on one
            // 28px row with the text and a 96×54 preview below it.
            <div key={seg.title} className="mva-card mva-seg mva-seg--board">
              <span className="mva-seg__num">{i + 1}</span>
              <p className="mva-seg__time">
                {seg.time}
                {c === "ready" && (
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
                  disabled={c === "generating"}
                  onClick={() => onEdit(`Change scene ${i + 1} (${seg.title}): `)}
                >
                  Edit
                </button>
              </div>
              <button
                type="button"
                className="mva-seg__edit-icon"
                aria-label={`Edit scene ${i + 1}`}
                disabled={c === "generating"}
                onClick={() => onEdit(`Change scene ${i + 1} (${seg.title}): `)}
              >
                <DpIcon name="ic_edit" className="mva-seg__edit-glyph" />
              </button>
              <div className="mva-seg__preview">
                {c === "generating" ? (
                  <span className="mva-seg__busy">
                    <DpIcon name="ic_refresh" className="mva-seg__busy-icon" />
                    <span className="mva-seg__busy-label">Generating…</span>
                  </span>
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
              </div>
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
