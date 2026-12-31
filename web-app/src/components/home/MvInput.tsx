"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useMvFlow } from "@/components/providers/MvFlowProvider";
import { ChooseSongModal } from "@/components/mv/ChooseSongModal";
import { TrimAudioModal } from "@/components/mv/TrimAudioModal";
import { CharacterListSheet } from "@/components/mv/CharacterListSheet";
import { VisualStyleListSheet } from "@/components/mv/VisualStyleListSheet";
import { importAudioFile } from "@/components/mv/importAudio";
import { useToastTimer } from "@/components/ui/useToastTimer";
import { DpIcon } from "@/components/ui/DpIcon";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { useMediaQuery, PHONE_QUERY } from "@/lib/ssr";
import { localePath } from "@/lib/i18n/config";
import {
  DESCRIPTION_MAX,
  MAX_CHARACTERS,
  MV_AUTHOR_MAX,
  MV_TITLE_MAX,
  emptyCharacterNames,
  type MvSettings,
  type MvType,
  type Song,
} from "@/lib/mv/types";
import type { CharacterPhoto } from "@/lib/api/schemas";
import {
  ComposerMenu,
  GuideModeMenu,
  MenuChip,
  MenuOption,
  MenuSection,
  type GuideMode,
} from "./ComposerMenu";
import { MvAddMenu, MvSongMenu, type AddKind } from "./MvAddMenu";
import type { ChatStart } from "./HomeChat";

/** MV type on Home (Figma "Agent Input / MV Settings", Menu=MV type): Mix is
 *  the default and is the room's "hybrid". */
const MV_TYPE_LABELS: { id: MvType; name: string; sub: string }[] = [
  { id: "hybrid", name: "Mix", sub: "Singing and story scenes together." },
  { id: "storytelling", name: "Storytelling", sub: "Scenes that tell a story." },
  { id: "singing", name: "Singing", sub: "A singer performs your song." },
];
const MODELS = ["Seedance 2.0", "Seedance 2.5"] as const;
type Model = (typeof MODELS)[number];
const RATIOS = ["16:9", "9:16"] as const;
type Ratio = (typeof RATIOS)[number];
const QUALITIES = ["480p", "720p", "1080p", "1080p (Draft)", "4K"] as const;
type Quality = (typeof QUALITIES)[number];
/** SUP-9: JPEG or PNG, 10 MB each. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** The Style reference: a sample from the library, or the user's own image
 *  (an object URL, released when it goes). */
interface StyleRef {
  url: string;
  name: string;
  uploaded: boolean;
}

/**
 * The Music Video type on Home's composer — Figma Guideline_YCM "Agent Input"
 * Feature=MV Agent (7142:72431 Empty, 7149:73785 All Attached, 7150:15637
 * Max Attached) and its menus ("Add Menu" 7121:6998, "MV Settings" 7155:7835,
 * "Mode Menu" 6970:6058), final design 2026-12-28:
 *
 * · Attachments left of the prompt, 64px each with a label: the Song slot
 *   (dashed `+` while empty — it opens `+` on Song), up to 4 Characters and 1
 *   Style, each with a ✕.
 * · The count under the prompt, with a ✕ that clears the text.
 * · `+` → Song / Character / Style (each → Upload or Library; Song also My
 *   Songs) and Show me templates, which switches Quick Start to Music Video.
 * · MV type (Mix / Storytelling / Singing), video settings (model · ratio ·
 *   quality chips; 4K only on Seedance 2.0) and Titles (title, author name,
 *   subtitles, watermark; the button reads the title once there is one).
 * · "Guide me / Auto", then Send — grey until it can go, with a hover hint
 *   meanwhile (IN-5; was text, a song, a character or a style). Since 2026-12-31 it needs BOTH a song and a
 *   prompt, on `/mv` and Home alike — the song is decided before the MV Agent
 *   starts (product owner) — and the hover hint names whichever is missing.
 *
 * Phones keep the simple input (CHIP-8): the text, `+` (a bottom sheet) and
 * Send; attachments show once added so they can be removed.
 *
 * Song, prompt, characters and Titles are `MvFlowProvider`'s `compose` —
 * what `/mv/room` reads — and Send writes the MV type and ratio there too
 * before opening the MV Agent chat (`/mv/agent`, 2026-12-29). Model,
 * quality and Style have no field in `compose` yet, so they stay on Home.
 */
