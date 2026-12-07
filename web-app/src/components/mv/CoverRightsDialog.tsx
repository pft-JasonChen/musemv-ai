"use client";

import { useId, useState } from "react";
import { DpDialog } from "@/components/ui/DpDialog";

/**
 * "Before you upload" — the once-per-account copyright notice before the first
 * cover upload (muse-ai-web `CoverRightsDialog`, FR-6a). Continue stays
 * disabled until the box is ticked; closing it opens no file picker.
 *
 * Wears `FaceConsentDialog`'s skin (`consent-dialog.css`); it opens on top of
 * Change Cover, so `change-cover.css` lifts its overlay above that dialog.
 */
export function CoverRightsDialog({
  open,
  onClose,
  onContinue,
}: {
  open: boolean;
  onClose: () => void;
  /** Runs inside the click, so the caller can still open the file picker. */
  onContinue: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  const checkboxId = useId();

  // Each opening starts unticked: the tick is the confirmation itself.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setChecked(false);
  }

  return (
    <DpDialog
      open={open}
      onClose={onClose}
      block="consent-dialog"
      label="Before you upload"
      title="Before you upload"
    >
      <div className="consent-dialog__body cover-rights">
        <p className="consent-dialog__para">
          Your cover will be shown with your MV, including in Community and on share links.
        </p>
        <label className="consent-dialog__consent" htmlFor={checkboxId}>
          <input
            id={checkboxId}
            type="checkbox"
            className="consent-dialog__checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <span>I own this image or have the right to use it as a cover.</span>
        </label>
      </div>
      <button
        type="button"
        className="button button--large button--primary consent-dialog__continue"
        disabled={!checked}
        onClick={onContinue}
      >
        <span className="button__label">CONTINUE</span>
      </button>
    </DpDialog>
  );
}
