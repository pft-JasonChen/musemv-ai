/**
 * Video Shorts Agent — every string, asset and template the three demo flows
 * use. Ported from the YCA Launcher prototype handoff
 * (`YCA_AgentFlow_Handoff/HANDOFF.md`, 2026-10-27). Copy is VERBATIM — curly
 * quotes, emoji and ellipses included — because the handoff makes wording,
 * order and timing the part that must not drift; only the visuals are Muse's.
 *
 * Media lives in `public/assets/agent/` (copied whole from the handoff's
 * `source/media/`, picker cell art under `pk/`).
 */

export const media = (file: string) => `/assets/agent/${file}`;

/** The three runnable demos (handoff §0): F7 sub-skill, F8 Creator, F9 Marketer. */
/** Plus Dance Video (product owner, 2026-11-18), launched from its composer recipe. */
export type AgentFlowId = "ugc" | "pet" | "bag" | "dance";

/* ── Launcher ─────────────────────────────────────────────────────────────── */

/** Input-card skills (handoff §1.1; names from the product owner, 2026-11-18,
 *  when "UGC Review" became "UGC Talking Review"), in groups (Figma
 *  6096:93403, 2026-11-18): the row shows the group pills, and opening one
 *  shows only its skills until it is closed. Only UGC Talking Review does
 *  anything — the other eight are on screen as the planned catalogue and are
 *  deliberately inert. */
/*  TWO groups since 2026-12-03 (CEO, with Home layout A): the old three —
 *  Creative Clips · UGC Reviews · Product Ads — became AI Shorts' own Creator /
 *  Marketer split, the one its catalogue and Home's Quick Start row already
 *  use (with the same two names on its chips). Each label ends in "Shorts" so
 *  the pill says it is an AI Shorts category, sitting beside the Music Video
 *  and Song pills. UGC Reviews and Product Ads are both "for your product",
 *  so they merged into Marketing. `hint` is the prompt's placeholder while
 *  that group is open — it says what the group is for, at the moment of
 *  choosing. */
export const SHORTS_SKILL_GROUPS = [
  {
    id: "creator",
    label: "Creator Shorts",
    hint: "Turn your photo into a dance, sport or action scene…",
    skills: ["Dance Video", "Sport Video", "Action Video"],
  },
  {
    id: "marketing",
    label: "Marketing Shorts",
    hint: "Have a real person review your product, or make a polished ad for it…",
    skills: [
      "UGC Talking Review",
      "UGC Demo Video",
      "Unboxing Video",
      "Cinematic Brand Ad",
      "Product Demo & Solution Ad",
      "Product Showcase Ad",
    ],
  },
] as const;

export type ShortsSkillGroupId = (typeof SHORTS_SKILL_GROUPS)[number]["id"];

/**
 * The composer skill each catalogue card belongs to (product owner,
 * 2026-12-24): Home's Quick Start names its Marketing Shorts sub-tabs and its
 * skill cards' subtitles by these, the composer's own skill names. Where Made
 * with AI Shorts already gave a slug a skill (`COMMUNITY_SHORTS`), it is the
 * same one here. PLACEHOLDER grouping by what each card shows, until the real
 * catalogue tags its skills. Drama cards have no composer skill (it lists
 * Dance, Sport and Action only), so they are left out and keep their category.
 * `content.test.ts` checks every Marketer card has one.
 */
