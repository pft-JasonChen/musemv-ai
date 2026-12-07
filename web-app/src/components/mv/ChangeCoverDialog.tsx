"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { DpIcon } from "@/components/ui/DpIcon";
import { useDialogTransition, useEscapeToClose } from "@/components/ui/useDialogTransition";
import { CoverCropDialog, type CoverCropResult } from "@/components/mv/CoverCropDialog";
import { CoverRightsDialog } from "@/components/mv/CoverRightsDialog";
import { PHONE_QUERY, useMediaQuery } from "@/lib/ssr";
import {
  COVER_UPLOAD_INVALID,
  COVER_UPLOAD_TOO_SMALL,
  MAX_COVER_OUTPUT_SIDE_PX,
  MIN_COVER_SHORT_SIDE_PX,
  acceptCoverRights,
  captureVideoFrame,
  coverImageFits,
  coverRightsAccepted,
  formatCoverTime,
  locateFrame,
  readImageSize,
  validateCoverFile,
  type CoverSource,
  type FrameScene,
} from "@/lib/mv/customCover";

type Tab = "video" | "upload" | "ai";
const TABS: { id: Tab; label: string }[] = [
  { id: "video", label: "Video Frame" },
  { id: "upload", label: "Upload" },
  { id: "ai", label: "AI Cover" },
];

/** A cropped upload waiting for Set as Cover; `sourceUrl` is the picked file, kept for Edit. */
type PendingUpload = CoverCropResult & { url: string; sourceUrl: string };

interface Props {
  open: boolean;
  onClose: () => void;
  ratio: "9:16" | "16:9";
  frameScenes: FrameScene[];
  /** The cover in use and where it came from. */
  cover: CoverSource;
  currentCoverUrl: string;
  /** The latest AI cover (recreated, or the storyboard's own). */
  aiCoverUrl: string;
  /** A Recreate is running. */
  aiCoverLoading: boolean;
  /** Cover Description, Enhance and Recreate — the AI Cover tab's body. */
  aiCoverPanel: ReactNode;
  onApply: (next: CoverSource) => void;
  onError: (message: string) => void;
}

/**
 * Change Cover — muse-ai-web's `ChangeCoverDialog` (App Edit Cover spine, in
 * the Web shell of Edit Title & Subtitle): a large preview of what Set as Cover
 * would apply, a Video Frame · Upload · AI Cover switch, and the picked
 * source's controls below. Nothing changes until Set as Cover, and every apply
 * is free and never enables Merge MV.
 *
 * Desktop is a centred dialog with Set as Cover at the bottom; phones are a
 * bottom sheet with ✕ and ✓ in the header, like Edit Title & Subtitle. The
 * draft lives in the body, which unmounts on close, so ✕ discards it.
 */
export function ChangeCoverDialog(props: Props) {
  const { mounted, visible } = useDialogTransition(props.open);
  if (!mounted || typeof document === "undefined") return null;
  return createPortal(<DialogBody {...props} visible={visible} />, document.body);
}

