"use client";
/* eslint-disable @next/next/no-img-element */

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DpIcon } from "@/components/ui/DpIcon";
import { useDialogTransition, useEscapeToClose } from "@/components/ui/useDialogTransition";
import { PHONE_QUERY, useMediaQuery } from "@/lib/ssr";

type Size = { width: number; height: number };
/** The crop window in the image's natural pixels: its centre and zoom. */
type Crop = { cx: number; cy: number; zoom: number };

export type CoverCropResult = { blob: Blob; width: number; height: number };

const MAX_ZOOM = 8;
const KEY_STEP = 0.02;
const KEY_STEP_LARGE = 0.1;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The largest `aspect` rectangle that fits in the image (zoom 1). */
function baseCrop(natural: Size, aspect: number): Size {
  const width = Math.min(natural.width, natural.height * aspect);
  return { width, height: width / aspect };
}

function maxZoomFor(natural: Size, aspect: number, minShortSide: number) {
  const base = baseCrop(natural, aspect);
  return clamp(Math.min(base.width, base.height) / minShortSide, 1, MAX_ZOOM);
}

function clampCrop(crop: Crop, natural: Size, aspect: number, maxZoom: number): Crop {
  const zoom = clamp(crop.zoom, 1, maxZoom);
  const base = baseCrop(natural, aspect);
  const hw = base.width / zoom / 2;
  const hh = base.height / zoom / 2;
  return {
    zoom,
    cx: clamp(crop.cx, hw, natural.width - hw),
    cy: clamp(crop.cy, hh, natural.height - hh),
  };
}

function containSize(natural: Size, box: Size): Size {
  if (!natural.width || !natural.height || !box.width || !box.height) return box;
  const scale = Math.min(box.width / natural.width, box.height / natural.height);
  return { width: natural.width * scale, height: natural.height * scale };
}

async function exportCrop(
  src: string,
  rect: { x: number; y: number; width: number; height: number },
  maxSide: number,
): Promise<CoverCropResult> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
  const scale = Math.min(1, maxSide / Math.max(rect.width, rect.height));
  const width = Math.max(1, Math.round(rect.width * scale));
  const height = Math.max(1, Math.round(rect.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no blob"))), "image/jpeg", 0.92),
  );
  return { blob, width, height };
}

/**
 * "Adjust cover" — crops an upload to the MV's ratio (muse-ai-web's
 * `ImageCropDialog`). The frame starts centred at the largest size that fits;
 * drag it or use the arrow keys (Shift for bigger steps) to move it, and the
 * Zoom slider to shrink it, never below a 720 px short side. Opens on top of
 * Change Cover, so it shares that dialog's shell.
 */
export function CoverCropDialog(props: {
  imageUrl: string | null;
  aspect: number;
  minShortSide: number;
  maxOutputSide: number;
  onClose: () => void;
  onChooseAnother: () => void;
  onConfirm: (result: CoverCropResult) => void;
  onError: () => void;
}) {
  const open = props.imageUrl !== null;
  // Keep the last image while the dialog fades out.
  const [shownUrl, setShownUrl] = useState(props.imageUrl);
  if (props.imageUrl !== null && props.imageUrl !== shownUrl) setShownUrl(props.imageUrl);
  const { mounted, visible } = useDialogTransition(open);
  useEscapeToClose(open, props.onClose);

  if (!mounted || !shownUrl || typeof document === "undefined") return null;
  return createPortal(
    <CropBody key={shownUrl} {...props} imageUrl={shownUrl} open={open} visible={visible} />,
    document.body,
  );
}

