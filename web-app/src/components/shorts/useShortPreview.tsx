"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { useToast } from "@/components/ui/Toast";
import { StylePreviewDialog } from "@/components/home/StylePreviewDialog";
import { SHORTS_NOT_IN_DEMO, type CommunityShort } from "@/lib/agent/content";

/**
 * Opening an AI Short (product owner, 2026-12-03) — Home's Made with AI
 * Shorts rail and its See all page share this. A Short has no `/watch` page
 * of its own, so a card opens the same full-video preview Home's Explore row
 * uses for a skill; "Use this Skill" starts the demo of the skill it was made
 * with, or says that skill is not in the demo.
 *
 * Returns `open(short)` and the `dialog` to render once, anywhere in the tree.
 */
export function useShortPreview() {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const { show, toast } = useToast(3600);
  const [open, setOpen] = useState<CommunityShort | null>(null);

  // Memoised: the dialog tells a new card from the shown one by identity.
  const card = useMemo(
    () =>
      open && {
        id: open.id,
        title: open.title,
        subtitle: open.type,
        thumbnail: open.skill.poster,
        video: open.skill.video,
      },
    [open],
  );

  const dialog = (
    <>
      {toast}
      <StylePreviewDialog
        card={card}
        useLabel="Use this Skill"
        onClose={() => setOpen(null)}
        onUse={() => {
          const flow = open?.skill.flow;
          setOpen(null);
          if (flow) requireLogin(() => router.push(localePath(locale, `/agent?flow=${flow}`)));
          else show(SHORTS_NOT_IN_DEMO);
        }}
      />
    </>
  );

  return { open: setOpen, dialog };
}