export function MvInput({
  inputRef,
  guide,
  onGuide,
  onShowTemplates = () => {},
  onSend,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  guide: GuideMode;
  onGuide: (v: GuideMode) => void;
  /** "Show me templates": Quick Start switches to Music Video. */
  onShowTemplates?: () => void;
  /** Home's AI chat (PRD AI-1, 2026-12-29): with the Music Video chip on,
   *  Send still goes through the "Assign to MV Agent" card first, carrying
   *  this input's settings (AG-15). Without it, Send opens `/mv/agent`. */
  onSend?: (start: ChatStart) => void;
}) {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const { compose, patchCompose, characterNames, setCharacterNames } = useMvFlow();
  const [songOpen, setSongOpen] = useState<"my" | "sample" | null>(null);
  const [pendingSong, setPendingSong] = useState<Song | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addSub, setAddSub] = useState<AddKind | null>(null);
  // The empty Song slot opens the Song sources directly (2026-12-29).
  const [songMenuOpen, setSongMenuOpen] = useState(false);
  const [charactersOpen, setCharactersOpen] = useState(false);
  const [stylesOpen, setStylesOpen] = useState(false);
  const songFileRef = useRef<HTMLInputElement>(null);
  const characterFileRef = useRef<HTMLInputElement>(null);
  const styleFileRef = useRef<HTMLInputElement>(null);
  const { toast, show: showToast, hold: toastHold } = useToastTimer(2600);
  const isPhone = useMediaQuery(PHONE_QUERY);

  const [mvType, setMvType] = useState<MvType>("hybrid");
  const [model, setModel] = useState<Model>("Seedance 2.0");
  const [ratio, setRatio] = useState<Ratio>(compose.settings.ratio);
  const [quality, setQuality] = useState<Quality>("720p");
  const [style, setStyle] = useState<StyleRef | null>(null);

  // An uploaded Style image is released when it is replaced or removed, and
  // on unmount.
  const styleRef = useRef(style);
  useEffect(() => {
    styleRef.current = style;
  }, [style]);
  useEffect(
    () => () => {
      if (styleRef.current?.uploaded) URL.revokeObjectURL(styleRef.current.url);
    },
    [],
  );
  const replaceStyle = (next: StyleRef | null) => {
    if (style?.uploaded) URL.revokeObjectURL(style.url);
    setStyle(next);
  };

  const text = compose.description;
  const song = compose.song;
  const photos = compose.photos;
  const settings = compose.settings;
  const setSettings = (patch: Partial<MvSettings>) =>
    patchCompose({ settings: { ...settings, ...patch } });
  const hasText = text.trim().length > 0;
  // The song is decided before any MV Agent starts, so Send needs a song AND a
  // prompt — on `/mv` and on Home alike (product owner, 2026-12-31).
  const canCreate = !!song && hasText;
  const sendHint =
    !song && !hasText
      ? "Add a song and describe your idea"
      : !song
        ? "Add a song to start"
        : "Describe your idea or pick a template";
  const typeName = MV_TYPE_LABELS.find((t) => t.id === mvType)?.name ?? "Mix";
  const title = settings.title.text.trim();

  const okImage = (f: File) => {
    if (!/^image\/(jpeg|png)$/.test(f.type)) {
      showToast("Images must be JPEG or PNG.");
      return false;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      showToast("Each image must be 10 MB or smaller.");
      return false;
    }
    return true;
  };

  const addCharacters = (files: File[]) => {
    const ok = files.filter(okImage);
    const room = MAX_CHARACTERS - photos.length;
    if (ok.length > room) showToast(`You can add up to ${MAX_CHARACTERS} characters.`);
    const added: CharacterPhoto[] = ok
      .slice(0, Math.max(0, room))
      .map((f) => ({ id: crypto.randomUUID(), url: URL.createObjectURL(f) }));
    if (added.length) patchCompose({ photos: [...photos, ...added] });
  };
  const removeCharacter = (index: number) => {
    const gone = photos[index];
    if (gone && !gone.fromSample) URL.revokeObjectURL(gone.url);
    patchCompose({ photos: photos.filter((_, i) => i !== index) });
    setCharacterNames((names) => {
      const kept = names.filter((_, i) => i !== index);
      return emptyCharacterNames().map((n, i) => kept[i] ?? n);
    });
  };
  /** The Library sheet's Apply: the picks replace the sample characters, after
   *  the user's own uploads (same rule as `/mv/room`'s "See all"). */
  const setSampleCharacters = (picks: { url: string; name: string }[]) => {
    const kept = photos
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
    setCharacterNames(emptyCharacterNames().map((n, i) => names[i] ?? n));
  };

  const upload = (kind: AddKind) => {
    if (kind === "song") songFileRef.current?.click();
    else if (kind === "character") characterFileRef.current?.click();
    else styleFileRef.current?.click();
  };
  const library = (kind: AddKind) =>
    requireLogin(() => {
      if (kind === "song") setSongOpen("sample");
      else if (kind === "character") setCharactersOpen(true);
      else setStylesOpen(true);
    });

  const create = () => {
    if (onSend) {
      patchCompose({ mvType, settings: { ...settings, ratio } });
      onSend({
        text: compose.description.trim(),
        kind: "mv",
        files: {
          song: song ? { title: song.title, durationSec: song.durationSec, art: song.art } : null,
          images: photos.map((p) => p.url),
        },
        settings: {
          mv: {
            model,
            ratio,
            resolution: quality,
            mvType:
              mvType === "hybrid" ? "Mix" : mvType === "storytelling" ? "Storytelling" : "Singing",
          },
        },
        guide,
      });
      return;
    }
    requireLogin(() => {
      patchCompose({ mvType, settings: { ...settings, ratio } });
      // The MV Agent chat (2026-12-29); the old room is `/mv`'s Try Studio.
      router.push(localePath(locale, guide === "auto" ? "/mv/agent?mode=auto" : "/mv/agent"));
    });
  };

  const slot = (
    key: string,
    url: string,
    label: string,
    removeLabel: string,
    onRemove: () => void,
  ) => (
    <div key={key} className="agent-mv__song">
      <div className="agent-mv__song-slot agent-mv__song-slot--on">
        <img className="home-mv__slot-img" src={url} alt="" />
        <button
          type="button"
          className="agent-mv__song-x"
          onClick={onRemove}
          aria-label={removeLabel}
        >
          <DpIcon name="ic_close" className="agent-mv__song-x-icon" />
        </button>
      </div>
      <span className="agent-mv__song-label" aria-hidden="true">
        {label}
      </span>
    </div>
  );

  return (
    <>
      <div className="agent-mv__top">
        <div className="home-mv__slots">
          {(!isPhone || song) && (
            <div className="agent-mv__song">
              {song ? (
                <div className="agent-mv__song-slot agent-mv__song-slot--on">
                  <button
                    type="button"
                    className="agent-mv__song-art"
                    onClick={() => setPendingSong(song)}
                    aria-label={`Song: ${song.title}. Change trim`}
                  >
                    {song.art ? (
                      <img src={song.art} alt="" />
                    ) : (
                      <DpIcon name="ic_song" className="agent-mv__song-glyph" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="agent-mv__song-x"
                    onClick={() => patchCompose({ song: null })}
                    aria-label="Remove song"
                  >
                    <DpIcon name="ic_close" className="agent-mv__song-x-icon" />
                  </button>
                </div>
              ) : (
                <MvSongMenu
                  isPhone={isPhone}
                  open={songMenuOpen}
                  onOpenChange={setSongMenuOpen}
                  onUpload={() => upload("song")}
                  onLibrary={() => library("song")}
                  onMySongs={() => requireLogin(() => setSongOpen("my"))}
                >
                  <button
                    type="button"
                    className="agent-mv__song-slot"
                    aria-haspopup="true"
                    aria-expanded={songMenuOpen}
                    onClick={() => {
                      setAddOpen(false);
                      setSongMenuOpen((o) => !o);
                    }}
                    aria-label="Add a song"
                  >
                    <DpIcon name="ic_add" className="agent-mv__song-add" />
                  </button>
                </MvSongMenu>
              )}
              <span className="agent-mv__song-label" aria-hidden="true">
                Song
              </span>
            </div>
          )}
          {photos.map((p, i) =>
            slot(p.id, p.url, "Character", `Remove character ${i + 1}`, () => removeCharacter(i)),
          )}
          {style && slot("style", style.url, "Style", "Remove style", () => replaceStyle(null))}
        </div>
        <textarea
          ref={inputRef}
          className="agent-composer__input agent-mv__input"
          placeholder="Describe your video idea to help AI create a more compelling MV"
          aria-label="Describe your MV"
          maxLength={DESCRIPTION_MAX}
          value={text}
          onChange={(e) => patchCompose({ description: e.target.value })}
          rows={3}
        />
      </div>

      {!isPhone && (
        <div className="home-mv__count">
          <span>
            {text.length.toLocaleString("en-US")}/{DESCRIPTION_MAX.toLocaleString("en-US")}
          </span>
          {text.length > 0 && (
            <button
              type="button"
              className="home-clear"
              aria-label="Clear text"
              onClick={() => {
                patchCompose({ description: "" });
                inputRef.current?.focus();
              }}
            >
              <DpIcon name="ic_close" className="home-clear__icon" />
            </button>
          )}
        </div>
      )}

      <div className="agent-composer__bar home-mv__bar">
        <div className="agent-composer__tools home-mv__tools">
          <MvAddMenu
            isPhone={isPhone}
            open={addOpen}
            sub={addSub}
            onChange={(o, s) => {
              setAddOpen(o);
              setAddSub(s);
            }}
            hasSong={!!song}
            characters={photos.length}
            maxCharacters={MAX_CHARACTERS}
            hasStyle={!!style}
            onUpload={upload}
            onLibrary={library}
            onMySongs={() => requireLogin(() => setSongOpen("my"))}
            onTemplates={onShowTemplates}
          />
          {!isPhone && (
            <>
              <ComposerMenu
                label={typeName}
                icon="ic_story_ai"
                panelClassName="home-menu__panel--list"
                triggerLabel={`MV type: ${typeName}`}
              >
                {(close) =>
                  MV_TYPE_LABELS.map((t) => (
                    <MenuOption
                      key={t.id}
                      selected={mvType === t.id}
                      sub={t.sub}
                      onSelect={() => {
                        setMvType(t.id);
                        close();
                      }}
                    >
                      {t.name}
                    </MenuOption>
                  ))
                }
              </ComposerMenu>
              <ComposerMenu
                label={`${model} · ${ratio} · ${quality}`}
                icon="ic_video"
                panelClassName="home-menu__panel--settings"
              >
                {() => (
                  <>
                    <MenuSection title="Model">
                      {MODELS.map((m) => (
                        <MenuChip
                          key={m}
                          selected={model === m}
                          onSelect={() => {
                            setModel(m);
                            // 4K is Seedance 2.0 only; a 4K pick falls back to 720p.
                            if (m !== "Seedance 2.0" && quality === "4K") setQuality("720p");
                          }}
                        >
                          {m}
                        </MenuChip>
                      ))}
                    </MenuSection>
                    <MenuSection title="Aspect ratio">
                      {RATIOS.map((r) => (
                        <MenuChip key={r} selected={ratio === r} onSelect={() => setRatio(r)}>
                          {r}
                        </MenuChip>
                      ))}
                    </MenuSection>
                    <MenuSection title="Quality">
                      {QUALITIES.map((q) => (
                        <MenuChip
                          key={q}
                          selected={quality === q}
                          disabled={q === "4K" && model !== "Seedance 2.0"}
                          onSelect={() => setQuality(q)}
                        >
                          {q}
                        </MenuChip>
                      ))}
                    </MenuSection>
                  </>
                )}
              </ComposerMenu>
              <ComposerMenu
                label={title || "Titles"}
                icon="ic_settings"
                className="home-menu--titles"
                panelClassName="home-menu__panel--form"
                triggerLabel={title ? `Titles: ${title}` : "Titles"}
              >
                {() => (
                  <>
                    <TitleField
                      label="Title"
                      placeholder="e.g. Midnight Drive"
                      max={MV_TITLE_MAX}
                      value={settings.title.text}
                      onChange={(v) => setSettings({ title: { ...settings.title, text: v } })}
                    />
                    <TitleField
                      label="Author name"
                      placeholder="Your name"
                      max={MV_AUTHOR_MAX}
                      value={settings.author.text}
                      onChange={(v) => setSettings({ author: { ...settings.author, text: v } })}
                    />
                    <div className="home-menu__switch">
                      <span>Show subtitles</span>
                      <ToggleSwitch
                        ariaLabel="Show subtitles"
                        checked={settings.showSubtitle}
                        onChange={(v) => setSettings({ showSubtitle: v })}
                      />
                    </div>
                    <div className="home-menu__switch">
                      <span>Show watermark</span>
                      <ToggleSwitch
                        ariaLabel="Show watermark"
                        checked={settings.watermark}
                        onChange={(v) => setSettings({ watermark: v })}
                      />
                    </div>
                  </>
                )}
              </ComposerMenu>
            </>
          )}
        </div>
        <div className="agent-song__cta">
          {!isPhone && <GuideModeMenu value={guide} onChange={onGuide} />}
          <div className="home-mv__send">
            {/* The arrow alone; "Create" stays its accessible name. */}
            <button
              type="button"
              className={`agent-composer__create agent-composer__create--icon${canCreate ? " agent-composer__create--on" : ""}`}
              disabled={!canCreate}
              aria-label="Create"
              onClick={create}
            >
              <DpIcon name="ic_arrow_right" className="agent-composer__create-icon" />
            </button>
            {!canCreate && (
              <span className="home-mv__send-hint" aria-hidden="true">
                {sendHint}
              </span>
            )}
          </div>
        </div>
      </div>

      <input
        ref={songFileRef}
        type="file"
        accept="audio/*"
        className="agent-mv__file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) importAudioFile(f, setPendingSong, showToast);
          e.target.value = "";
        }}
      />
      <input
        ref={characterFileRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        className="agent-mv__file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          addCharacters(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <input
        ref={styleFileRef}
        type="file"
        accept="image/jpeg,image/png"
        className="agent-mv__file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && okImage(f))
            replaceStyle({ url: URL.createObjectURL(f), name: f.name, uploaded: true });
          e.target.value = "";
        }}
      />

      <ChooseSongModal
        open={songOpen !== null}
        initialTab={songOpen ?? undefined}
        onClose={() => setSongOpen(null)}
        onPick={(s) => {
          setSongOpen(null);
          setPendingSong(s);
        }}
      />
      <TrimAudioModal
        open={pendingSong !== null}
        song={pendingSong}
        onClose={() => setPendingSong(null)}
        onConfirm={(s) => {
          patchCompose({ song: s });
          setPendingSong(null);
        }}
      />
      <CharacterListSheet
        open={charactersOpen}
        onClose={() => setCharactersOpen(false)}
        initialPicked={photos.filter((p) => p.fromSample).map((p) => p.url)}
        maxPick={MAX_CHARACTERS - photos.filter((p) => !p.fromSample).length}
        onApply={(picks) => {
          setSampleCharacters(picks);
          setCharactersOpen(false);
        }}
      />
      <VisualStyleListSheet
        open={stylesOpen}
        onClose={() => setStylesOpen(false)}
        selectedUrl={style && !style.uploaded ? style.url : null}
        onApply={(s) => {
          replaceStyle({ url: s.url, name: s.name, uploaded: false });
          setStylesOpen(false);
        }}
      />
      {toast && (
        <div role="alert" {...toastHold} className="popup-toast popup-toast--error">
          {toast}
        </div>
      )}
    </>
  );
}

/** A Titles field (Figma "Input Box"): its label, the input, and once there
 *  is text, the count and a ✕. */
function TitleField({
  label,
  placeholder,
  max,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  max: number;
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <label className="home-field">
      <span className="home-field__label">{label}</span>
      <span className="home-field__box">
        <input
          ref={ref}
          className="home-field__input"
          placeholder={placeholder}
          maxLength={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {value.length > 0 && (
          <>
            <span className="home-field__count">
              {value.length}/{max}
            </span>
            <button
              type="button"
              className="home-clear"
              aria-label={`Clear ${label.toLowerCase()}`}
              onClick={() => {
                onChange("");
                ref.current?.focus();
              }}
            >
              <DpIcon name="ic_close" className="home-clear__icon" />
            </button>
          </>
        )}
      </span>
    </label>
  );
}