export const SKILL_OF: Partial<Record<string, ShortsSkillName>> = {
  // Creator — Dance and Action rails.
  ballet: "Dance Video",
  "group-dance": "Dance Video",
  breaking: "Dance Video",
  pawbeats: "Dance Video",
  "coastal-groove": "Dance Video",
  "fantasy-anime": "Action Video",
  "supernatural-action": "Action Video",
  "mystery-thriller": "Action Video",
  "battle-with-magic": "Action Video",
  "fall-into-abyss": "Action Video",
  // Marketing — someone talking to camera about it.
  "ugc-hand-gesture": "UGC Talking Review",
  "beauty-brian": "UGC Talking Review",
  "beauty-natalie": "UGC Talking Review",
  "electronics-steven": "UGC Talking Review",
  "fashion-trevor": "UGC Talking Review",
  "foodie-kevin": "UGC Talking Review",
  "foodie-amy": "UGC Talking Review",
  "foodie-kira": "UGC Talking Review",
  // Someone using or wearing it.
  "home-shopping-demo": "UGC Demo Video",
  "skin-renewal-effect": "UGC Demo Video",
  "fashion-erica": "UGC Demo Video",
  "fashion-kian": "UGC Demo Video",
  "fashion-ava": "UGC Demo Video",
  "fashion-lara": "UGC Demo Video",
  "themed-sale-unbox": "Unboxing Video",
  // Brand film: mood and scene over the product itself.
  "luxe-product-reveal": "Cinematic Brand Ad",
  "commercial-display": "Cinematic Brand Ad",
  "nature-bloom": "Cinematic Brand Ad",
  "woodland-swing": "Cinematic Brand Ad",
  // What it does.
  "product-feature-demo": "Product Demo & Solution Ad",
  "themed-sale-hightech": "Product Demo & Solution Ad",
  // The product on show.
  "product-detail-demo": "Product Showcase Ad",
  "product-demo-jewelry": "Product Showcase Ad",
  "close-up-demo": "Product Showcase Ad",
  "product-demo-car": "Product Showcase Ad",
  "product-demo-watch": "Product Showcase Ad",
  "themed-sale-display": "Product Showcase Ad",
};

/** Dance Video's recipe (YCA mockup, product owner 2026-11-18): "Create a
 *  stunning cinematic dance video featuring all the people from + Character
 *  performing Dance Style." The styles its Dance Style chip offers.
 *  PLACEHOLDER list — swap for the real catalogue when it exists. */
export const DANCE_STYLES = [
  "K-pop",
  "Hip-hop",
  "Ballet",
  "Breakdance",
  "Jazz",
  "Latin",
  "Contemporary",
  "Shuffle",
] as const;

export const SHORTS_PLACEHOLDER = "Describe the video you want to make";

export const DEMO_URL =
  "www.anthropologie.com/shop/femmue-dream-glow-revitalize-radiance-mask-set-of-6";

export const IMG = {
  sample: media("model-sample.jpg"),
  picked: media("model-picked.jpg"),
  product: media("product-bottle.jpg"),
  pet: media("Pet_diary.PNG"),
  bag: media("agent-f9-bag.png"),
};

/* ── Photo pickers (handoff §3.2) ─────────────────────────────────────────── */

/** Session-storage key that carries a typed AI Shorts prompt from the
 *  composer to `/agent?flow=prompt` (2026-10-30). Storage, not the URL: the
 *  prompt is free text of any length. Kept after reading, so a reload of the
 *  chat replays the same prompt. */
export const AGENT_PROMPT_KEY = "muse_agent_prompt";

export type PickerSheet = "recents" | "product";

/** `rows` × 3 slots of YCA's picker cut; slot (0,0) is YCA's camera tile and
 *  has no photo, so the photos start at (0,1). */
export const PICKER: Record<PickerSheet, { rows: number; cell: (r: number, c: number) => string }> =
  {
    recents: { rows: 5, cell: (r, c) => media(`pk/r${r}${c}.jpg`) },
    product: { rows: 4, cell: (r, c) => media(`pk/p${r}${c}.jpg`) },
  };

/** Hinted cell per demo (row, col). From the launcher every cell returns the
 *  flow's fixed photo; the hint just points at the one that matches it. */
export const PICK_CELL = {
  pet: [2, 1],
  bag: [1, 0],
  model: [2, 0],
  ugcProduct: [2, 2],
} as const satisfies Record<string, readonly [number, number]>;

/* ── Templates (handoff §1.3; YCA Creator / Marketer tabs) ────────────────── */

/* Card and category names were renamed for clarity by the product owner on
   2026-10-30 — they no longer match the YCA handoff word for word (e.g. its
   "Polished Bag" is "Handbag Showcase", "Beauty Brian" is "Brian · Beauty
   Host", "Foodie Lover" is "Food Review"). Slugs and media files keep YCA's
   names, so a new YCA drop still maps by slug. */

