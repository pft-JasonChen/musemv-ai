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

/**
 * Each Sample Song's genre, for Choose Song's genre tabs (product owner,
 * 2026-12-03). PLACEHOLDER picks from `GENRES`. Kept beside the songs rather
 * than on them: `Song` is `SongSchema` (C2 contract surface), and a genre on it
 * would be a wire change for a picker filter.
 */
export const SAMPLE_SONG_GENRE: Record<string, (typeof GENRES)[number]> = {
  s1: "Hip-Hop",
  s2: "Electronic",
  s3: "Country",
  s4: "Pop",
  s5: "Electronic",
  s6: "R&B",
  s7: "Classical",
};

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

/**
 * `/mv/room`'s "Sample Characters" row: a face to drop into a character slot, with
 * a name under it. The names are placeholders (the photos came without any) —
 * rename freely. To add one, drop `Sample_P<n>.jpg` next to the others and append here.
 */
export const SAMPLE_CHARACTERS: { name: string; url: string }[] = [
  "Emma",
  "Liam",
  "Zara",
  "Noah",
  "Yuki",
  "Kenji",
  "Marco",
  "Sofia",
].map((name, i) => ({
  name,
  url: `/assets/images/character-photos/samples/Sample_P${i + 1}.jpg`,
}));

export interface TemplateOption {
  id: string;
  name: string;
  cover: string;
  /** A short clip of the template; plays while its thumbnail is hovered. */
  video?: string;
  prompt: string;
}

/**
 * A template's prompt is written in the same seven sections every time (product
 * owner, 2026-11-27): Theme, Character Setting, Costume Design, Style, Scene and
 * Background, Camera Shot, Ending. Each template supplies the creative parts; the
 * face-identity rules and the base camera instruction are shared so they stay
 * consistent. Every prompt must fit the description box (`DESCRIPTION_MAX`) —
 * `templates.test.ts` holds that.
 */
const CHARACTER_CORE =
  "Keep the figure moving gracefully to the melody and never stop. Strictly keep the input character's face ID, face shape, skin color and overall look in every scene; the character stays the same, realistic and recognizable. Smooth, young, flawless skin with natural foundation, no moles, no spots, no wrinkles. Small face, tall model, half body view, elegant presence.";

interface PromptSpec {
  /** Setting → Inciting Incident & Motive → Development & Climax → Resolution & Meaning. */
  theme: string;
  /** Added after the shared character rules (performance, or the art style the face is drawn in). */
  character: string;
  costume: string;
  style: string;
  scene: string;
  /** Added after the shared "smooth and natural" camera instruction. */
  camera: string;
  /** The closing image; every ending is a zoom out. */
  ending: string;
}

function buildPrompt(p: PromptSpec): string {
  return [
    `Theme:\n${p.theme}`,
    `Character Setting:\n${CHARACTER_CORE} ${p.character}`,
    `Costume Design:\n${p.costume}`,
    `Style:\n${p.style}`,
    `Scene and Background (no logo, no brand):\n${p.scene}`,
    `Camera Shot: Ensure smooth and natural background camera movement. ${p.camera}`,
    `Ending:\n${p.ending}`,
  ].join("\n\n");
}

/**
 * Sample reference images for `/mv/room`'s "Visual Style" row (product owner,
 * 2026-11-30): `public/assets/images/visual-style/vs_<name>.jpg`, 4:3. The names are
 * drafts — "Hologram Stage" labels the file that came as `vs_Rectangle.jpg`.
 */
export const VISUAL_STYLES: { name: string; url: string }[] = [
  ["Arena Lights", "Arena Lights"],
  ["Celestial Bloom", "Celestial Bloom"],
  ["Concrete Pulse", "Concrete Pulse"],
  ["Dust & Chrome", "Dust & Chrome"],
  ["Gilded Baroque", "Gilded Baroque"],
  ["Golden Hour Anthem", "Golden Hour Anthem"],
  ["Monochrome Noir", "Monochrome Noir"],
  ["Neon Mirage", "Neon Mirage"],
  ["Hologram Stage", "Rectangle"],
  ["Sakura Anime Dream", "Sakura Anime Dream"],
  ["Super 8 Nostalgia", "Super 8 Nostalgia"],
  ["Vaporwave Static", "Vaporwave Static"],
].map(([name, file]) => ({
  name,
  url: encodeURI(`/assets/images/visual-style/vs_${file}.jpg`),
}));

/** The templates (product owner, 2026-11-30): each is a cover and a 10s clip in
 *  `public/assets/videos/mv_template/<file>.jpg|.mp4`. The clip plays when the thumbnail
 *  is hovered. `file` is the base name of the pair; `name` defaults to it. */
const TEMPLATE_DIR = "/assets/videos/mv_template";

interface TemplateDef {
  file: string;
  name?: string;
  spec: PromptSpec;
}

