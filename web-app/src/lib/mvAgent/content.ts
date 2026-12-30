import { TEMPLATES } from "@/lib/mv/mock";

/**
 * MV Agent — the fixture content its demo run fills in. Copy and structure
 * follow the Figma drafts in Guideline_YCM (2026-12-21 … 12-29): "MV Agent —
 * Desktop, Tablet & Phone layouts" (6822:44401), "Panel tabs" (6849:45416)
 * and "Auto mode progress" (6942:56043). The backend is not built (DEP-2), so
 * every value here is a placeholder the run reveals step by step.
 */

export type StepId = "asset" | "story" | "storyboard" | "mv";

export const STEPS: { id: StepId; label: string }[] = [
  { id: "asset", label: "Asset" },
  { id: "story", label: "Story" },
  { id: "storyboard", label: "Storyboard" },
  { id: "mv", label: "MV" },
];

export interface VisualStyle {
  name: string;
  desc: string;
  thumb: string;
}

const cover = (name: string) => TEMPLATES.find((t) => t.name === name)?.cover ?? TEMPLATES[0].cover;

/** What Guide me offers when it asks for the look; the first is Auto's pick. */
export const VISUAL_STYLE_CHOICES: VisualStyle[] = [
  {
    name: "Cinematic",
    desc: "Moody neon light, film grain and slow camera moves.",
    thumb: cover("Neon Night"),
  },
  {
    name: "Dreamy pastel",
    desc: "Soft light, pastel colours and floating, gentle motion.",
    thumb: cover("Painted Serenity"),
  },
  {
    name: "Retro film",
    desc: "Warm 70s tones, light leaks and a handheld feel.",
    thumb: cover("Retro Heartbeat"),
  },
];

/** Asset › Scene: the places the story visits. */
export const ASSET_SCENES = [
  {
    name: "Neon City",
    desc: "Rain-soaked streets under pink and blue signs.",
    thumb: cover("Neon Night"),
  },
  { name: "Rooftop", desc: "The skyline turns pink at dusk.", thumb: cover("Golden Terrace") },
  {
    name: "Seaside road",
    desc: "Wind through the open window.",
    thumb: cover("Caught in the Blue"),
  },
  {
    name: "Highway tunnel",
    desc: "Lights streak across the windshield.",
    thumb: cover("Midnight Static"),
  },
];

export const STORY_CONCEPT = {
  title: "Neon Memories",
  text: "On a last drive through the city, she replays the night everything changed. Every light she passes holds a memory.",
};

export const STORY_OUTLINE =
  "She arrives alone on a quiet night and follows the places they used to share, each one tied to a memory. As the music lifts, the memories come alive around her and the city starts to move with her. Then the lights go out and she has to let go. At dawn she smiles and walks on.";

export interface Segment {
  time: string;
  /** The lyric line under this segment, or "Instrumental". */
  lyric: string;
  title: string;
  /** Timed Script's shot description. */
  shot: string;
  /** Storyboard card's one-liner. */
  desc: string;
  thumb: string;
}

const SHOT =
  "A wide establishing shot moves slowly through Neon City. She stands alone at the center of the frame as rain glistens on the street.";

export const SEGMENTS: Segment[] = [
  {
    time: "00:00.00 - 00:25.00",
    lyric: "Instrumental",
    title: "Neon City, night",
    shot: SHOT,
    desc: "Two friends drive past glowing signs.",
    thumb: cover("Neon Night"),
  },
  {
    time: "00:25.00 - 01:05.00",
    lyric: "Streetlights hum the words we never said",
    title: "Shopping street, night",
    shot: "The camera follows her past shop windows; their reflections replay old moments.",
    desc: "Shop windows replay old moments.",
    thumb: cover("The Streets"),
  },
  {
    time: "01:05.00 - 01:48.00",
    lyric: "Drive me back to the midnight glow",
    title: "Rooftop at dusk",
    shot: "A slow crane shot rises over the rooftop as the skyline turns pink behind her.",
    desc: "They watch the skyline turn pink.",
    thumb: cover("Golden Terrace"),
  },
  {
    time: "01:48.00 - 02:18.00",
    lyric: "Every mile still sounds like you",
    title: "Seaside road",
    shot: "Side-on tracking shot along the coast; her hair moves in the wind through the open window.",
    desc: "Wind through the open window.",
    thumb: cover("Caught in the Blue"),
  },
  {
    time: "02:18.00 - 02:45.00",
    lyric: "Hold on, the lights are fading out",
    title: "Highway tunnel",
    shot: "Inside the tunnel, light streaks race across the windshield as the beat drops.",
    desc: "Lights streak across the windshield.",
    thumb: cover("Midnight Static"),
  },
  {
    time: "02:45.00 - 03:24.00",
    lyric: "Instrumental",
    title: "Dawn, empty street",
    shot: "A still wide shot at dawn; she smiles and walks out of frame.",
    desc: "She smiles and walks on.",
    thumb: cover("Past to Present"),
  },
];

/** The finished MV (demo): a stage clip and its cover. */
export const MV_RESULT = {
  video: "/assets/videos/mv-preview/feature_intro_ai_mv_hybrid_480x640.mp4",
  poster: cover("One Light One Voice"),
};

/** Auto mode's checklist, in the order the run ticks it (Figma 6942:56044). */
export const AUTO_STEPS = [
  `Wrote the story concept: ${STORY_CONCEPT.title}`,
  "Wrote the story outline",
  "Picked the visual style: Cinematic",
  `Wrote the timed script: ${SEGMENTS.length} scenes`,
  "Set up the characters and scenes",
  `Created the storyboard: ${SEGMENTS.length} scenes`,
  `Made the video clips: ${SEGMENTS.length} clips`,
  "Put the MV together",
];

/** Landing › Recent: placeholder projects. `resume` reopens the room at that
 *  point of the demo run. */
export const RECENT_MV_PROJECTS: {
  id: string;
  title: string;
  meta: string;
  poster: string;
  resume: "done" | "storyboard";
}[] = [
  {
    id: "best-friends",
    title: "Best Friends Night Drive",
    meta: "Yesterday · Ready",
    poster: cover("Midnight Static"),
    resume: "done",
  },
  {
    id: "summer-sea",
    title: "Summer by the Sea",
    meta: "Dec 21 · Storyboard",
    poster: cover("Caught in the Blue"),
    resume: "storyboard",
  },
];

/** A past agent chat, as the phone header's Chats sheet lists it (Figma
 *  "AI Music Video — Chats", 7247:34757). `project` reopens a seeded run;
 *  otherwise the title is the prompt it reopens with. */
export type AgentChat = {
  id: string;
  title: string;
  group: "Today" | "Yesterday" | "Before";
  project?: string;
};

export const MV_CHATS: AgentChat[] = [
  {
    id: "c-best-friends",
    title: "Best Friends Night Drive",
    group: "Today",
    project: "best-friends",
  },
  { id: "c-neon", title: "Neon city music video for my new song", group: "Today" },
  { id: "c-summer", title: "Summer by the Sea", group: "Yesterday", project: "summer-sea" },
  { id: "c-retro", title: "Retro love story on the beach", group: "Yesterday" },
  { id: "c-anime", title: "Anime-style MV with a rock guitarist", group: "Before" },
  { id: "c-birthday", title: "Birthday party MV with my friends", group: "Before" },
  { id: "c-pastel", title: "Dreamy pastel video for an acoustic cover", group: "Before" },
];