const LABEL: Record<string, string> = {
  ballet: "Ballet",
  breaking: "Breakdance",
  "group-dance": "Group Dance",
  "pet-diary": "Pet Diary",
  "outer-space-journey": "Outer Space Journey",
  "royal-court-drama": "Royal Court Drama",
  "storybook-friends": "Storybook Friends",
  "trapped-in-a-jar": "Trapped in a Jar",
  pawbeats: "Pawbeats",
  "coastal-groove": "Coastal Groove",
  "battle-with-magic": "Battle with Magic",
  "fall-into-abyss": "Fall into Abyss",
  "fantasy-anime": "Fantasy Anime",
  "supernatural-action": "Supernatural Action",
  "mystery-thriller": "Mystery Thriller",
  "product-detail-demo": "Handbag Showcase",
  "luxe-product-reveal": "Luxury Product Reveal",
  "product-demo-jewelry": "Jewelry Showcase",
  "close-up-demo": "Product Close-up",
  "product-demo-car": "Car Showcase",
  "product-feature-demo": "Feature Walkthrough",
  "ugc-hand-gesture": "Handheld Review",
  "home-shopping-demo": "At-home Demo",
  "skin-renewal-effect": "Skin Before & After",
  "product-demo-watch": "Watch Review",
  "beauty-brian": "Brian · Beauty Host",
  "beauty-natalie": "Natalie · Beauty Host",
  "electronics-steven": "Steven · Tech Host",
  "fashion-trevor": "Trevor · Fashion Host",
  "commercial-display": "Launch Key Visual",
  "nature-bloom": "Spring Bloom Scene",
  "woodland-swing": "Enchanted Forest Scene",
  "themed-sale-display": "Seasonal Sale Promo",
  "themed-sale-unbox": "Bundle Deal Promo",
  "themed-sale-hightech": "Tech Deal Promo",
  "fashion-erica": "Erica · Fashion Host",
  "fashion-kian": "Kian · Fashion Host",
  "fashion-ava": "Ava · Fashion Host",
  "fashion-lara": "Lara · Fashion Host",
  "foodie-kevin": "Kevin · Food Taster",
  "foodie-amy": "Amy · Food Taster",
  "foodie-kira": "Kira · Food Taster",
};

/** The Creator cards whose files are named differently from their slug. */
const FILE: Record<string, string> = {
  ballet: "Creator_dance_ballet",
  breaking: "Creator_dance_breaking",
  "group-dance": "Creator_dance_group",
  "pet-diary": "Creator_petdiary",
  "outer-space-journey": "Creator_outer-space",
  "royal-court-drama": "Creator_royal-court-drama",
  "fantasy-anime": "Creator_fantasy_anime",
  "supernatural-action": "Creator_supernatural_action",
  "mystery-thriller": "Creator_mystery_thrille",
};

export interface TemplateCard {
  slug: string;
  label: string;
  poster: string;
  video: string;
  /** Set on the one card per tab that starts a demo (handoff §1.3). */
  flow?: AgentFlowId;
}

/** One rail of 4:3 cards. YCA's mixed layouts (Chic Edit, Pet Companions,
 *  Text to Video Motion, Be the Director) were dropped and every rail uses the
 *  same landscape card (product owner, 2026-10-28). */
export interface TemplateSection {
  title: string;
  cards: TemplateCard[];
}

const FLOWS: Record<string, AgentFlowId> = { "pet-diary": "pet", "product-detail-demo": "bag" };

function card(slug: string, first: boolean): TemplateCard {
  const base = FILE[slug] ?? slug;
  return {
    slug,
    label: LABEL[slug] ?? slug,
    poster: media(`${base}.jpg`),
    video: media(`${base}.mp4`),
    flow: first ? FLOWS[slug] : undefined,
  };
}

/** YCA doubles every short rail so it reads as a long catalogue. */
const x2 = (a: string[]) => a.concat(a);
const rail = (title: string, slugs: string[]): TemplateSection => ({
  title,
  cards: x2(slugs).map((s, i) => card(s, i === 0)),
});

