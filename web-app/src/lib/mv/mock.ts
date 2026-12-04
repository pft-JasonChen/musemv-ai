import type { ContentRemoval } from "@/lib/report";
import type { MvType, Song, Storyboard } from "./types";
import { DEFAULT_STORYBOARD_LYRICS } from "@/lib/api/schemas";

export interface MvTypeOption {
  id: MvType;
  name: string;
  desc: string;
  video: string;
}

export const MV_TYPES: MvTypeOption[] = [
  {
    id: "storytelling",
    name: "Storytelling",
    desc: "A cinematic narrative unfolds scene by scene, driven by your description.",
    video: "/assets/videos/mv-preview/feature_intro_ai_mv_storytelling_480x640.mp4",
  },
  {
    id: "singing",
    name: "Singing",
    desc: "A virtual artist lip-syncs to your vocals, focusing on the singing performance.",
    video: "/assets/videos/mv-preview/feature_intro_ai_mv_singing_480x640.mp4",
  },
  {
    // Product owner request, 2026-08-13: display name only, "Sing & Story" —
    // `id` stays `"hybrid"` (MvTypeSchema, C2 contract surface, frozen; a
    // renamed enum value would be a G4-a contract break, not a UI change).
    id: "hybrid",
    name: "Sing & Story",
    desc: "Blends singing performance with story-driven cinematic moments.",
    video: "/assets/videos/mv-preview/feature_intro_ai_mv_hybrid_480x640.mp4",
  },
];

// Only two real audio files exist; every sample song maps to one of them so
// playback/trim preview always has real audio (demo decision 2026-07-11).
// durationSec is ALWAYS the full track length of the assigned file — the trim
// range lives in Song.trim, never overwrites the duration.
const AUDIO_PARTY_DANCE = "/assets/songs/Party%20Dance.mp3"; // 160s
const AUDIO_TOP_FLOW = "/assets/songs/Top%20Flow%20Production%20-%20Party.mp3"; // 114s
const DUR_PARTY_DANCE = 160;
const DUR_TOP_FLOW = 114;

export const SAMPLE_SONGS: Song[] = [
  {
    id: "s1",
    source: "sample",
    title: "Top Flow - Party",
    durationSec: DUR_TOP_FLOW,
    art: "/assets/images/album-art/album_05.jpg",
    url: AUDIO_TOP_FLOW,
  },
  {
    id: "s2",
    source: "sample",
    title: "Party Dance",
    durationSec: DUR_PARTY_DANCE,
    art: "/assets/images/album-art/album_08.jpg",
    url: AUDIO_PARTY_DANCE,
  },
  {
    id: "s3",
    source: "sample",
    title: "Forest Morning",
    durationSec: DUR_TOP_FLOW,
    art: "/assets/images/album-art/album_01.jpg",
    url: AUDIO_TOP_FLOW,
  },
  {
    id: "s4",
    source: "sample",
    title: "Golden Hour",
    durationSec: DUR_PARTY_DANCE,
    art: "/assets/images/album-art/album_03.jpg",
    url: AUDIO_PARTY_DANCE,
  },
  {
    id: "s5",
    source: "sample",
    title: "Neon Pulse",
    durationSec: DUR_TOP_FLOW,
    art: "/assets/images/album-art/album_02.jpg",
    url: AUDIO_TOP_FLOW,
  },
  {
    id: "s6",
    source: "sample",
    title: "Ethereal Echoes",
    durationSec: DUR_PARTY_DANCE,
    art: "/assets/images/album-art/album_06.jpg",
    url: AUDIO_PARTY_DANCE,
  },
  {
    id: "s7",
    source: "sample",
    title: "Elysian Reverie",
    durationSec: DUR_TOP_FLOW,
    art: "/assets/images/album-art/album_07.jpg",
    url: AUDIO_TOP_FLOW,
  },
];

