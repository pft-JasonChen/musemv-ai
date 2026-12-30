/**
 * Home's Generic Agent (home redesign PRD §4 / §4.1, 2026-12-29): it reads
 * what the user typed and hands the work to the MV Agent, the Shorts Agent or
 * AI Song through an "Assign to …" card.
 *
 * PROTOTYPE ONLY: the real Generic Agent is a model behind an API (DEP-1,
 * Wade); the PRD says so in "原型中的暫代內容" — the prototype decides with
 * keywords and word counts. Everything here is that stand-in, kept pure so it
 * can be unit-tested and swapped out in one place.
 */

export type AgentKind = "mv" | "shorts" | "song";

export const AGENT_NAME: Record<AgentKind, string> = {
  mv: "MV Agent",
  shorts: "Shorts Agent",
  song: "AI Song",
};

export const TYPE_NAME: Record<AgentKind, string> = {
  mv: "Music Video",
  shorts: "Short Video",
  song: "Song",
};

/** The three choices under an unclear reply (Figma 7193:77853). */
export const TYPE_OPTIONS: { kind: AgentKind; label: string }[] = [
  { kind: "mv", label: "Music video" },
  { kind: "shorts", label: "Short video" },
  { kind: "song", label: "Song" },
];

/** AG-5: what each agent can take, shown when the user asks for others. */
export const AGENT_FILES: Record<AgentKind, string> = {
  mv: "1 song (up to 4 min) and up to 5 photos",
  shorts: "Photos only",
  song: "Text only, no files",
};

export type Intent =
  | { type: "kind"; kind: AgentKind }
  | { type: "greeting" }
  | { type: "trip" }
  | { type: "unclear" };

const GREETING =
  /^\s*(hi|hello|hey|yo|hiya|good (morning|afternoon|evening)|你好|嗨|哈囉|安安)[\s!.,?~]*$/i;
const MV = /\b(music ?videos?|mvs?)\b|音樂影片|MV/i;
const SHORTS =
  /\b(shorts?|short videos?|clips?|reels?|tiktoks?|ads?|advert\w*|product|ugc|dance|promo\w*|unboxing)\b|短影音|短片|廣告/i;
const SONG = /\b(songs?|lyrics?|sing\w*|melod\w*|tracks?|tunes?|ballads?|raps?)\b|歌|歌詞/i;
const TRIP = /\b(trip|travel\w*|itinerar\w*|vacation|holiday|flight|hotel)\b|行程|旅遊|旅行/i;

/**
 * SUP-27: a named type wins outright, MV before Shorts before Song — "a music
 * video using my song" is an MV, not a song. A bare "video" is not enough to
 * pick between MV and Shorts, so it falls through to the three options.
 */
export function classify(text: string): Intent {
  if (GREETING.test(text)) return { type: "greeting" };
  if (MV.test(text)) return { type: "kind", kind: "mv" };
  if (SHORTS.test(text)) return { type: "kind", kind: "shorts" };
  if (SONG.test(text)) return { type: "kind", kind: "song" };
  if (TRIP.test(text)) return { type: "trip" };
  return { type: "unclear" };
}

/** §4.1's reply examples (Cyrus, 2026-12-28). */
export function unclearReply(intent: Intent): string {
  if (intent.type === "greeting")
    return "Hi! I don't chat or search the web, but I can hand your idea to the right agent. What would you like to make?";
  if (intent.type === "trip")
    return "I can't plan trips, but I can make a travel video or a music video for your trip. Pick one to get started:";
  return "I can't help with that here, since I don't chat or search the web. But I can turn your idea into a music video, a short video or a song:";
}

/** AI-3: one follow-up when the idea is too thin. The real wording comes from
 *  the Generic Agent (SUP-29); these follow the design's sample. */
export const FOLLOW_UP: Record<AgentKind, string> = {
  mv: "Sure! What should your music video be about?",
  shorts: "Sure! What's the short video about, and who is it for?",
  song: "Sure! What mood or theme should your song have?",
};

export const readyReply = (kind: AgentKind) =>
  `Got it. Ready to hand this to the ${AGENT_NAME[kind]}.`;