export const TEMPLATE_TABS: {
  id: "creator" | "marketer";
  label: string;
  rows: TemplateSection[];
}[] = [
  {
    id: "creator",
    label: "Creator",
    rows: [
      rail("Drama", [
        "pet-diary",
        "outer-space-journey",
        "royal-court-drama",
        "storybook-friends",
        "trapped-in-a-jar",
      ]),
      rail("Dance", ["ballet", "group-dance", "breaking", "pawbeats", "coastal-groove"]),
      rail("Action", [
        "fantasy-anime",
        "supernatural-action",
        "mystery-thriller",
        "battle-with-magic",
        "fall-into-abyss",
      ]),
    ],
  },
  {
    id: "marketer",
    label: "Marketer",
    rows: [
      rail("Luxury Ads", ["product-detail-demo", "luxe-product-reveal", "product-demo-jewelry"]),
      rail("Feature Demo", ["close-up-demo", "product-demo-car", "product-feature-demo"]),
      rail("User Testimonial", [
        "ugc-hand-gesture",
        "home-shopping-demo",
        "skin-renewal-effect",
        "product-demo-watch",
      ]),
      rail("KOL Seller", [
        "beauty-brian",
        "beauty-natalie",
        "electronics-steven",
        "fashion-trevor",
      ]),
      rail("Campaign", ["commercial-display", "nature-bloom", "woodland-swing"]),
      rail("Sale Event", ["themed-sale-display", "themed-sale-unbox", "themed-sale-hightech"]),
      rail("Fashion Host", ["fashion-erica", "fashion-kian", "fashion-ava", "fashion-lara"]),
      rail("Food Review", ["foodie-kevin", "foodie-amy", "foodie-kira"]),
    ],
  },
];

/** Home's first skill tab, "Hot" (product owner, 2026-10-30): recommended
 *  skills from both groups. PLACEHOLDER picks, not data — the two demo skills
 *  lead (and both start their demo here), then one popular skill per kind. */
export const HOT_SKILLS: TemplateSection = {
  title: "Hot",
  cards: x2([
    "pet-diary",
    "product-detail-demo",
    "ugc-hand-gesture",
    "ballet",
    "skin-renewal-effect",
    "beauty-natalie",
  ]).map((s, i) => card(s, i < 2)),
};

/** The notice a skill without a demo flow shows when "Use this Skill" is
 *  pressed — names the skills that do start one. Home's Quick Start row. */
export const NOT_IN_DEMO = `This skill is not part of the demo. Try ${Array.from(
  new Set(
    [HOT_SKILLS, ...TEMPLATE_TABS.flatMap((t) => t.rows)]
      .flatMap((c) => c.cards)
      .filter((c) => c.flow)
      .map((c) => c.label),
  ),
).join(" or ")}.`;

/* ── Made with AI Shorts (product owner, 2026-12-03) ──────────────────────────
   AI Shorts for Home's "Made with AI Shorts" rail, its See all page
   (`/explore/shorts`) and each Short's own page (`/watch/shorts?id=`) — brand
   and user work mixed, so the copy never says who made them. Each card's
   subtitle is the composer skill that made it (one of `SHORTS_SKILL_GROUPS`'
   nine). PLACEHOLDER: titles, creators, like counts and prompts are invented,
   and each item borrows a sample clip that fits its skill. */

export type ShortsSkillName = (typeof SHORTS_SKILL_GROUPS)[number]["skills"][number];
export type DanceStyle = (typeof DANCE_STYLES)[number];

export interface CommunityShort {
  id: string;
  title: string;
  creator: string;
  likes: number;
  badge: "NEW" | null;
  /** The composer skill it was made with (the card's subtitle until
   *  2026-12-24, when community cards switched to the creator). */
  type: ShortsSkillName;
  /** Its clip: `poster` / `video` (4:3). */
  skill: TemplateCard;
  /** What it was made from, for Recreate (`lib/agent/recreate`): the prompt
   *  goes into the composer for a skill with no recipe; Dance Video's recipe
   *  takes `danceStyle` instead. */
  prompt: string;
  danceStyle?: DanceStyle;
}

const short = (
  id: string,
  title: string,
  creator: string,
  likes: number,
  type: ShortsSkillName,
  clip: string,
  made: { prompt: string; danceStyle?: DanceStyle },
  badge: "NEW" | null = null,
): CommunityShort => ({
  id,
  title,
  creator,
  likes,
  badge,
  type,
  skill: card(clip, false),
  ...made,
});