export const MY_SONGS: Song[] = [
  {
    id: "m1",
    source: "library",
    title: "My Wedding Ballad",
    durationSec: DUR_PARTY_DANCE,
    art: "/assets/images/album-art/album_04.jpg",
    url: AUDIO_PARTY_DANCE,
  },
  {
    id: "m2",
    source: "library",
    title: "Summer Vibes",
    durationSec: DUR_TOP_FLOW,
    art: "/assets/images/album-art/album_09.jpg",
    url: AUDIO_TOP_FLOW,
  },
];

export const SAMPLE_FACES: string[] = Array.from(
  { length: 8 },
  (_, i) => `/assets/images/character-photos/samples/Sample_P${i + 1}.jpg`,
);

export interface TemplateOption {
  id: string;
  name: string;
  cover: string;
  prompt: string;
  /** A preview clip, played by `TemplateTile` / `TemplateListSheet` when present. */
  video?: string;
}

export const TEMPLATES: TemplateOption[] = [
  {
    id: "t1",
    name: "Neon City",
    cover: "/assets/videos/sample-mvs/mv_03_neon_city.jpg",
    prompt:
      "A glamorous night drive through a neon-lit city, reflections shimmering on wet streets.",
  },
  {
    id: "t2",
    name: "Cinematic Dark",
    cover: "/assets/videos/sample-mvs/mv_01_cinematic_dark.jpg",
    prompt:
      "Moody cinematic close-ups under dramatic low-key lighting, deep shadows and rim light.",
  },
  {
    id: "t3",
    name: "Late Night Stage",
    cover: "/assets/videos/sample-mvs/mv_02_late_night_stage.jpg",
    prompt: "A spotlit performance on a smoky late-night stage, intimate and emotional.",
  },
  {
    id: "t4",
    name: "Anime Style",
    cover: "/assets/videos/sample-mvs/mv_05_anime_style.jpg",
    prompt: "Stylized anime visuals with vibrant colors and expressive motion.",
  },
  {
    id: "t5",
    name: "Nature Earth",
    cover: "/assets/videos/sample-mvs/mv_07_nature_earth.jpg",
    prompt: "Sweeping natural landscapes at golden hour, organic and serene.",
  },
  {
    id: "t6",
    name: "Urban Performer",
    cover: "/assets/videos/sample-mvs/mv_09_urban_performer.jpg",
    prompt: "Raw urban rooftop performance, city skyline behind, energetic handheld camera.",
  },
];

// `IDEAS` and `SONG_IDEAS` lived here until 2026-08-06. They fed the "Idea" /
// "Ideas" buttons on /mv/room and /song/create, which V1 does not ship — see
// the note in `SongCompose.tsx`. Deleted rather than left dangling, because a
// fixture with no consumer reads as a feature someone forgot to wire up.

export const SAMPLE_RESULT_VIDEO =
  "/assets/videos/mv-preview/feature_intro_ai_mv_singing_480x640.mp4";

/** Build a mock storyboard (3 scenes, prototype-faithful). */
export function mockStoryboard(opts?: {
  description?: string;
  lyrics?: string;
  title?: string;
}): Storyboard {
  const title = opts?.title?.trim() || "your track";
  return {
    characterImage: "/assets/images/storyboard/storyboard_01.jpg",
    visualStyle:
      "Radiant and joyful, with a dreamy yet devoted expression. Her look is glamorous and sophisticated.",
    scenes: [
      {
        id: "sc1",
        index: 1,
        range: "00:00–00:09",
        // Spec 11 §3.5 prices a Recreate by the SHOT's kind, not the MV's, which
        // is why a Hybrid MV bills both rates. The real generator will label
        // these; the fixture labels them by hand so the arithmetic is exercised.
        kind: "story" as const,
        text: "In a softly lit, elegant dressing room, the woman stands before a grand mirror.",
      },
      {
        id: "sc2",
        index: 2,
        range: "00:09–00:12",
        kind: "sing" as const,
        text: "Close-up on the vocalist as she begins to sing, her expression serene.",
      },
      {
        id: "sc3",
        index: 3,
        range: "00:12–00:15",
        kind: "story" as const,
        text: "The camera follows her hands as she traces the intricate lace patterns on her dress.",
      },
    ],
    story:
      opts?.description?.trim() ||
      "A radiant artist performing in a softly lit studio, dreamy and devoted.",
    lyrics: opts?.lyrics?.trim() || DEFAULT_STORYBOARD_LYRICS,
    coverImage: "/assets/images/storyboard/storyboard_01.jpg",
    coverDescription: `Create a captivating cover image for "${title}" that embodies the essence of a dreamy night sky filled with shimmering stars.`,
  };
}