const TEMPLATE_DEFS: TemplateDef[] = [
  {
    file: "Caught in the Blue",
    spec: {
      theme:
        "A carefree summer day by the sea. Setting: a sunlit beach with rolling turquoise waves. Inciting Incident & Motive: the character arrives smiling, wanting to leave every worry behind. Development & Climax: she dances along the waterline as the chorus lifts and the waves crash with the beat. Resolution & Meaning: with arms open to the horizon, she lets the day wash over her, free and happy.",
      character: "Radiant, joyful expression with light, dancing movement.",
      costume:
        "A blue-and-white floral sundress with tie straps, small gold hoop earrings, loose wavy hair and natural rosy makeup.",
      style:
        "Bright summer cinematography: crisp blue skies and turquoise water, golden sunlight, soft sea haze, natural skin tones, a fresh and breezy mood.",
      scene:
        "A wide sandy beach, foamy waves rolling in, glittering sunlight on the water, a clear horizon and footprints in wet sand.",
      camera: "Gentle tracking along the shoreline and soft push-ins on the face.",
      ending: "Sun glitter fills the frame. Ending is zoom out over the open sea.",
    },
  },
  {
    file: "Cheer for you",
    name: "Cheer for You",
    spec: {
      theme:
        "A dazzling pop concert built around one song of encouragement. Setting: a grand arena stage ringed with giant crystals and a glowing screen. Inciting Incident & Motive: the character steps into the spotlight to sing for fans who have waited all night. Development & Climax: lasers, haze and crystal light bloom as the chorus lands and the crowd cheers along. Resolution & Meaning: he ends with a smile, promising the audience he will always cheer for them.",
      character: "Charismatic idol performance with sharp, confident choreography.",
      costume:
        "A silver sequined sheer top, bright white tailored trousers, white sneakers, a clean styled hairstyle and a small wireless headset.",
      style:
        "Polished K-pop concert cinematography: cool blue and violet lighting, sparkling crystals, volumetric beams, crisp stage reflections and a glamorous, high-energy mood.",
      scene:
        "A huge stage with a mirror-bright floor, tall quartz-like crystal formations, a giant LED screen showing glacier peaks, truss lights and rolling stage fog.",
      camera: "Wide crane reveals of the stage with quick push-ins to close-ups.",
      ending: "Confetti and light beams sweep the arena. Ending is zoom out to the whole stage.",
    },
  },
  {
    file: "Crisp and Gold",
    spec: {
      theme:
        "A bold pop-art adventure across a golden alien landscape. Setting: a surreal desert of sculpted honey-gold dunes and crystal outcrops under a huge sun. Inciting Incident & Motive: the character sets out on foot, curious about what lies past the curved cliffs. Development & Climax: she strides through shifting rock arches as the beat builds and the sky glows brighter. Resolution & Meaning: at the ridge she stops, confident that she has found a world of her own.",
      character: "Confident, striding movement with a determined, cool attitude.",
      costume:
        "A golden bomber jacket with dark trim over a black top, orange cargo pants with utility straps, chunky yellow-and-grey sneakers, a layered chain necklace and long flowing blonde hair.",
      style:
        "Graphic comic-book illustration: bold black ink outlines, halftone dots, a saturated orange, mustard and gold palette, flat shading with dramatic shadows, a stylized pop-art mood.",
      scene:
        "Giant porous gold rock arches, crystal clusters, distant spires, a large pale sun and billowing clouds over a cracked white desert floor.",
      camera: "Smooth side-tracking shots with graphic, poster-like framing.",
      ending:
        "The sun blazes behind the character's silhouette. Ending is zoom out over the golden landscape.",
    },
  },
  {
    file: "Dressing For You",
    spec: {
      theme:
        "A glamorous fashion fantasy in a pink walk-in wardrobe. Setting: a luxurious dressing room with floor-to-ceiling windows over a city skyline. Inciting Incident & Motive: the character chooses an outfit, wanting to look perfect for someone special. Development & Climax: racks of sequined gowns shimmer as she tries looks to the beat, twirling in front of the windows. Resolution & Meaning: she settles on her favorite dress and walks out radiant.",
      character: "Playful, glamorous and flirty, with graceful, posed movement.",
      costume:
        "A fitted rose-pink sequined long-sleeve dress, layered pearl and gold necklaces, long wavy blonde hair with pink highlights, glossy pink makeup.",
      style:
        "Luxury fashion-film look: a soft pink and champagne palette, glittering highlights, bright airy window light, glossy surfaces and a dreamy, feminine mood.",
      scene:
        "A huge pink dressing room with racks of sparkling gowns, a crystal chandelier, tall sheer curtains, gold hanging rails and a bright city skyline outside.",
      camera: "Smooth glides along the clothing racks and elegant orbits around the character.",
      ending: "Sequins sparkle in the window light. Ending is zoom out across the whole wardrobe.",
    },
  },
  {
    file: "Echoes in Glass",
    spec: {
      theme:
        "An intimate confession in a cold, modern space. Setting: a bare concrete room lit by a single vertical blue light. Inciting Incident & Motive: the character looks straight into the camera, ready to say what she has held back. Development & Climax: the song rises as reflections and light shift across her face, her expression moving from doubt to resolve. Resolution & Meaning: she finishes in calm silence, finally at peace with what she said.",
      character: "Direct, emotional close-up performance with subtle expression changes.",
      costume:
        "A black fine-knit turtleneck, small silver hoop earrings and loose, natural blonde waves.",
      style:
        "Minimal cinematic realism: cool blue and grey tones, soft diffused window light, a thin neon accent, shallow depth of field, intimate and introspective.",
      scene:
        "A sparse concrete interior with clean angles, a tall blue light strip, a doorway in soft shadow and glass surfaces catching faint reflections.",
      camera: "Slow push-in on the face with gentle focus shifts.",
      ending:
        "The blue light fades to soft grey. Ending is zoom out from her face into the empty room.",
    },
  },
  {
    file: "Echoes in the Crypt",
    spec: {
      theme:
        "A gothic tragedy whispered in an abandoned cathedral. Setting: a candlelit crypt of stone arches, with shafts of pale light and scattered rose petals. Inciting Incident & Motive: the character returns to the statue of someone he lost, carrying roses. Development & Climax: as the music swells, light cracks through the windows and the stone figure seems to listen. Resolution & Meaning: he lays down the roses and walks into the light, mourning turned to acceptance.",
      character: "Brooding, tragic expression with slow, deliberate movement.",
      costume:
        "A black embroidered velvet coat with silver filigree, a white lace collar, tousled dark hair and a bouquet of deep-red roses.",
      style:
        "Dark gothic cinematography: deep shadows, cold blue-grey haze, warm candle highlights, volumetric light beams, rich textures and a solemn, romantic mood.",
      scene:
        "A vaulted stone cathedral, a cracked marble angel statue, wet flagstones strewn with red petals, tall stained-glass windows and clusters of candles.",
      camera: "Slow dolly moves between the character and the statue with drifting light.",
      ending:
        "A last beam of light touches the statue. Ending is zoom out through the cathedral nave.",
    },
  },
  {
    file: "Floral Dining Car",
    spec: {
      theme:
        "A romantic journey on a vintage luxury train. Setting: polished wooden carriages at golden hour with fields passing outside. Inciting Incident & Motive: the character walks through the train, searching for the companion she has been writing to. Development & Climax: sunlight pours through the windows as she passes carriage after carriage and the melody opens up. Resolution & Meaning: she reaches the dining car and smiles, certain the journey was worth it.",
      character: "Graceful, poised walking with a warm, quietly confident expression.",
      costume:
        "A cream satin shirt-dress with balloon sleeves and a tied sash, a delicate gold pendant necklace and soft, loose blonde waves.",
      style:
        "Warm vintage-film cinematography: honeyed golden-hour light, rich mahogany tones, soft glow, gentle film grain and a romantic, nostalgic mood.",
      scene:
        "A wood-paneled train corridor with brass handles, large windows over sunlit fields, a dining car with floral tablecloths and small table lamps.",
      camera: "Smooth backward tracking in front of the character along the corridor.",
      ending: "Golden light fills the carriage. Ending is zoom out down the long corridor.",
    },
  },
  {
    file: "Golden Terrace",
    spec: {
      theme:
        "A heartfelt open-air performance at sunset. Setting: a stone terrace with a balustrade, framed by tall trees and low golden light. Inciting Incident & Motive: the character steps to a lone microphone to sing a song she has never shared. Development & Climax: sunlight streams through the leaves in rainbow flares as her voice grows stronger. Resolution & Meaning: she closes her eyes on the last note, feeling truly heard.",
      character: "Emotional live singing, eyes often closed, hands holding the microphone.",
      costume:
        "A white off-the-shoulder chiffon mini dress with sheer sleeves, small gold earrings and long straight dark hair.",
      style:
        "Warm golden-hour concert-in-nature look: backlit haze, soft lens flares, glowing leaves, gentle contrast and an intimate, hopeful mood.",
      scene:
        "A sunlit stone terrace with a carved balustrade, a microphone stand, tall green trees, dappled shadows and rays of light across the paving.",
      camera: "Slow push-ins and gentle circular moves around the singer.",
      ending: "Light rays shimmer across the terrace. Ending is zoom out over the garden.",
    },
  },
  {
    file: "J-Pop Idol",
    spec: {
      theme:
        "A sparkling J-pop idol debut on a pastel stage. Setting: a dreamy holographic stage with rainbow light panels and floating crystals. Inciting Incident & Motive: the character steps forward for her first song, nervous and bright-eyed. Development & Climax: rainbow lights sweep the stage as she dances and the chorus pops. Resolution & Meaning: she waves to the crowd with a big smile, a star in the making.",
      character: "Cute, polished idol expression with light, synchronized choreography.",
      costume:
        "A silver holographic one-shoulder outfit studded with rhinestones, a crystal choker and a short pastel rainbow-dyed bob with bangs.",
      style:
        "Kawaii pop-idol aesthetic: pastel lavender, pink and mint, holographic rainbow glints, soft glow, sparkles, crisp bright lighting and a dreamy, cheerful mood.",
      scene:
        "A round pastel stage with rainbow prism panels, floating crystals, tall light towers, soft fog and sparkling confetti.",
      camera: "Bouncy, smooth push-ins and sweeping arcs around the stage.",
      ending: "Rainbow light bursts across the stage. Ending is zoom out to the full pastel set.",
    },
  },
  {
    file: "Midnight Static",
    spec: {
      theme:
        "A lonely night walk through a rain-soaked old city. Setting: narrow cobblestone alleys lit by sparse street lamps. Inciting Incident & Motive: the character leaves a place she can no longer stay in, a radio hiss still in her head. Development & Climax: she moves through reflections and shadows as the music builds and the static fades into melody. Resolution & Meaning: she steps into the light of the last lamp, ready to begin again.",
      character: "Quiet, determined walking with a distant, thoughtful gaze.",
      costume:
        "A belted trench coat over a plain dark top, a thin silver chain necklace, small earrings and loose, tousled wavy hair.",
      style:
        "Black-and-white film noir: high-contrast monochrome, deep shadows, glowing lamp halos, wet reflections, fine film grain and a melancholic, cinematic mood.",
      scene:
        "A narrow stone alley with old brick walls, iron wall lamps, glistening wet cobblestones, a distant street and drifting mist.",
      camera: "Slow backward tracking close to her face, with soft focus on the lamps.",
      ending: "The lamplight glows through the rain. Ending is zoom out down the empty alley.",
    },
  },
  {
    file: "Neon Night",
    spec: {
      theme:
        "A street-culture anthem under neon lights. Setting: a graffiti-covered alley glowing pink, green and blue after dark. Inciting Incident & Motive: the character walks in to claim the alley as his stage, a crew lurking in the shadows. Development & Climax: neon murals pulse with the beat as he raps and moves, the hooded figures swaying behind him. Resolution & Meaning: he finishes the verse with a nod, the whole alley his.",
      character: "Bold, intense street swagger with sharp, rhythmic movement.",
      costume:
        "A glossy lime-green track jacket with black piping, a thick silver chain necklace, a small stud earring and short twisted hair.",
      style:
        "Neon street cinematography: vivid magenta, cyan and acid-green lights, glossy reflections, shallow depth of field, grainy night texture and an edgy, energetic mood.",
      scene:
        "A narrow back alley covered in colorful graffiti murals, neon tube signs, hooded silhouettes, wet pavement and glowing windows.",
      camera: "Close, low-angle tracking shots and quick but smooth push-ins.",
      ending: "The neon murals flash to the beat. Ending is zoom out down the alley.",
    },
  },
  {
    file: "No Air",
    spec: {
      theme:
        "A haunting dream of a flooded mansion. Setting: a drowned corridor of peeling blue walls and old wooden doors, a chandelier floating overhead. Inciting Incident & Motive: the character walks in holding a single flame she must keep alive. Development & Climax: water rises and fabric drifts around her as the music swells, door after door opening on darkness. Resolution & Meaning: the flame holds, and she breathes out, no longer afraid.",
      character: "Haunted, breathless expression with slow, floating movement.",
      costume:
        "A deep navy sweetheart-neckline gown with layers of drifting tulle, a delicate pendant necklace and long blonde hair floating around her.",
      style:
        "Dark fantasy cinematography: deep teal and midnight blue, a warm flame highlight, underwater haze, floating particles, moody low-key lighting and a dreamlike atmosphere.",
      scene:
        "A flooded Victorian hallway with peeling wallpaper, tall wooden doors, a chandelier with candles above, a shimmering water surface and glowing dust.",
      camera: "Slow floating moves that drift like underwater.",
      ending: "The flame glows in the dark water. Ending is zoom out down the corridor.",
    },
  },
  {
    file: "One Light One Voice",
    spec: {
      theme:
        "A solo acoustic song to a sea of lights. Setting: a dark concert hall filled with thousands of glowing phone lights. Inciting Incident & Motive: the character sits alone with her guitar, ready to sing a song for everyone listening. Development & Climax: the first verse is a whisper, then the lights sway as the crowd joins in the chorus. Resolution & Meaning: with one light and one voice, she brings the hall together.",
      character: "Heartfelt, raw singing while playing the guitar, eyes often closed.",
      costume:
        "A black fine-knit turtleneck, a thin gold choker necklace, small hoop earrings, long loose blonde waves and a steel-string acoustic guitar.",
      style:
        "Warm intimate concert cinematography: golden spotlight, thousands of soft bokeh lights, deep blacks, gentle haze and an emotional, heartfelt mood.",
      scene:
        "A dark arena with a single spotlight, a wooden stool, an acoustic guitar and a crowd glowing with small lights.",
      camera:
        "Slow push-ins from the stage to a close-up, with soft rack focus on the crowd lights.",
      ending: "The crowd's lights sway together. Ending is zoom out over the glowing hall.",
    },
  },
  {
    file: "Painted Serenity",
    spec: {
      theme:
        "A gentle harvest day painted in warm light. Setting: a sunlit apple orchard in early autumn. Inciting Incident & Motive: a young woman helps an old farmer gather the last apples of the season. Development & Climax: they trade stories under the branches as the melody flows and golden light deepens. Resolution & Meaning: she lifts a perfect apple and smiles, grateful for the quiet, simple moment.",
      character: "Warm, gentle and content, with unhurried, natural movement.",
      costume:
        "A cream peasant blouse with a rust-and-sage skirt, a hand-knitted mustard shawl and long flowing blonde hair; the old farmer wears a green vest, a rolled-sleeve shirt and suspenders.",
      style:
        "Classical oil-painting look: soft brushstrokes, a warm autumn palette of reds, golds and greens, glowing sunlight, painterly texture and a peaceful, nostalgic mood.",
      scene:
        "An orchard of heavy red apple trees, a wooden ladder, a woven basket of apples, a grassy path and warm light through the leaves.",
      camera: "Slow, gentle pans between the two figures with soft drifts.",
      ending: "Golden light fills the orchard. Ending is zoom out across the trees.",
    },
  },
  {
    file: "Past to Present",
    spec: {
      theme:
        "A young artist's story from bedroom to stage. Setting: a small bedroom walled in graffiti, captured through a fisheye lens. Inciting Incident & Motive: the character starts recording a song in his room, dreaming of something bigger. Development & Climax: the room fills with energy as he raps toward the lens, the walls seeming to move with the beat. Resolution & Meaning: he grins at the camera, sure that where he started is where it all begins.",
      character:
        "Energetic, charismatic rapper performing straight to camera with big expressions.",
      costume:
        "A plain white oversized tee, a gold chain with a green gemstone pendant, short curly hair and casual hand gestures.",
      style:
        "Raw social-video aesthetic: fisheye wide lens, warm indoor lamp light, saturated graffiti colors, slight handheld energy, authentic and playful.",
      scene:
        "A small bedroom with a made bed, a desk with a monitor and lamp, white walls covered in bold graffiti lettering and a wooden door.",
      camera: "Close fisheye framing with smooth, slightly bouncy moves toward the lens.",
      ending:
        "He leans into the lens with a grin. Ending is zoom out to show the whole graffiti room.",
    },
  },
  {
    file: "Pink Shine",
    spec: {
      theme:
        "A futuristic party inside a giant boombox. Setting: a neon-lit stage of glowing grid floors and chrome speakers above a purple city skyline. Inciting Incident & Motive: the character strides out to turn the volume all the way up. Development & Climax: the speakers pulse pink as she dances and the grid lights race with the beat. Resolution & Meaning: she poses at the center, queen of the retro-future dance floor.",
      character: "Bubbly, confident dancing with playful attitude.",
      costume:
        "A holographic lilac cropped jacket with a heart patch, matching metallic cargo trousers, a white crop top, layered silver necklaces and blonde twin braids.",
      style:
        "Retro-futuristic synthwave look: glossy chrome, pastel lilac and hot pink, cyan neon grid lines, bright glow, reflective floors and a playful, glossy mood.",
      scene:
        "A circular stage inside a huge chrome boombox with pink-lit speaker cones, a glowing neon grid floor and a skyline of towers at dusk.",
      camera: "Rhythmic push-ins and sweeping arcs that follow the beat.",
      ending: "The speakers flash pink in time. Ending is zoom out through the boombox arch.",
    },
  },
  {
    file: "Reach for the Stars",
    spec: {
      theme:
        "A dreamer's night in the city. Setting: a rain-slicked brick alley under glowing street lamps. Inciting Incident & Motive: the character leaves a late shift, determined to chase something bigger. Development & Climax: lights flicker on one by one as the song builds, and he walks taller with every step. Resolution & Meaning: at the alley's end he looks up past the skyline, ready to reach for the stars.",
      character: "Determined, quietly confident gaze with steady, rising energy.",
      costume:
        "A retro blue windbreaker with orange geometric panels, a dark grey tee, layered silver chains with a round pendant and short curly blonde hair.",
      style:
        "Moody urban night cinematography: deep blue shadows, warm sodium lamp glow, wet reflections, shallow depth of field and a hopeful, cinematic mood.",
      scene:
        "A narrow brick alley with fire escapes, graffiti on the walls, dumpsters, puddles reflecting amber lamps and tall lit towers in the distance.",
      camera: "Slow backward tracking in front of the character and a gentle tilt up at the end.",
      ending: "The city lights glow above. Ending is zoom out down the alley.",
    },
  },
  {
    file: "Retro Heartbeat",
    spec: {
      theme:
        "A cute pixel-art romance inside a retro computer lab. Setting: a pastel lab of glowing heart-screen monitors and checkered pixel floors. Inciting Incident & Motive: the character logs on and finds a message from someone special. Development & Climax: hearts pop up on every screen as she dances and the beat quickens. Resolution & Meaning: the screens form one big heart, and she smiles, her feelings finally sent.",
      character:
        "Rendered as a cheerful anime character with bouncy dance moves, while keeping the face ID recognizable.",
      costume:
        "A sailor-style school uniform with a red ribbon, a pink cardigan, a navy pleated skirt, white socks, brown loafers and long blonde hair.",
      style:
        "Retro anime and pixel-art aesthetic: a pastel pink and blue palette, 8-bit hearts, bright flat lighting, glossy reflections and a sweet, playful mood.",
      scene:
        "A long computer lab with rows of monitors showing pixel hearts, pink chairs, a giant pixel heart on the wall and a floor of pastel pixel tiles.",
      camera: "Smooth symmetrical push-ins down the aisle between the desks.",
      ending: "Pixel hearts burst on every screen. Ending is zoom out to show the whole lab.",
    },
  },
  {
    file: "Shanghai Velvet",
    spec: {
      theme:
        "A nostalgic 1930s-40s Shanghai romance unfolds like a vintage film reel. Setting: a rain-slicked old city at dusk beside glowing theater marquees. Inciting Incident & Motive: a woman in an ornate qipao waits by a lace-curtained window with a cigarette holder, as someone arrives with a leather suitcase. Development & Climax: their paths cross beneath a grand cinema marquee, fur stoles swaying as they pass a red telephone booth. Resolution & Meaning: the couple reunites in a jewel-toned parlor lit by candlelight, resolving into quiet elegance and unspoken devotion.",
      character: "Elegant, composed and nostalgic, moving with slow, graceful poise.",
      costume:
        "Fitted qipao/cheongsam dresses in silk brocade with floral or star patterns, mandarin collars, frog-button closures, paired with fur stoles or feathered wraps. Vintage tailored double-breasted suits with checked wool, patterned neckties for menswear looks. Accessories include pearl necklaces, jade bangles, gemstone rings, and finger-wave hairstyles with ornate hairpins.",
      style:
        "Cinematic vintage film photography evoking 1930s-1940s Shanghai glamour and film-noir romance. Warm amber and jewel-toned color grading, moody low-key lighting with dramatic shadows, soft film grain, nostalgic yet luxurious atmosphere.",
      scene:
        "Weathered wooden doorways, glowing vintage theater marquees, antique parlors with beaded curtains, candelabras and leather armchairs, lace-curtained windows, cobblestone streets lit by lamp posts, and a red phone booth on a quiet old-town corner.",
      camera: "Slow, elegant dolly moves with soft focus on the lamplight.",
      ending: "Candlelight glows over the quiet parlor. Ending is zoom out.",
    },
  },
  {
    file: "Silken Vows",
    spec: {
      theme:
        "A solemn gothic wedding song sung by candlelight. Setting: a vaulted hall of candles and velvet drapes, guests seated in the dim aisles. Inciting Incident & Motive: the character steps up to sing the vows she wrote herself. Development & Climax: candle flames rise as her voice fills the hall and the guests lean in. Resolution & Meaning: hand over her heart, she finishes with a radiant smile, her promise sealed in song.",
      character: "Heartfelt, uplifting singing with a hand over her heart and a radiant smile.",
      costume:
        "A black velvet high-neck gown with a lace collar and lace cuffs, puffed shoulders, a braided updo with loose strands and a subtle dark lip.",
      style:
        "Gothic romance cinematography: deep black and burgundy, warm candle bokeh, soft haze, rich velvet texture and a solemn yet hopeful mood.",
      scene:
        "A cathedral-like hall with tall arches, hanging chandeliers, rows of candles, dark red velvet curtains and seated guests in formal black.",
      camera: "Slow dolly-in down the aisle with gentle focus shifts to candle glow.",
      ending: "The candles glow warm. Ending is zoom out down the long aisle.",
    },
  },
  {
    file: "Sweet Halloween",
    spec: {
      theme:
        "A cozy felt-and-yarn Halloween village. Setting: a pastel handmade town of woolly lavender houses, glowing jack-o'-lanterns and hanging ghosts. Inciting Incident & Motive: the character in a little witch hat wanders in on Halloween night, delighted by everything. Development & Climax: pumpkins flicker on one by one and tiny bats flutter as the music skips along. Resolution & Meaning: she reaches the giant pumpkin in the square and twirls, the whole village alive for her.",
      character: "Playful, wide-eyed wonder with light, twirling movement.",
      costume:
        "A lavender off-the-shoulder tulle dress with a corset-style back and a bow, a small purple witch hat, flowing blonde hair and tiny star hair clips.",
      style:
        "Handmade felt and knitted-wool stop-motion look: pastel lavender, cream and orange, soft fuzzy textures, warm glowing pumpkins and a sweet, whimsical mood.",
      scene:
        "A miniature village of felted lavender houses with lit windows, a giant cream wool pumpkin on a stone plinth, jack-o'-lanterns, black cats, and ghosts and bats hanging from star-dotted strings.",
      camera: "Gentle, floating miniature-style moves with tilt-shift depth.",
      ending: "The pumpkins glow warmly. Ending is zoom out over the little village.",
    },
  },
  {
    file: "The Streets",
    spec: {
      theme:
        "An ordinary evening that turns into a turning point. Setting: a city sidewalk at dusk outside a lit storefront, commuters flowing past. Inciting Incident & Motive: the character walks home with an iced coffee, lost in thought about a decision she must make. Development & Climax: the crowd moves around her in slow rhythm as the song builds and she makes up her mind. Resolution & Meaning: she lifts her head and walks on with new clarity.",
      character: "Thoughtful, natural walking that gradually turns confident.",
      costume:
        "A light-wash denim jacket over a white tee, matching loose jeans, a brown leather crossbody bag, an iced coffee cup and long dark wavy hair.",
      style:
        "Naturalistic indie-film cinematography: cool blue dusk, warm shop light, soft contrast, subtle grain, shallow depth of field and a reflective, everyday mood.",
      scene:
        "A sidewalk beside a low white storefront with glowing windows, passers-by in casual layers, a quiet road and a dusky blue sky.",
      camera: "A steady tracking shot beside the character with slow focus pulls.",
      ending: "The crowd blurs as she walks ahead. Ending is zoom out along the street.",
    },
  },
  {
    file: "Velvet Satellite_Male",
    name: "Velvet Satellite",
    spec: {
      theme:
        "A smooth 1970s crooner under a warm spotlight. Setting: a small vintage stage with deep red velvet curtains. Inciting Incident & Motive: the character steps to a classic microphone to sing a slow, romantic number. Development & Climax: the spotlight warms and the melody swells as he leans into every line. Resolution & Meaning: he holds the final note and lowers the mic, a quiet bow to the room.",
      character: "Smooth, romantic crooner delivery with relaxed, charming movement.",
      costume:
        "An open-collar champagne satin shirt, cream high-waisted trousers, feathered mid-length wavy hair and a vintage chrome microphone.",
      style:
        "Warm 1970s variety-show look: amber spotlight, velvet reds, soft film glow, gentle grain and a smooth, nostalgic mood.",
      scene:
        "A small stage with heavy red curtains, a vintage chrome microphone on a stand, a warm pool of spotlight and soft haze.",
      camera: "Slow, smooth push-ins and gentle side drifts.",
      ending: "The spotlight narrows on his smile. Ending is zoom out to the red curtains.",
    },
  },
];

