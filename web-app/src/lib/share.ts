// Share-link model — one URL scheme for every shareable result.
//
// Spec: the recipient page lives at `domain/share?id={hash}` (see the shared
// Share Link Page behaviour spec, path P2-S1). `buildShareUrl` produces that
// link; `resolveShare` maps an id back to its media for the /share page.
//
// PROTOTYPE LIMIT: community items resolve from static fixtures (survive reload
// and cross-tab), but a user's OWN creations live only in the in-memory History
// provider — a fresh tab/reload can't resolve them and the page shows the
// expired state. Production resolves every id server-side (see spec §
// "Prototype Simplifications").

import { isPubliclyRemoved } from "@/lib/contentModeration";
import type { HistoryItem } from "@/components/providers/HistoryProvider";
import { getCommunityMv, getCommunitySong } from "@/lib/mv/community";
import { getCommunityShort } from "@/lib/agent/content";
import { SAMPLE_AUDIO, SAMPLE_RESULT_VIDEO, HISTORY_SAMPLES } from "@/lib/mv/mock";
import { MOCK_USER } from "@/lib/user";

export interface SharedMedia {
  kind: "mv" | "song";
  title: string;
  /** Poster (MV) or cover art (song). */
  posterUrl: string;
  /** Present for an MV. */
  videoUrl?: string;
  /** Present for a song. */
  audioUrl?: string;
  creator?: string;
}

/** Absolute link a recipient opens. Uses the app's own origin (client-only). */
export function buildShareUrl(id: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/share?id=${encodeURIComponent(id)}`;
}

/**
 * Resolve a share id to its media. Community fixtures first (always available),
 * then the user's in-memory History. Returns null → the /share page renders its
 * expired/invalid empty state.
 */
export function resolveShare(id: string | null, history: HistoryItem[]): SharedMedia | null {
  if (!id || isPubliclyRemoved("mv", id) || isPubliclyRemoved("song", id)) return null;

  const cMv = getCommunityMv(id);
  if (cMv) {
    return {
      kind: "mv",
      title: cMv.title,
      posterUrl: cMv.thumb,
      videoUrl: cMv.video,
      creator: cMv.creator,
    };
  }
  // An AI Short (2026-12-03) is a video, so it opens as one: the share page
  // has two kinds — video and audio — and `mv` is the video one.
  const cShort = getCommunityShort(id);
  if (cShort) {
    return {
      kind: "mv",
      title: cShort.title,
      posterUrl: cShort.skill.poster,
      videoUrl: cShort.skill.video,
      creator: cShort.creator,
    };
  }
  const cSong = getCommunitySong(id);
  if (cSong) {
    return {
      kind: "song",
      title: cSong.title,
      posterUrl: cSong.cover,
      audioUrl: SAMPLE_AUDIO,
      creator: cSong.creator,
    };
  }

  const own = history.find((h) => h.id === id && h.status === "completed");
  if (own) {
    return own.kind === "mv"
      ? {
          kind: "mv",
          title: own.title,
          posterUrl: own.thumb,
          videoUrl: own.resultUrl,
          creator: MOCK_USER.name,
        }
      : {
          kind: "song",
          title: own.title,
          posterUrl: own.thumb,
          audioUrl: own.resultUrl,
          creator: MOCK_USER.name,
        };
  }

  // Static History samples resolve like community fixtures (survive reload), so a
  // shared sample creation opens the public page instead of the expired state.
  // MV/song samples carry only a thumbnail, so map to the shared demo media.
  // Attributed to MOCK_USER, same as their own History rows already show
  // (YMW260910P0006: this branch previously omitted `creator` entirely, which
  // is why a song shared from here rendered with no avatar at all).
  const sample = HISTORY_SAMPLES.find((s) => s.id === id && s.status === "done" && s.thumb);
  if (sample && (sample.kind === "mv" || sample.kind === "song")) {
    return sample.kind === "mv"
      ? {
          kind: "mv",
          title: sample.title,
          posterUrl: sample.thumb!,
          videoUrl: SAMPLE_RESULT_VIDEO,
          creator: MOCK_USER.name,
        }
      : {
          kind: "song",
          title: sample.title,
          posterUrl: sample.thumb!,
          audioUrl: SAMPLE_AUDIO,
          creator: MOCK_USER.name,
        };
  }

  return null;
}