/** A different demo cover image, cycled into the storyboard on "regenerate". */
export function randomCoverImage(): string {
  const n = Math.floor(Math.random() * 12) + 1;
  return `/assets/images/album-art/album_${String(n).padStart(2, "0")}.jpg`;
}

export function formatDuration(sec: number): string {
  if (!sec) return "--:--";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export interface Creation {
  id: string;
  kind: "mv" | "song";
  title: string;
  thumb: string;
  date: string;
  plays: number;
  likes: number;
  shares: number;
  liked: boolean;
}

// ── History ("My Creations") samples — ported from the app prototype ────────
export type HistoryStatus = "done" | "processing" | "failed";
export type HistoryKind = "mv" | "song" | "storyboard";

export interface HistorySample {
  id: string;
  kind: HistoryKind;
  title: string;
  thumb?: string; // image for done/community; omitted for processing/failed
  meta?: string; // shown instead of stats (e.g. "AI Song", "Storyboard")
  status: HistoryStatus;
  source?: "community";
  date: string;
  plays: number;
  likes: number;
  shares: number;
  liked: boolean;
  published?: boolean;
  /** Taken down by a reviewer after a community report — see `ContentRemoval`. */
  removal?: ContentRemoval;
  /** Community rows open this song in the player. */
  communitySongId?: string;
  /**
   * The finished artifact, for rows that came from a live job. Seed rows have
   * none and fall back to the sample media — see `useOpenCreation`.
   */
  resultUrl?: string;
}

export const HISTORY_SAMPLES: HistorySample[] = [
  // The vendored `Neon Static` result (2026-09-09). First row because it is
  // the one creation whose lyrics carry REAL per-line timing, so it is what
  // demonstrates YMW260903P0005 on `/song/result` — the screen the bug was
  // filed against — reached the way a user reaches their own song: History
  // row, or the "My Creations" rail on `/song/create`. `useOpenCreation` picks
  // up its audio and its LRC by title (`timedSongAudio`/`lyricsLrcForTitle`).
  {
    id: "h-neon-static",
    kind: "song",
    title: "Neon Static",
    thumb: "/assets/images/album-art/album_neon_static.png",
    status: "done",
    date: "2026-09-09",
    plays: 42,
    likes: 11,
    shares: 4,
    liked: false,
  },
  // Dated today so the public share page is easy to demo from History (see resolveShare).
  {
    id: "h-cinematic-night",
    kind: "mv",
    title: "Cinematic Night",
    thumb: "/assets/videos/sample-mvs/mv_01_cinematic_dark.jpg",
    status: "done",
    date: "2026-07-23",
    plays: 0,
    likes: 0,
    shares: 0,
    liked: true,
  },
  {
    id: "h-new-ai-song-proc",
    kind: "song",
    title: "New AI Song",
    meta: "AI Song",
    status: "processing",
    date: "2026-06-08",
    plays: 0,
    likes: 0,
    shares: 0,
    liked: false,
  },
  {
    id: "h-golden-hour",
    kind: "song",
    title: "Golden Hour",
    thumb: "/assets/images/album-art/album_01.jpg",
    status: "done",
    date: "2026-06-08",
    plays: 108,
    likes: 38,
    shares: 15,
    liked: true,
  },
  {
    id: "h-starlight",
    kind: "storyboard",
    title: "Starlight in Your Eyes",
    thumb: "/assets/images/storyboard/storyboard_01.jpg",
    meta: "Storyboard",
    status: "done",
    date: "2026-06-06",
    plays: 0,
    likes: 0,
    shares: 0,
    liked: false,
  },
  {
    id: "h-neon-city-nights",
    kind: "mv",
    title: "Neon City Nights",
    thumb: "/assets/videos/sample-mvs/mv_03_neon_city.jpg",
    status: "done",
    date: "2026-06-06",
    plays: 68,
    likes: 12,
    shares: 3,
    liked: false,
  },
  {
    id: "h-midnight-drive",
    kind: "song",
    title: "Midnight Drive",
    thumb: "/assets/images/album-art/album_08.jpg",
    status: "done",
    date: "2026-06-05",
    plays: 26,
    likes: 16,
    shares: 8,
    liked: false,
  },
  {
    id: "h-whispers-past",
    kind: "song",
    title: "Whispers of the Past",
    thumb: "/assets/images/album-art/album_05.jpg",
    status: "done",
    source: "community",
    date: "2026-06-09",
    plays: 1200,
    likes: 265,
    shares: 68,
    liked: true,
    communitySongId: "ns-whispers-past",
  },
  {
    id: "h-midnight-drive-failed",
    kind: "song",
    title: "Midnight Drive",
    meta: "AI Song",
    status: "failed",
    date: "2026-06-05",
    plays: 0,
    likes: 0,
    shares: 0,
    liked: false,
  },
  // Two takedown fixtures (2026-10-21, Figma "Menu + Removed Notice"), one MV and
  // one song, so the menu notice and the Content Notice can be reached without a
  // demo switch. (They were once one of each severity; that split was removed by
  // YMW261112P0005, 2026-11-18 — the ids keep their old names.)
  {
    id: "h-love-melody-removed",
    kind: "mv",
    title: "Love Melody",
    thumb: "/assets/videos/sample-mvs/mv_02_late_night_stage.jpg",
    status: "done",
    date: "2026-09-22",
    plays: 214,
    likes: 31,
    shares: 9,
    liked: false,
    published: false,
    removal: {
      reason: "Spam or commercial advertising",
      publishedOn: "2026-09-22",
      removedOn: "2026-10-13",
    },
  },
  {
    id: "h-velvet-skyline-permanent",
    kind: "song",
    title: "Velvet Skyline",
    thumb: "/assets/images/album-art/album_03.jpg",
    status: "done",
    date: "2026-09-22",
    plays: 87,
    likes: 14,
    shares: 5,
    liked: false,
    published: false,
    removal: {
      reason: "Copyright or unauthorized use",
      publishedOn: "2026-09-22",
      removedOn: "2026-10-13",
    },
  },
];

/** The takedown on a seeded History row, if a reviewer removed it — Result pages look it up by `?id=`. */
export function removalForId(id: string | null | undefined): ContentRemoval | undefined {
  return id ? HISTORY_SAMPLES.find((h) => h.id === id)?.removal : undefined;
}

export const SAMPLE_CREATIONS: Creation[] = [
  {
    id: "c1",
    kind: "mv",
    title: "Cinematic Night",
    thumb: "/assets/videos/sample-mvs/mv_01_cinematic_dark.jpg",
    date: "2026-06-08",
    plays: 0,
    likes: 0,
    shares: 0,
    liked: true,
  },
  {
    id: "c2",
    kind: "song",
    title: "Golden Hour",
    thumb: "/assets/images/album-art/album_01.jpg",
    date: "2026-06-08",
    plays: 108,
    likes: 38,
    shares: 15,
    liked: true,
  },
  {
    id: "c3",
    kind: "mv",
    title: "Neon City Drive",
    thumb: "/assets/videos/sample-mvs/mv_03_neon_city.jpg",
    date: "2026-06-05",
    plays: 42,
    likes: 12,
    shares: 3,
    liked: false,
  },
  {
    id: "c4",
    kind: "song",
    title: "Ethereal Echoes",
    thumb: "/assets/images/album-art/album_06.jpg",
    date: "2026-06-03",
    plays: 215,
    likes: 64,
    shares: 22,
    liked: false,
  },
  {
    id: "c5",
    kind: "mv",
    title: "Urban Performer",
    thumb: "/assets/videos/sample-mvs/mv_09_urban_performer.jpg",
    date: "2026-05-30",
    plays: 9,
    likes: 2,
    shares: 0,
    liked: false,
  },
];

import type { SongCompose, SongResult } from "./types";

/**
 * The nine SONG GENRES — product owner, 2026-09-01. This list is the single
 * source of truth for BOTH `/song/create`'s GENRE chips and `/explore/songs`'s
 * genre tab bar ("tag please match creation"), which is why it lives here in
 * `lib` rather than beside either screen. `SongDetailView` imports it and
 * prepends "All"; it no longer derives its tabs from the catalog's own data.
 *
 * Order is the product owner's, not alphabetical — do not sort it.
 *
 * ⚠️ "Hip-Hop" and "Rap" are two separate chips, as specified. The request
 * wrote the first one "Hip pop"; confirmed 2026-09-01 as the existing
 * "Hip-Hop" spelling this constant already used, not a new distinct genre.
 *
 * Replaces the previous eight (…"Acoustic", "Lo-fi"). Those two, plus "Indie"
 * and "Funk", are gone from the product vocabulary entirely, so the 14 mock
 * community songs tagged with them were re-tagged onto this list in the same
 * change (`community.ts`) — otherwise five of the nine tabs would have shown
 * an empty list against an empty-state design that does not exist yet
 * (`DESIGNER-TODO` A30).
 */
export const GENRES = [
  "Pop",
  "Hip-Hop",
  "R&B",
  "Rock",
  "Jazz",
  "Electronic",
  "Rap",
  "Classical",
  "Country",
];

/** MOOD chips. Unchanged 2026-09-01 — the product owner respecified MOOD's
 *  SELECTION semantics (optional, single-select) but not its option list. */
export const MOODS = ["Uplifting", "Melancholic", "Romantic", "Energetic", "Calm", "Dark"];
export const VOCALS = ["Male", "Female"];

export const SAMPLE_AUDIO = "/assets/songs/Party%20Dance.mp3";

const SONG_TITLES = [
  "Golden Hour",
  "Midnight Drive",
  "Paper Hearts",
  "Neon Skyline",
  "Afterglow",
  "Holding On",
];

export function mockSongResult(c: SongCompose): SongResult {
  const n = Math.floor(Math.random() * 12) + 1;
  const cover = `/assets/images/album-art/album_${String(n).padStart(2, "0")}.jpg`;
  const title = c.title.trim() || SONG_TITLES[Math.floor(Math.random() * SONG_TITLES.length)];
  return {
    id: crypto.randomUUID(),
    title,
    cover,
    genre: c.genre,
    mood: c.mood,
    durationSec: 62 + Math.floor(Math.random() * 120),
    audioUrl: SAMPLE_AUDIO,
    instrumental: c.instrumental,
    lyrics: c.lyrics || undefined,
  };
}

// ── Prompt Enhance fixtures ─────────────────────────────────────────────────
// Canned "AI-enhanced" rewrites keyed by context. Backend-less: the mock picks
// one at random for the requested kind. Ported from the mobile prototype.
export const ENHANCE_SAMPLES: Record<string, string[]> = {
  mv: [
    "A cinematic journey through fragmented memories — golden-hour close-ups give way to wide sweeping shots of empty streets at dusk. Slow-motion moments punctuate the narrative: a hand reaching out, a door closing, light refracting through rain-streaked glass. The visual language is intimate yet expansive, echoing the emotional core of the music.",
    "An editorial-style visual narrative where the artist moves through shifting environments — a candlelit room, a rooftop at night, a sun-drenched coastline. Each scene transition mirrors a lyrical turn, building tension through texture and contrast until a release of saturated color in the final act.",
    "A dreamlike sequence that blends reality and abstraction: handheld footage of intimate moments intercut with stylized wide-angle compositions. Cool blue tones in the verses warm into amber and gold as the chorus hits, with practical light sources — candles, neon signs, headlights — anchoring every frame.",
  ],
  song: [
    "A cinematic, emotionally charged piece that weaves together raw vulnerability and soaring hope. Each verse peels back another layer, building toward a chorus that feels like finally exhaling after holding your breath for years.",
    "An intimate yet anthemic song about the space between who we were and who we're becoming. Rich with sensory detail — rain on windows, city lights through glass, the specific ache of a memory you can't quite shake.",
    "A sweeping, bittersweet ballad tracing the invisible thread that connects two people across distance and time. Lush instrumentation gives way to a stripped-back bridge that lands with quiet devastation before the final chorus lifts everything into catharsis.",
  ],
  lyrics: [
    "[Verse]\nHeadlights cutting through the dark\nYour voice still echoes where you left your mark\nI'm holding onto everything we said\nLiving in the words still running through my head\n\n[Chorus]\nAnd if the night forgets my name\nI'll still remember how you stayed\nThrough every mile and every flame\nYou were the one thing that stayed the same",
    "[Verse]\nQuiet rooms and fading light\nI keep replaying that last goodnight\nEvery silence has your shape\nEvery memory I can't escape\n\n[Chorus]\nSo play it slow, let it burn\nGive me one more song to learn\nHold me here till the record turns\nThis is the only way home I've earned",
    "[Verse]\nCity lights blur into gold\nEvery story that we never told\nI'm still chasing what we used to be\nBefore the world got in between\n\n[Chorus]\nSay you'll wait for me tonight\nUnder every fading light\nWe were never meant to say goodbye\nSo hold this moment till it's right",
  ],
  storyboard: [
    "In a softly diffused light, she stands at the edge of a vast open field at dusk. Her silhouette is framed against a sky that bleeds from gold into deep violet, eyes half-closed as the wind catches the hem of her dress — a quiet moment suspended between longing and release.",
    "A rain-slicked street at night. She walks alone through pools of reflected neon, unhurried, wrapped in thought. The camera follows at a distance, close enough to sense the weight she carries, far enough to let her keep it.",
    "She sits at a window seat, morning light filtering through gauze curtains, tracing patterns across her face. A half-drunk cup of tea rests beside her. The scene holds still — just breath, light, and the particular silence of someone deciding something.",
  ],
  scene: [
    "Effortlessly radiant, with a warm and open expression that draws you in. Her look is polished yet approachable — elegant without effort, as if the light simply finds her wherever she stands.",
    "Quietly commanding, with a gaze that holds a story. Her presence is composed and cinematic — every detail considered, nothing overdone. The kind of beauty that photographs in any light.",
    "Luminous and expressive, with an energy that shifts between dreamy softness and sharp intent. Her style is distinctive and self-assured, carrying the mood of the scene without trying to.",
  ],
  cover: [
    "A breathtaking cover that captures the essence of the song — a lone figure bathed in golden twilight, standing at the crossroads of memory and hope. Soft bokeh, warm film grain, and a color grade that feels like nostalgia made visible.",
    "An evocative, editorial-quality cover image: the subject mid-motion against a dramatic sky, colors saturated just beyond reality. The composition draws the eye inward, the mood aching and cinematic in equal measure.",
    "A striking visual that distills the song's emotional core — intimate framing, dusk-lit atmosphere, textures that feel both timeless and urgent. The image should feel like the first frame of a film you already know you'll love.",
  ],
};
