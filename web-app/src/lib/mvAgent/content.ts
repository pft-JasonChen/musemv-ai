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
/** Scene sheets: multi-angle sample images in `public/assets/images/scene/`
 *  (product owner's drop, 2026-12-31). */
const sceneImg = (n: number) => `/assets/images/scene/scene_${n}.jpg`;

export const ASSET_SCENES = [
  {
    name: "Rainy Streets",
    desc: "Wet asphalt and streetlights on a city night.",
    thumb: sceneImg(6),
  },
  {
    name: "Bedroom Studio",
    desc: "A guitar, a mic and late-afternoon sun.",
    thumb: sceneImg(8),
  },
  {
    name: "Empty Classroom",
    desc: "Rows of old desks in quiet morning light.",
    thumb: sceneImg(7),
  },
  {
    name: "Greenhouse Dinner",
    desc: "Candlelit tables under a glass roof.",
    thumb: sceneImg(2),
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

export const SEGMENTS: Segment[] = [
  {
    time: "00:00.00 - 00:25.00",
    lyric: "Instrumental",
    title: "Rainy Streets, night",
    shot: "A wide establishing shot drifts down the rainy streets. She stands alone at the center of the frame as the streetlights glisten on the wet asphalt.",
    desc: "She drives through the rain-soaked city.",
    thumb: cover("Neon Night"),
  },
  {
    time: "00:25.00 - 01:05.00",
    lyric: "Streetlights hum the words we never said",
    title: "Bedroom Studio",
    shot: "The camera pans across the bedroom studio, past the guitar and the old mic, where they wrote their first song in the late-afternoon sun.",
    desc: "The guitar and mic where it started.",
    thumb: cover("The Streets"),
  },
  {
    time: "01:05.00 - 01:48.00",
    lyric: "Drive me back to the midnight glow",
    title: "Empty Classroom",
    shot: "A slow dolly moves between rows of old desks in the empty classroom; morning light falls on the seat where they first met.",
    desc: "The desk where they first met.",
    thumb: cover("Golden Terrace"),
  },
  {
    time: "01:48.00 - 02:18.00",
    lyric: "Every mile still sounds like you",
    title: "Greenhouse Dinner",
    shot: "Under the glass roof of the greenhouse, the camera circles their candlelit table as the memory of their last dinner comes alive.",
    desc: "Their last dinner, by candlelight.",
    thumb: cover("Caught in the Blue"),
  },
  {
    time: "02:18.00 - 02:45.00",
    lyric: "Hold on, the lights are fading out",
    title: "Rainy Streets, lights out",
    shot: "Back on the rainy streets, the streetlights go out one by one as the beat drops.",
    desc: "The streetlights go out one by one.",
    thumb: cover("Midnight Static"),
  },
  {
    time: "02:45.00 - 03:24.00",
    lyric: "Instrumental",
    title: "Rainy Streets, dawn",
    shot: "A still wide shot at dawn as the rain stops; she smiles and walks out of frame.",
    desc: "The rain stops; she smiles and walks on.",
    thumb: cover("Past to Present"),
  },
];

/** One run of a scene's story: plain text, or an @mention of an Asset scene
 *  (`ASSET_SCENES[i]`) or a character (the run's `i`th character). */
export type StoryPart =
  | { t: "text"; v: string }
  | { t: "scene"; i: number }
  | { t: "char"; i: number };

const tx = (v: string): StoryPart => ({ t: "text", v });
const sc = (i: number): StoryPart => ({ t: "scene", i });
const ch = (i: number): StoryPart => ({ t: "char", i });

/** Edit Story's text for each storyboard scene, with the scenes and the lead
 *  character it shows as @mentions (Figma "Agent Editor/Story Editor"). */
export const SCENE_STORIES: StoryPart[][] = [
  [
    tx("A wide establishing shot drifts down "),
    sc(0),
    tx(" at night. "),
    ch(0),
    tx(" stands alone at the center of the frame as the streetlights glisten on the wet asphalt."),
  ],
  [
    tx("The camera pans across "),
    sc(1),
    tx(", past the guitar and the old mic, where "),
    ch(0),
    tx(" wrote their first song in the late-afternoon sun."),
  ],
  [
    tx("A slow dolly moves between rows of old desks in "),
    sc(2),
    tx(". Morning light falls on the seat where "),
    ch(0),
    tx(" first met them."),
  ],
  [
    tx("Under the glass roof of "),
    sc(3),
    tx(", the camera circles the candlelit table as "),
    ch(0),
    tx(" remembers their last dinner."),
  ],
  [
    tx("Back on "),
    sc(0),
    tx(", the streetlights go out one by one as the beat drops. "),
    ch(0),
    tx(" keeps walking."),
  ],
  [
    tx("A still wide shot of "),
    sc(0),
    tx(" at dawn as the rain stops. "),
    ch(0),
    tx(" smiles and walks out of frame."),
  ],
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