function DialogBody({
  open,
  visible,
  onClose,
  ratio,
  frameScenes,
  cover,
  currentCoverUrl,
  aiCoverUrl,
  aiCoverLoading,
  aiCoverPanel,
  onApply,
  onError,
}: Props & { visible: boolean }) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const tabsId = useId();
  const aspect = ratio === "9:16" ? 9 / 16 : 16 / 9;

  const [tab, setTab] = useState<Tab>("video");
  const [frameSecond, setFrameSecond] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [pickedUrl, setPickedUrl] = useState<string | null>(null);
  const [rightsOpen, setRightsOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  // The AI cover a Recreate started from; once it ends with a new image, that
  // image waits in the preview for Set as Cover.
  const [recreateFrom, setRecreateFrom] = useState<string | null>(null);
  if (aiCoverLoading && recreateFrom === null) setRecreateFrom(aiCoverUrl);
  const recreated = recreateFrom !== null && !aiCoverLoading && aiCoverUrl !== recreateFrom;

  const fileRef = useRef<HTMLInputElement>(null);
  // The tabs differ in height, so the viewport eases to the panel's measured
  // height instead of jumping (muse-ai-web's `mv-cover-panel-viewport`).
  const [panelHeight, setPanelHeight] = useState<number | null>(null);
  const panelRef = useCallback((panel: HTMLDivElement | null) => {
    if (!panel) return;
    const observer = new ResizeObserver(([entry]) => {
      const size = entry?.borderBoxSize[0]?.blockSize;
      if (size !== undefined) setPanelHeight(size);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  useEscapeToClose(open && !rightsOpen && pickedUrl === null && !applying, onClose);

  // ── Video Frame: one timeline across every scene ─────────────────────────
  const totalSeconds = Math.floor(frameScenes.reduce((sum, s) => sum + s.length, 0));
  const initialSecond = cover.kind === "video" ? cover.second : 0;
  const selectedSecond = frameSecond ?? initialSecond;
  const located = locateFrame(frameScenes, selectedSecond);
  const frameScene = located ? frameScenes[located.index] : null;

  // Keep the preview on the picked second. The scene clips are shorter than the
  // scenes they stand for in this prototype, so the offset wraps around them.
  useEffect(() => {
    const video = previewVideoRef.current;
    if (!video || !located) return;
    const seek = () => {
      const d = video.duration;
      const t = Number.isFinite(d) && d > 0 ? located.offset % d : located.offset;
      if (Math.abs(video.currentTime - t) > 0.01) video.currentTime = t;
    };
    if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true });
    return () => video.removeEventListener("loadedmetadata", seek);
  }, [located?.index, located?.offset, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── What Set as Cover would apply, and whether it differs ────────────────
  const frameChanged =
    frameSecond !== null && (cover.kind !== "video" || frameSecond !== initialSecond);
  const canApply =
    !applying &&
    (tab === "video"
      ? frameChanged && located !== null
      : tab === "upload"
        ? pending !== null
        : !aiCoverLoading && (cover.kind !== "ai" || recreated));
  const previewIsCurrent =
    tab === "video"
      ? cover.kind === "video" && !frameChanged
      : tab === "upload"
        ? cover.kind === "upload" && pending === null
        : cover.kind === "ai" && !recreated && !aiCoverLoading;

  // Revoke what this dialog created when it goes away, unless it became the cover.
  const pendingRef = useRef(pending);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);
  useEffect(
    () => () => {
      const p = pendingRef.current;
      if (p) {
        URL.revokeObjectURL(p.url);
        URL.revokeObjectURL(p.sourceUrl);
      }
    },
    [],
  );

  // ── Upload: copyright notice once, file, crop, then wait for Set as Cover ─
  function startUpload() {
    if (coverRightsAccepted()) fileRef.current?.click();
    else setRightsOpen(true);
  }

  function closeCrop() {
    if (pickedUrl && pickedUrl !== pending?.sourceUrl) URL.revokeObjectURL(pickedUrl);
    setPickedUrl(null);
  }

  async function onFile(file: File) {
    if (!validateCoverFile(file)) {
      onError(COVER_UPLOAD_INVALID);
      return;
    }
    const url = URL.createObjectURL(file);
    let size: { width: number; height: number };
    try {
      size = await readImageSize(url);
    } catch {
      URL.revokeObjectURL(url);
      onError(COVER_UPLOAD_INVALID);
      return;
    }
    // Too small for the MV ratio at any zoom: skip the crop step.
    if (!coverImageFits(size, aspect)) {
      URL.revokeObjectURL(url);
      onError(COVER_UPLOAD_TOO_SMALL);
      return;
    }
    if (pickedUrl && pickedUrl !== pending?.sourceUrl) URL.revokeObjectURL(pickedUrl);
    setPickedUrl(url);
  }

  function onCropped(result: CoverCropResult) {
    if (Math.min(result.width, result.height) < MIN_COVER_SHORT_SIDE_PX) {
      onError(COVER_UPLOAD_TOO_SMALL);
      return;
    }
    const sourceUrl = pickedUrl;
    if (!sourceUrl) return;
    if (pending) {
      URL.revokeObjectURL(pending.url);
      if (pending.sourceUrl !== sourceUrl) URL.revokeObjectURL(pending.sourceUrl);
    }
    setPending({ ...result, url: URL.createObjectURL(result.blob), sourceUrl });
    setPickedUrl(null);
  }

  async function apply() {
    if (!canApply) return;
    if (tab === "video" && frameScene) {
      setApplying(true);
      let url: string;
      try {
        const video = previewVideoRef.current;
        if (!video) throw new Error("no video");
        url = URL.createObjectURL(await captureVideoFrame(video));
      } catch {
        // A browser that cannot decode the clip (or has not yet) still gets a
        // cover: the scene's storyboard still, which is what the strip shows.
        url = frameScene.thumb;
      }
      setApplying(false);
      onApply({ kind: "video", url, second: selectedSecond });
    } else if (tab === "upload" && pending) {
      // The cropped image becomes the cover, so it must outlive this dialog.
      URL.revokeObjectURL(pending.sourceUrl);
      pendingRef.current = null;
      setPending(null);
      onApply({ kind: "upload", url: pending.url });
    } else if (tab === "ai") {
      // Recreate already replaced the AI cover; with the AI cover in use there
      // is nothing more to switch.
      if (cover.kind !== "ai") onApply({ kind: "ai" });
      else onClose();
    }
  }

  const doneButton = (
    <button
      type="button"
      className="effects-dialog__icon-btn effects-dialog__icon-btn--done"
      onClick={() => void apply()}
      disabled={!canApply}
      aria-busy={applying}
      aria-label="Set as Cover"
    >
      <DpIcon name="ic_check" className="report-dialog__close-icon" />
    </button>
  );
  const closeButton = (
    <button
      type="button"
      className={isPhone ? "effects-dialog__icon-btn" : "report-dialog__close"}
      onClick={onClose}
      disabled={applying}
      aria-label="Close Change Cover"
    >
      <DpIcon name="ic_close" className="report-dialog__close-icon" />
    </button>
  );

  const max = Math.max(0, totalSeconds - 1);
  const progress = max > 0 ? (Math.min(selectedSecond, max) / max) * 100 : 0;
  const timeLabel = `${formatCoverTime(selectedSecond)} / ${formatCoverTime(totalSeconds)}`;

  return (
    <div className={`report-overlay${visible ? " report-overlay--visible" : ""}`}>
      <div
        className="report-backdrop"
        onClick={applying ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        className={`report-dialog effects-dialog cover-dialog${isPhone ? " report-dialog--sheet" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Change Cover"
        inert={!open}
      >
        {isPhone && <span className="report-dialog__handle" aria-hidden="true" />}

        <div className="report-dialog__header">
          {isPhone && closeButton}
          <h2 className="report-dialog__title">Change Cover</h2>
          {isPhone ? doneButton : closeButton}
        </div>

        {/* ── Preview: what Set as Cover would apply ─────────────────────── */}
        <section className="cover-dialog__preview" data-ratio={ratio} aria-label="Cover preview">
          <div className="cover-dialog__frame" style={{ aspectRatio: ratio.replace(":", " / ") }}>
            {tab === "video" ? (
              frameScene ? (
                <video
                  key={frameScene.video}
                  ref={previewVideoRef}
                  src={frameScene.video}
                  poster={frameScene.thumb}
                  muted
                  playsInline
                  preload="auto"
                  aria-label={`Frame at ${formatCoverTime(selectedSecond)}`}
                  className="cover-dialog__media"
                />
              ) : null
            ) : (
              <img
                src={tab === "upload" ? (pending?.url ?? currentCoverUrl) : aiCoverUrl}
                alt="MV cover"
                className={`cover-dialog__media${
                  tab === "upload" && !pending && cover.kind !== "upload"
                    ? " cover-dialog__media--dim"
                    : ""
                }`}
              />
            )}
            {tab === "ai" && aiCoverLoading && (
              <div role="status" className="cover-dialog__processing">
                <DpIcon name="ic_refresh" className="cover-dialog__spinner" />
                <span>Creating new cover…</span>
              </div>
            )}
            {tab === "ai" && recreated && (
              <span className="cover-dialog__badge">
                <DpIcon name="ic_sparkles" className="cover-dialog__badge-icon" />
                New cover
              </span>
            )}
            {previewIsCurrent && (
              <span className="cover-dialog__badge">
                <DpIcon name="ic_check" className="cover-dialog__badge-icon" />
                Current cover
              </span>
            )}
            {applying && (
              <div role="status" aria-label="Updating cover" className="cover-dialog__processing">
                <DpIcon name="ic_refresh" className="cover-dialog__spinner" />
              </div>
            )}
          </div>
        </section>

        {/* ── Source switch ───────────────────────────────────────────────── */}
        <div
          className="effects-dialog__tabs cover-dialog__tabs"
          role="tablist"
          aria-label="Cover source"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`${tabsId}-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls={`${tabsId}-panel`}
              disabled={applying}
              className={`effects-dialog__tab${tab === t.id ? " effects-dialog__tab--active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── The picked source's controls ────────────────────────────────── */}
        <div
          className="cover-dialog__panel-viewport"
          style={panelHeight === null ? undefined : { height: panelHeight }}
        >
          <div
            ref={panelRef}
            id={`${tabsId}-panel`}
            role="tabpanel"
            aria-labelledby={`${tabsId}-${tab}`}
            className="cover-dialog__panel"
          >
            {tab === "video" && (
              <div
                className={`cover-dialog__picker${frameChanged ? " cover-dialog__picker--selected" : ""}`}
              >
                <div
                  className="cover-dialog__track"
                  style={{ "--cover-progress": `${progress}%` } as React.CSSProperties}
                >
                  <div className="cover-dialog__filmstrip">
                    {frameScenes.map((s, i) => (
                      <div
                        key={i}
                        className="cover-dialog__filmstrip-cell"
                        style={{ flexGrow: s.length || 1 }}
                      >
                        <img src={s.thumb} alt="" />
                      </div>
                    ))}
                  </div>
                  <span className="cover-dialog__playhead" aria-hidden="true">
                    <span className="cover-dialog__playhead-handle" />
                    <span className="cover-dialog__playhead-handle" />
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={max}
                    step={1}
                    value={Math.min(selectedSecond, max)}
                    disabled={applying || frameScenes.length === 0}
                    aria-label="Pick a frame"
                    aria-valuetext={timeLabel}
                    onChange={(e) => setFrameSecond(Number(e.target.value))}
                    className="cover-dialog__range"
                  />
                </div>
                <div className="cover-dialog__frame-meta">
                  <span>Drag to pick a frame</span>
                  <span className="cover-dialog__frame-time">{timeLabel}</span>
                </div>
              </div>
            )}

            {tab === "upload" &&
              (pending ? (
                <div className="cover-dialog__upload-item">
                  <img
                    src={pending.url}
                    alt=""
                    className="cover-dialog__upload-thumb"
                    style={{ aspectRatio: ratio.replace(":", " / ") }}
                  />
                  <div className="cover-dialog__upload-copy">
                    <p className="cover-dialog__upload-title">Uploaded image</p>
                    <p className="cover-dialog__upload-sub">Cropped to {ratio}</p>
                  </div>
                  <div className="cover-dialog__upload-actions">
                    <button
                      type="button"
                      className="cover-dialog__small-btn"
                      disabled={applying}
                      onClick={() => setPickedUrl(pending.sourceUrl)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="cover-dialog__small-btn"
                      disabled={applying}
                      onClick={() => fileRef.current?.click()}
                    >
                      Replace
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="cover-dialog__upload-slot"
                  disabled={applying}
                  onClick={startUpload}
                >
                  <DpIcon name="ic_photo" className="cover-dialog__upload-icon" />
                  <span className="cover-dialog__upload-title">Choose an image</span>
                  <span className="cover-dialog__upload-sub">
                    JPG or PNG, at least {MIN_COVER_SHORT_SIDE_PX} px on the short side
                  </span>
                </button>
              ))}

            {tab === "ai" && aiCoverPanel}
          </div>
        </div>

        {!isPhone && (
          <div className="effects-dialog__actions">
            <button
              type="button"
              className="effects-dialog__btn effects-dialog__btn--primary"
              onClick={() => void apply()}
              disabled={!canApply}
              aria-busy={applying}
            >
              Set as Cover
            </button>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          data-testid="cover-upload-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
            e.target.value = "";
          }}
        />
      </div>

      <CoverRightsDialog
        open={rightsOpen}
        onClose={() => setRightsOpen(false)}
        onContinue={() => {
          setRightsOpen(false);
          acceptCoverRights();
          // Inside the click, so the browser still counts it as a user gesture.
          fileRef.current?.click();
        }}
      />

      <CoverCropDialog
        imageUrl={pickedUrl}
        aspect={aspect}
        minShortSide={MIN_COVER_SHORT_SIDE_PX}
        maxOutputSide={MAX_COVER_OUTPUT_SIDE_PX}
        onClose={closeCrop}
        onChooseAnother={() => fileRef.current?.click()}
        onConfirm={onCropped}
        onError={() => {
          onError(COVER_UPLOAD_INVALID);
          closeCrop();
        }}
      />
    </div>
  );
}
