import { Suspense } from "react";
import { ShortsPlayer } from "@/components/shorts/ShortsPlayer";

/** An AI Short's own page — `/watch`'s twin for Made with AI Shorts. */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ShortsPlayer />
    </Suspense>
  );
}