export const COMMUNITY_SHORTS: CommunityShort[] = [
  short(
    "cs-rooftop",
    "Rooftop Cypher",
    "BboyKai",
    18400,
    "Dance Video",
    "breaking",
    {
      prompt: "A crew battles on a city rooftop at night, power moves under blue neon.",
      danceStyle: "Breakdance",
    },
    "NEW",
  ),
  short(
    "cs-handbag",
    "My Everyday Tote",
    "StyleByMia",
    15200,
    "Product Showcase Ad",
    "product-detail-demo",
    {
      prompt:
        "Show off my everyday leather tote in a bright, airy studio — close-ups of the stitching and the clasp.",
    },
  ),
  short("cs-glam", "5-Minute Glam", "GlamByNat", 13900, "UGC Talking Review", "beauty-natalie", {
    prompt: "A beauty creator reviews a five-minute glam routine, talking to camera at her vanity.",
  }),
  short(
    "cs-spirit-blade",
    "Spirit Blade Awakens",
    "InkStorm",
    12700,
    "Action Video",
    "fantasy-anime",
    { prompt: "An anime swordsman awakens a glowing spirit blade in a storm of cherry blossoms." },
  ),
  short(
    "cs-velvet",
    "Midnight Velvet",
    "LuxeLab",
    11300,
    "Cinematic Brand Ad",
    "luxe-product-reveal",
    { prompt: "A slow, moody reveal of a velvet perfume bottle under a single warm spotlight." },
    "NEW",
  ),
  short("cs-swan-lake", "Swan Lake at Dusk", "TutuTales", 9800, "Dance Video", "ballet", {
    prompt: "A dancer performs Swan Lake on a lakeside stage as the sun goes down.",
    danceStyle: "Ballet",
  }),
  short(
    "cs-glow",
    "Glow Serum, Day 7",
    "SkinDiaryJo",
    9100,
    "UGC Demo Video",
    "skin-renewal-effect",
    {
      prompt:
        "Day 7 with the glow serum: apply it, then show the before-and-after in natural light.",
    },
  ),
  short(
    "cs-unbox",
    "Holiday Bundle Unboxed",
    "BoxDay",
    8600,
    "Unboxing Video",
    "themed-sale-unbox",
    { prompt: "Unbox a holiday gift bundle on a cosy table, revealing each product one by one." },
  ),
  short(
    "cs-street-food",
    "Street Food Night",
    "HungryKev",
    7900,
    "UGC Talking Review",
    "foodie-kevin",
    { prompt: "A foodie reviews three night-market dishes, tasting each one on camera." },
  ),
  short("cs-surf", "Surf Pup", "SaltyPaws", 7400, "Sport Video", "surf-pup-glam", {
    prompt: "A dog surfs a sunny wave in slow motion, spray flying off the board.",
  }),
  short(
    "cs-spotless",
    "One Tap, Spotless",
    "CleanCo",
    6900,
    "Product Demo & Solution Ad",
    "product-feature-demo",
    { prompt: "Show how one tap of the cleaner wipes a messy counter spotless." },
  ),
  short(
    "cs-neon-chase",
    "Neon Alley Chase",
    "RiftRunner",
    6200,
    "Action Video",
    "supernatural-action",
    {
      prompt:
        "A chase through a rain-soaked neon alley with supernatural sparks and a wild camera.",
    },
  ),
  short(
    "cs-first-look",
    "Honest First Impressions",
    "RealTalkRay",
    5800,
    "UGC Talking Review",
    "ugc-hand-gesture",
    { prompt: "An honest first-impressions review of a new gadget, talking with his hands." },
  ),
  short(
    "cs-wrist",
    "Timeless on the Wrist",
    "HourHand",
    5100,
    "Product Showcase Ad",
    "product-demo-watch",
    { prompt: "A timeless watch turns on the wrist, light catching the dial in slow close-ups." },
  ),
  short("cs-pawbeats", "Corgi on the Beat", "BiscuitTheCorgi", 4700, "Dance Video", "pawbeats", {
    prompt: "A corgi grooves to a hip-hop beat in a living room, bouncing right on the drop.",
    danceStyle: "Hip-hop",
  }),
  short(
    "cs-kitchen",
    "Kitchen Gadget Test",
    "HomeHackHana",
    4200,
    "UGC Demo Video",
    "home-shopping-demo",
    { prompt: "Test a new kitchen gadget live: unpack it, use it, and show the result." },
  ),
  short("cs-bloom", "Spring in Bloom", "FloraStudio", 3600, "Cinematic Brand Ad", "nature-bloom", {
    prompt: "A spring campaign film — flowers opening in slow motion around the product.",
  }),
];

/** A Short by id; null for anything else (the page shows its not-found state). */
export function getCommunityShort(id: string | null): CommunityShort | null {
  return COMMUNITY_SHORTS.find((s) => s.id === id) ?? null;
}

/* ── /shorts catalogue copy ───────────────────────────────────────────────────
   PLACEHOLDER (product owner, 2026-10-29: "you write it for now, we replace it
   later") — NOT from the YCA handoff, unlike everything above. One line per
   category. Skills have no description: the card's sample clip shows what it
   makes (2026-10-30). */

