import type { CommunityShort } from "./content";

/**
 * A Short's Recreate (`/watch/shorts`, product owner, 2026-12-03): it goes
 * straight into the Agent chat, as a Skill Card's "Use Skill" does — not to
 * the composer. Which conversation it opens follows the skill that made the
 * Short, carrying what the Short used, the way the composer's own send does:
 *   · Dance Video → its own script, with this Short's dance style (the
 *     character photo is still the user's to pick, so `character=0`);
 *   · UGC Talking Review → its script, no product yet;
 *   · any other skill → the Short's prompt, as a typed prompt would
 *     (`prompt` is what to put in `AGENT_PROMPT_KEY` before navigating).
 */
export function recreateTarget(s: CommunityShort): { path: string; prompt?: string } {
  if (s.type === "Dance Video") {
    const style = s.danceStyle ? `&style=${encodeURIComponent(s.danceStyle)}` : "";
    return { path: `/agent?flow=dance&character=0${style}` };
  }
  if (s.type === "UGC Talking Review") return { path: "/agent?flow=ugc&product=none" };
  return { path: "/agent?flow=prompt", prompt: s.prompt };
}