export const TEMPLATES: TemplateOption[] = TEMPLATE_DEFS.map((d, i) => ({
  id: `t${i + 1}`,
  name: d.name ?? d.file,
  cover: encodeURI(`${TEMPLATE_DIR}/${d.file}.jpg`),
  video: encodeURI(`${TEMPLATE_DIR}/${d.file}.mp4`),
  prompt: buildPrompt(d.spec),
}));

/**
 * Home's Explore row ("Use Template" on a Music Video card) fills the prompt with one of
 * these instead of a one-line starter (product owner, 2026-11-30): the same seven
 * sections as the room's templates, so the two entry points read alike. Keyed by
 * `HERO_ITEMS[].id`; each is written from what that card's cover shows. Midnight Static
 * is also a room template, so it reuses that one.
 */
const HERO_SPECS: Record<string, PromptSpec> = {
  "hero-vintage-drive": {
    theme:
      "A sun-baked drive down an empty coastal road. Setting: a vintage car on a golden-hour highway. Inciting Incident & Motive: the character slides behind the wheel, chasing a memory he can't shake. Development & Climax: the road opens up as the chorus hits, and he sings through the windshield glare with the wind in his hair. Resolution & Meaning: he lets the car roll to a stop, calm, at peace with where he has been.",
    character: "Cool, introspective expression with relaxed, rhythmic movement.",
    costume:
      "A rumpled beige linen blazer over a white tee, a thin beaded necklace and tousled dark curls.",
    style:
      "1970s retro film: warm amber tones, faded colors, soft halation, visible film grain and a nostalgic, sun-drenched mood.",
    scene:
      "The interior of a classic car with red leather seats, a warm dusty windshield, a golden desert road and distant hills at sunset.",
    camera: "Slow push-ins from the passenger seat and gentle drifts past the window.",
    ending: "Golden light floods the cabin. Ending is zoom out to the car on the open road.",
  },
  "hero-splash-zone": {
    theme:
      "A burst of summer energy in the water. Setting: a bright teal pool at midday. Inciting Incident & Motive: the character dives in, wanting to shake off a heavy week. Development & Climax: he surfaces and thrashes through the spray as the beat drops, water exploding in slow motion. Resolution & Meaning: he breaks into a laugh, free and recharged.",
    character: "Intense, exhilarated expression with powerful, explosive movement.",
    costume: "Bare shoulders, wet dark curly hair and a thin silver chain.",
    style:
      "High-speed water cinematography: crisp slow-motion droplets, teal and aqua tones, bright sun glare, natural skin tones and an energetic, refreshing mood.",
    scene:
      "A clear turquoise pool with splashing water, sunlit ripples, flying droplets and a soft blurred poolside in the background.",
    camera: "Close handheld-style pushes with quick whip pans on each splash.",
    ending: "A last wave crashes over the lens. Ending is zoom out over the glittering pool.",
  },
  "hero-urban-runway": {
    theme:
      "A confident city strut at golden hour. Setting: a sunlit street in front of a neon-lit theatre. Inciting Incident & Motive: the character steps out of the shadows, ready to own the sidewalk. Development & Climax: she walks to the beat and strikes sharp poses as neon signs flicker behind her. Resolution & Meaning: she lowers her sunglasses with a smirk, the street hers.",
    character: "Cool, confident attitude with sharp, fashion-model poses.",
    costume:
      "A cream faux-fur coat, retro square sunglasses, small gold earrings, red lipstick and a short tousled bob.",
    style:
      "Editorial street fashion: warm film tones, hard directional sunlight, deep shadows, rich reds and a stylish, cinematic mood.",
    scene:
      "A city sidewalk with a black storefront, a red neon script sign, torn posters and long golden shadows on the pavement.",
    camera: "Low-angle tracking shots and slow push-ins on the face and coat.",
    ending: "The neon sign flickers on. Ending is zoom out down the sunlit street.",
  },
  "hero-pastel-dreams": {
    theme:
      "A gentle daydream in a pastel living room. Setting: a mint-green room with a round window onto a quiet old-town street. Inciting Incident & Motive: the character sits still, lost in a tender thought. Development & Climax: the room softly comes alive as the melody blooms, a cat stretching behind her. Resolution & Meaning: she smiles, content in her calm little world.",
    character: "Serene, dreamy expression with small, graceful gestures.",
    costume:
      "A dusty-rose blazer over a lilac blouse, a cream skirt, soft wavy blonde hair and natural makeup.",
    style:
      "Whimsical pastel film: symmetrical framing, mint, blush and lilac tones, soft even light, fine grain and a quiet, storybook mood.",
    scene:
      "A pink sofa with lilac cushions, a round window showing a pastel European street, a record player on a wooden table and a ginger cat.",
    camera: "Perfectly centered, slow push-ins with gentle lateral slides.",
    ending:
      "Warm window light settles on the sofa. Ending is zoom out to the whole symmetrical room.",
  },
  "hero-wonderland-echoes": {
    theme:
      "A curious step into a hidden world. Setting: a sunlit forest with beams of light through the trees. Inciting Incident & Motive: the character spots a small white rabbit slipping into a root hollow. Development & Climax: she leans in to follow as the music swells and the forest glows with magic. Resolution & Meaning: she smiles in wonder, ready to fall into the unknown.",
    character: "Curious, wide-eyed expression with soft, quiet movement.",
    costume:
      "A loose white linen blouse with billowing sleeves, long straight blonde hair and a natural, fresh face.",
    style:
      "Storybook fantasy: golden god rays, lush greens, soft haze, a shallow depth of field, a warm and magical mood.",
    scene:
      "The twisted roots of an ancient tree, mossy grass, drifting dust in the light and a small white rabbit in a tiny vest.",
    camera: "Low, ground-level tracking with slow push-ins toward the hollow.",
    ending: "Golden light fills the trees. Ending is zoom out through the glowing forest.",
  },
  "hero-jpop-rush": {
    theme:
      "A dazzling idol debut. Setting: a round pastel stage under rainbow spotlights. Inciting Incident & Motive: the character steps into the light, nervous but determined. Development & Climax: she sings and dances as the beat kicks in, the lights and prism panels flashing with every move. Resolution & Meaning: she finishes with a bright smile, the crowd roaring.",
    character: "Sweet, bright idol expression with crisp, cheerful choreography.",
    costume:
      "A silver, crystal-studded asymmetric top with a sparkling choker, a short pastel bob with pink and blue tips and glossy, fresh makeup.",
    style:
      "J-pop stage look: pastel lilac and pink, rainbow prism flares, glossy highlights, crisp bright lighting and a sweet, sparkling mood.",
    scene:
      "A round pastel stage with rainbow prism panels, tall light towers, floating crystals, soft fog and sparkling confetti.",
    camera: "Bouncy push-ins and sweeping arcs around the stage.",
    ending: "Rainbow light bursts across the stage. Ending is zoom out to the full pastel set.",
  },
  "hero-paper-wonderland": {
    theme:
      "A gentle journey through a handmade paper world. Setting: a pastel village of paper hills and wisteria. Inciting Incident & Motive: the character reaches out to a glowing paper butterfly. Development & Climax: she follows the butterflies across the bridge as the melody swells and the paper world unfolds around her. Resolution & Meaning: she smiles up at the wisteria, at home in the dream.",
    character: "Gentle, wondering expression with soft, reaching gestures.",
    costume:
      "A cream off-the-shoulder lace dress, long wavy chestnut hair and soft natural makeup.",
    style:
      "Paper-craft diorama: layered cut-paper depth, pastel lavender, mint and peach, soft shadows between layers and a whimsical, handmade mood.",
    scene:
      "Layered paper hills, a small arched bridge under hanging wisteria, tiny paper houses with glowing windows and glowing paper butterflies.",
    camera: "Slow parallax slides across the paper layers and soft push-ins.",
    ending: "The wisteria sways above her. Ending is zoom out over the whole paper village.",
  },
};

/** `HERO_ITEMS[].id` → full seven-section prompt (see `HERO_SPECS`). */
export const HERO_PROMPTS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(HERO_SPECS).map(([id, spec]) => [id, buildPrompt(spec)])),
  "hero-midnight-static": TEMPLATES.find((t) => t.name === "Midnight Static")?.prompt ?? "",
};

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
  // Two takedown fixtures (2026-10-21, Figma "Menu + Removed Notice"): one of each
  // severity, one MV and one song, so the menu notice and both notice screens can
  // be reached without a demo switch.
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
      kind: "removed",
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
      kind: "permanent",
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