export const CATEGORY_DESC: Record<string, string> = {
  Drama: "Turn one photo into a short story with a beginning, a twist and an ending.",
  Dance: "Put anyone on the dance floor — from classical to street moves.",
  Action: "High-energy scenes with bold effects, chases and cinematic camera work.",
  "Luxury Ads": "Slow, premium product reveals with rich light and texture.",
  "Feature Demo": "Show how your product works, one close-up at a time.",
  "User Testimonial": "Authentic, creator-style reviews that feel filmed at home.",
  "KOL Seller": "A virtual host presents your product like a live seller.",
  Campaign: "Brand moments built for a launch, a season or a slogan.",
  "Sale Event": "Countdown-ready promos for sales, drops and holidays.",
  "Fashion Host": "A styled presenter talks your look through, outfit by outfit.",
  "Food Review": "Mouth-watering food moments with a host who loves to eat.",
};

/** PLACEHOLDER history of AI Shorts runs — two finished demo runs. The /shorts
 *  "Recent" row and History's All / AI Shorts tabs both list them, and both
 *  reopen the run's Agent conversation (`/agent?flow=`). */
export const RECENT_SHORTS: {
  id: string;
  title: string;
  when: string;
  poster: string;
  flow: AgentFlowId;
}[] = [
  {
    id: "r-pet",
    title: "Pet Diary · First snow",
    when: "Yesterday",
    poster: media("Creator_petdiary.jpg"),
    flow: "pet",
  },
  {
    id: "r-bag",
    title: "Handbag Showcase · Luxury ad",
    when: "Oct 27",
    poster: media("product-detail-demo.jpg"),
    flow: "bag",
  },
];

/** PLACEHOLDER past AI Shorts chats for the phone header's Chats sheet
 *  (Figma 7247:34757). `flow` reopens a seeded run; the rest reopen as a
 *  free-prompt chat with the title as the prompt. */
export const SHORTS_CHATS: {
  id: string;
  title: string;
  group: "Today" | "Yesterday" | "Before";
  flow?: AgentFlowId;
}[] = [
  { id: "c-pet", title: "Pet Diary · First snow", group: "Today", flow: "pet" },
  { id: "c-bag", title: "Handbag Showcase · Luxury ad", group: "Today", flow: "bag" },
  { id: "c-serum", title: "Morning skincare routine with my serum", group: "Yesterday" },
  { id: "c-sneakers", title: "Unboxing my new running sneakers", group: "Yesterday" },
  { id: "c-cat", title: "My cat meets the robot vacuum", group: "Before" },
  { id: "c-food", title: "Night-market food tour in Taipei", group: "Before" },
  { id: "c-gym", title: "Gym outfit try-on for spring", group: "Before" },
];

/* ── Agent chat copy (handoff §3–§5) ──────────────────────────────────────── */

export const PRODUCT_NAME = "Firming Vegan Collagen Prep Serum";
export const PRODUCT_DESC =
  "Firming Vegan Collagen Prep Serum is a lightweight, fast-absorbing treatment that helps skin look firmer, smoother, and more supple. Powered by vegan collagen and hydrating ingredients, it replenishes moisture while improving the appearance of elasticity, texture, and fine lines. Suitable for daily use and all skin types.";
export const ASK_NAME =
  "What is the name of this product? The product name helps me write a better script.";
export const BAG_NAME = "Fawn Calf-Hair Top Handle Bag";

export const KEEP_EXPLORING = [
  "Change approach",
  "Make a 30s version",
  "Try another model",
] as const;

export const NEXT_REPLY: Record<(typeof KEEP_EXPLORING)[number], string> = {
  "Change approach":
    "Sure! Tell me what you’d like to change — the story, the style or the pacing — and I’ll take it in a new direction.",
  "Make a 30s version": "On it! I’ll extend this into a 30-second version with a few more shots.",
  "Try another model":
    "Sure! Send me the model photo you’d like to use, or I can generate a new one for you.",
};

export const DEMO_END = "Demo ends here. Tap Back.";

/** Muse prices the generation; YCA's credit gate / Buy page are not ported
 *  (product owner, 2026-10-28: "用 Muse 現有的那一套"). PLACEHOLDER until the
 *  Business Model names a Video Shorts price. */
export const COST_VIDEO_SHORT = 100;