const FILLER =
  /\b(make|create|do|generate|build|produce|want|wanna|need|please|can|could|would|you|me|i|a|an|the|my|for|of|to|some|one|music|videos?|mvs?|shorts?|short|songs?|clips?|let'?s|help|just)\b/gi;

/** Words that say something about the idea itself, type words and filler
 *  removed: "Make a music video" has none, so it gets the follow-up. */
export function ideaWords(text: string): number {
  return text
    .replace(FILLER, " ")
    .split(/[\s,.!?;:]+/)
    .filter((w) => w.length > 1).length;
}

/** SUP-29: one meaningful phrase is enough; MV does not need a song (AI-4). */
export const hasIdea = (text: string) => ideaWords(text) >= 2;

// ── Files (§4.1's table, AG-3 … AG-5, AG-13) ──────────────────────────────

export type ChatFiles = {
  song: { title: string; durationSec: number; art: string } | null;
  images: string[];
};

export const NO_FILES: ChatFiles = { song: null, images: [] };

export const imageName = (i: number) => `Image ${i + 1}`;

/** The files `kind` cannot take, by name; empty means it can use all of them. */
export function unsupportedFiles(kind: AgentKind, files: ChatFiles): string[] {
  const out: string[] = [];
  if (files.song && kind !== "mv") out.push(files.song.title);
  const cap = kind === "mv" ? 5 : kind === "shorts" ? 4 : 0;
  files.images.forEach((_, i) => {
    if (i >= cap) out.push(imageName(i));
  });
  return out;
}

/** AG-3's question, singular or plural. */
export function filesQuestion(kind: AgentKind, names: string[]): string {
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const tail =
    names.length === 1
      ? "This file won't be carried to the next step."
      : "These files won't be carried to the next step.";
  return `Before I hand this to the ${AGENT_NAME[kind]}: it can't use ${list}. ${tail} Is that OK?`;
}

/** AG-5: the agents that can use every file. */
export const agentsForFiles = (files: ChatFiles): AgentKind[] =>
  (["mv", "shorts", "song"] as AgentKind[]).filter((k) => unsupportedFiles(k, files).length === 0);

// ── The card's settings (§4.1 "指派卡的設定和預設值") ──────────────────────

export const MV_MODELS = ["Seedance 2.0", "Seedance 2.5"] as const;
export const MV_RATIOS = ["16:9", "9:16"] as const;
export const MV_RESOLUTIONS = ["480p", "720p", "1080p", "1080p (Draft)", "4K"] as const;
export const MV_TYPES = ["Mix", "Storytelling", "Singing"] as const;
export const SHORTS_RATIOS = ["9:16", "16:9", "1:1", "4:3", "3:4"] as const;
export const SHORTS_RESOLUTIONS = ["480p", "720p", "1080p"] as const;
export const SHORTS_LENGTHS = ["10s", "15s", "20s", "25s", "30s"] as const;
export const SONG_MODES = ["Simple", "Custom"] as const;
export const SONG_VOCALS = ["With vocals", "Instrumental"] as const;

export type MvCardSettings = {
  model: (typeof MV_MODELS)[number];
  ratio: (typeof MV_RATIOS)[number];
  resolution: (typeof MV_RESOLUTIONS)[number];
  mvType: (typeof MV_TYPES)[number];
};
export type ShortsCardSettings = {
  ratio: (typeof SHORTS_RATIOS)[number];
  resolution: (typeof SHORTS_RESOLUTIONS)[number];
  length: (typeof SHORTS_LENGTHS)[number];
};
export type SongCardSettings = {
  mode: (typeof SONG_MODES)[number];
  vocals: (typeof SONG_VOCALS)[number];
};
export type CardSettings = {
  mv: MvCardSettings;
  shorts: ShortsCardSettings;
  song: SongCardSettings;
};

export const DEFAULT_SETTINGS: CardSettings = {
  mv: { model: "Seedance 2.0", ratio: "16:9", resolution: "720p", mvType: "Mix" },
  shorts: { ratio: "9:16", resolution: "720p", length: "15s" },
  song: { mode: "Simple", vocals: "With vocals" },
};

/** Seedance 2.5 has no 4K; a 4K pick falls back to 720p (§4.1). */
export function withMvModel(s: MvCardSettings, model: MvCardSettings["model"]): MvCardSettings {
  return {
    ...s,
    model,
    resolution: model === "Seedance 2.5" && s.resolution === "4K" ? "720p" : s.resolution,
  };
}

export const formatLength = (sec: number) => {
  const s = Math.min(Math.round(sec), 240);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** AG-6: the collapsed card's one line. */
export function cardSummary(kind: AgentKind, settings: CardSettings, files: ChatFiles): string {
  if (kind === "mv") {
    const s = settings.mv;
    return [
      TYPE_NAME.mv,
      s.model,
      s.ratio,
      s.resolution,
      ...(files.song ? [formatLength(files.song.durationSec)] : []),
      s.mvType,
    ].join(" · ");
  }
  if (kind === "shorts") {
    const s = settings.shorts;
    return [TYPE_NAME.shorts, s.ratio, s.resolution, s.length].join(" · ");
  }
  const s = settings.song;
  return [TYPE_NAME.song, s.mode, s.vocals].join(" · ");
}

/** SUP-11: the idea on the card is capped like every agent's input. */
export const MAX_IDEA = 2500;
