import { describe, it, expect } from "vitest";
import {
  agentsForFiles,
  cardSummary,
  classify,
  DEFAULT_SETTINGS,
  filesQuestion,
  hasIdea,
  unsupportedFiles,
  withMvModel,
} from "./genericAgent";

const song = { title: "Midnight Drive", durationSec: 168, art: "" };

describe("classify (prototype stand-in for the Generic Agent)", () => {
  it("names the type the user names, MV before Song", () => {
    expect(classify("Make a night-drive music video using my song")).toEqual({
      type: "kind",
      kind: "mv",
    });
    expect(classify("a short product ad for my handbag")).toEqual({
      type: "kind",
      kind: "shorts",
    });
    expect(classify("write a song about summer")).toEqual({ type: "kind", kind: "song" });
  });

  it("answers greetings, trips and everything else with the three options", () => {
    expect(classify("hi")).toEqual({ type: "greeting" });
    expect(classify("Hello!")).toEqual({ type: "greeting" });
    expect(classify("plan a 5-day trip to Tokyo")).toEqual({ type: "trip" });
    expect(classify("what's the weather")).toEqual({ type: "unclear" });
    // A bare "video" cannot pick between MV and Shorts.
    expect(classify("make a video")).toEqual({ type: "unclear" });
  });
});

describe("hasIdea", () => {
  it("asks a follow-up when only the type was given", () => {
    expect(hasIdea("Make a music video")).toBe(false);
    expect(hasIdea("Make a music video about old memories")).toBe(true);
  });
});

describe("files (§4.1, AG-3 … AG-5, AG-13)", () => {
  const files = { song, images: ["a", "b", "c", "d", "e"] };
  it("lists what each agent cannot use", () => {
    expect(unsupportedFiles("mv", files)).toEqual([]);
    expect(unsupportedFiles("shorts", files)).toEqual(["Midnight Drive", "Image 5"]);
    expect(unsupportedFiles("song", { song: null, images: ["a"] })).toEqual(["Image 1"]);
  });
  it("offers only the agents that can use every file", () => {
    expect(agentsForFiles(files)).toEqual(["mv"]);
    expect(agentsForFiles({ song: null, images: ["a"] })).toEqual(["mv", "shorts"]);
  });
  it("words the question for one file or several", () => {
    expect(filesQuestion("shorts", ["Midnight Drive"])).toBe(
      "Before I hand this to the Shorts Agent: it can't use Midnight Drive. This file won't be carried to the next step. Is that OK?",
    );
    expect(filesQuestion("song", ["Image 1", "Image 2"])).toContain(
      "Image 1 and Image 2. These files",
    );
  });
});

describe("the card", () => {
  it("summarises the MV card with the song's length", () => {
    expect(cardSummary("mv", DEFAULT_SETTINGS, { song, images: [] })).toBe(
      "Music Video · Seedance 2.0 · 16:9 · 720p · 2:48 · Mix",
    );
    expect(cardSummary("mv", DEFAULT_SETTINGS, { song: null, images: [] })).toBe(
      "Music Video · Seedance 2.0 · 16:9 · 720p · Mix",
    );
  });
  it("drops 4K when Seedance 2.5 is picked", () => {
    const s = withMvModel({ ...DEFAULT_SETTINGS.mv, resolution: "4K" }, "Seedance 2.5");
    expect(s.resolution).toBe("720p");
  });
});
