import { Suspense } from "react";
import { HistoryView } from "@/components/history/HistoryView";
import { AuthGuard } from "@/components/auth/AuthGuard";

/** Liked — the community items the user liked, apart from My Creations
 *  (product owner, 2026-12-29). */
export default function LikedPage() {
  return (
    <AuthGuard>
      <Suspense>
        <HistoryView liked />
      </Suspense>
    </AuthGuard>
  );
}
