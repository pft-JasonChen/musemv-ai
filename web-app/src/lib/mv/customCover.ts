/**
 * Change Cover on `/mv/edit` — the free custom cover. Ported from muse-ai-web's
 * `features/mv/custom-cover/` (PR #581, merged into `feature/mv-custom-cover`
 * on 2026-12-07; MV cover PRD v1.3.1). The production repo saves a custom cover
 * through its own repository; this backend-less prototype keeps it in the
 * editor's component state, like the recreated AI cover, so a reload loses it.
 *
 * Rules carried over unchanged:
 * · A custom cover is FREE and never enables Merge MV (FR-11).
 * · Upload takes JPG or PNG up to 20 MB (FR-6) and the crop must keep a
 *   720 px short side (OQ-5); an image that cannot reach that at the MV ratio
 *   is refused before the crop opens (PM Cyrus, 2026-12-04).
 * · The copyright notice is shown once, before the first upload (FR-6a).
 */

/** Where the cover in use came from. `ai` is the storyboard's own (or recreated) cover. */
export type CoverSource =
  | { kind: "ai" }
  | { kind: "video"; url: string; second: number }
  | { kind: "upload"; url: string };

export const MIN_COVER_SHORT_SIDE_PX = 720;
export const MAX_COVER_UPLOAD_BYTES = 20 * 1024 * 1024;
/** Longest side of a cropped upload; larger crops are scaled down. */
export const MAX_COVER_OUTPUT_SIDE_PX = 2048;

export const COVER_UPLOAD_INVALID = "Use a JPG or PNG image within the size limit.";
export const COVER_UPLOAD_TOO_SMALL = "This image is too small for a cover.";

const RIGHTS_KEY = "muse_cover_rights";

/** JPG or PNG within the size limit; GIF and the rest are refused. */
export function validateCoverFile(file: Pick<File, "name" | "type" | "size">): boolean {
  const name = file.name.toLowerCase();
  const okType = /^image\/(jpeg|png)$/u.test(file.type);
  const okExt = [".jpg", ".jpeg", ".png"].some((ext) => name.endsWith(ext));
  if (!(okType || (!file.type && okExt))) return false;
  return file.size <= MAX_COVER_UPLOAD_BYTES;
}

/**
 * Whether the largest crop the MV ratio allows still keeps a 720 px short
 * side. An image that fails can never pass at any zoom, so the crop is skipped.
 */
export function coverImageFits(
  size: { width: number; height: number },
  aspectRatio: number,
): boolean {
  const width = Math.min(size.width, size.height * aspectRatio);
  const height = width / aspectRatio;
  return Math.round(Math.min(width, height)) >= MIN_COVER_SHORT_SIDE_PX;
}

/** Decodes only the image's pixel size; a broken file rejects. */
export function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error("unreadable image"));
    image.src = url;
  });
}

/**
 * The video's current frame as a JPEG blob, at the video's own resolution.
 * Rejects when the frame cannot be read (no decoded frame yet, or a tainted
 * canvas) — the caller decides what to show instead.
 */
export function captureVideoFrame(video: HTMLVideoElement): Promise<Blob> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return Promise.reject(new Error("no frame"));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.reject(new Error("no canvas"));
  try {
    context.drawImage(video, 0, 0, width, height);
  } catch (error) {
    return Promise.reject(error);
  }
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no blob"))), "image/jpeg", 0.92);
    } catch (error) {
      reject(error);
    }
  });
}

/** Unpadded m:ss for cover labels, e.g. `0:04`. */
export function formatCoverTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** One scene on the Video Frame timeline. */
export interface FrameScene {
  /** The scene's video. Shorter than the scene in this prototype, so it loops. */
  video: string;
  /** Storyboard thumbnail, shown in the filmstrip and as the video's poster. */
  thumb: string;
  /** Seconds the scene lasts in the MV. */
  length: number;
}

/** Which scene a whole second of the MV falls in, and the offset inside it. */
export function locateFrame(
  scenes: FrameScene[],
  second: number,
): { index: number; offset: number } | null {
  let start = 0;
  for (let index = 0; index < scenes.length; index++) {
    const length = scenes[index].length;
    if (second < start + length) return { index, offset: Math.max(0, second - start) };
    start += length;
  }
  if (scenes.length === 0) return null;
  const last = scenes.length - 1;
  return { index: last, offset: Math.max(0, scenes[last].length - 1) };
}

export function coverRightsAccepted(): boolean {
  try {
    return localStorage.getItem(RIGHTS_KEY) === "1";
  } catch {
    return false;
  }
}

export function acceptCoverRights(): void {
  try {
    localStorage.setItem(RIGHTS_KEY, "1");
  } catch {}
}