function CropBody({
  open,
  visible,
  imageUrl,
  aspect,
  minShortSide,
  maxOutputSide,
  onClose,
  onChooseAnother,
  onConfirm,
  onError,
}: {
  open: boolean;
  visible: boolean;
  imageUrl: string;
  aspect: number;
  minShortSide: number;
  maxOutputSide: number;
  onClose: () => void;
  onChooseAnother: () => void;
  onConfirm: (result: CoverCropResult) => void;
  onError: () => void;
}) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<Size | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop>({ cx: 0, cy: 0, zoom: 1 });
  const [exporting, setExporting] = useState(false);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useLayoutEffect(() => {
    if (!stage) return;
    const update = () => {
      const r = stage.getBoundingClientRect();
      setStageSize({ width: r.width, height: r.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stage]);

  const maxZoom = natural ? maxZoomFor(natural, aspect, minShortSide) : MAX_ZOOM;
  const base = natural ? baseCrop(natural, aspect) : null;
  const cropW = base ? base.width / crop.zoom : 0;
  const cropH = base ? base.height / crop.zoom : 0;
  const photo = stageSize && natural ? containSize(natural, stageSize) : null;
  const disabled = !natural || !photo || exporting;

  function update(next: Crop) {
    if (natural) setCrop(clampCrop(next, natural, aspect, maxZoom));
  }

  async function confirm() {
    if (!natural || disabled) return;
    setExporting(true);
    try {
      onConfirm(
        await exportCrop(
          imageUrl,
          { x: crop.cx - cropW / 2, y: crop.cy - cropH / 2, width: cropW, height: cropH },
          maxOutputSide,
        ),
      );
    } catch {
      onError();
    } finally {
      setExporting(false);
    }
  }

  const zoomPct = maxZoom > 1 ? ((crop.zoom - 1) / (maxZoom - 1)) * 100 : 0;

  return (
    <div className={`report-overlay${visible ? " report-overlay--visible" : ""}`}>
      <div className="report-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className={`report-dialog effects-dialog cover-crop${isPhone ? " report-dialog--sheet" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Adjust cover"
        inert={!open}
      >
        {isPhone && <span className="report-dialog__handle" aria-hidden="true" />}
        <div className="report-dialog__header">
          <h2 className="report-dialog__title">Adjust cover</h2>
          <button
            type="button"
            className={isPhone ? "effects-dialog__icon-btn" : "report-dialog__close"}
            onClick={onClose}
            aria-label="Close"
          >
            <DpIcon name="ic_close" className="report-dialog__close-icon" />
          </button>
        </div>

        <div ref={setStage} className="cover-crop__stage">
          <div
            className="cover-crop__photo"
            style={{ width: photo?.width, height: photo?.height }}
          >
            <img
              src={imageUrl}
              alt="Selected image"
              draggable={false}
              className="cover-crop__img"
              onLoad={(e) => {
                const size = {
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                };
                setNatural(size);
                setCrop({ cx: size.width / 2, cy: size.height / 2, zoom: 1 });
              }}
              onError={onError}
            />
            {natural && (
              <button
                type="button"
                className="cover-crop__frame"
                aria-label="Crop area. Drag it, or use the arrow keys to move it."
                disabled={disabled}
                onPointerDown={(e) => {
                  if (disabled) return;
                  drag.current = { x: e.clientX, y: e.clientY, cx: crop.cx, cy: crop.cy };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!drag.current || !photo?.width) return;
                  const scale = natural.width / photo.width;
                  update({
                    zoom: crop.zoom,
                    cx: drag.current.cx + (e.clientX - drag.current.x) * scale,
                    cy: drag.current.cy + (e.clientY - drag.current.y) * scale,
                  });
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                onKeyDown={(e) => {
                  const step =
                    (e.shiftKey ? KEY_STEP_LARGE : KEY_STEP) *
                    Math.min(natural.width, natural.height);
                  const move: Record<string, [number, number]> = {
                    ArrowLeft: [-step, 0],
                    ArrowRight: [step, 0],
                    ArrowUp: [0, -step],
                    ArrowDown: [0, step],
                  };
                  const d = move[e.key];
                  if (!d || disabled) return;
                  e.preventDefault();
                  update({ ...crop, cx: crop.cx + d[0], cy: crop.cy + d[1] });
                }}
                style={{
                  left: `${((crop.cx - cropW / 2) / natural.width) * 100}%`,
                  top: `${((crop.cy - cropH / 2) / natural.height) * 100}%`,
                  width: `${(cropW / natural.width) * 100}%`,
                  height: `${(cropH / natural.height) * 100}%`,
                }}
              />
            )}
          </div>
        </div>

        <label className="cover-crop__zoom">
          <span>Zoom</span>
          <input
            type="range"
            min={1}
            max={maxZoom}
            step={0.01}
            value={crop.zoom}
            disabled={disabled || maxZoom <= 1}
            onChange={(e) => update({ ...crop, zoom: Number(e.target.value) })}
            style={{ "--cover-zoom": `${zoomPct}%` } as React.CSSProperties}
          />
        </label>

        <div className="effects-dialog__actions cover-crop__actions">
          <button
            type="button"
            className="effects-dialog__btn"
            disabled={exporting}
            onClick={onChooseAnother}
          >
            Choose another
          </button>
          <button
            type="button"
            className="effects-dialog__btn effects-dialog__btn--primary"
            disabled={disabled}
            aria-busy={exporting}
            onClick={() => void confirm()}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
