"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { ShareDialog } from "@/components/ui/ShareDialog";
import { useReportContent } from "@/components/ui/ReportDialog";
import { DpIcon } from "@/components/ui/DpIcon";
import { SeekBar } from "@/components/ui/SeekBar";
import { useVolumePopup } from "@/components/ui/useVolumePopup";
import { DetailNavbar, useBackNavigation } from "@/components/shell/DetailNavbar";
import { CommunityEmpty } from "@/components/community/EmptyState";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localePath } from "@/lib/i18n/config";
import { buildShareUrl } from "@/lib/share";
import { toggleMvFullscreen, useIsFullscreen } from "@/lib/fullscreen";
import { AGENT_PROMPT_KEY, getCommunityShort, type CommunityShort } from "@/lib/agent/content";
import { recreateTarget } from "@/lib/agent/recreate";
import { ShortsGrid } from "./ShortsGrid";

/**
 * `/watch/shorts?id=` — an AI Short's own page (product owner, 2026-12-03):
 * a card on Home's Made with AI Shorts rail or its See all grid opens this,
 * as a Trending MV opens `/watch`. The player is `/watch`'s — the same DP
 * `.mv-player*` markup and classes (`CommunityMvPlayer`), so the two detail
 * pages read as one — and under it the Made with AI Shorts grid
 * (`ShortsGrid`), so the next Short is a click away.
 *
 * What differs from the MV player, and why:
 *   · The CTA is **Recreate**, not Create MV: it goes straight into the
 *     Agent chat, as a Skill Card's "Use Skill" does (product owner,
 *     2026-12-03), opening the conversation for the skill this Short was made
 *     with: Dance Video's script with this Short's dance style, UGC Talking
 *     Review's, or for any other skill this Short's prompt
 *     (`lib/agent/recreate`). Sign-in first, like the Skill Card.
 *   · The subtitle is the skill, as on the card.
 *   · No vertical swipe to the next item. `/watch`'s three-slot swipe track is
 *     built around the MV catalogue; here the grid below the player is how
 *     you move on — which is also why this page is NOT `.mv-detail--selected`:
 *     that state hides the grid on phones, and here phones scroll past the
 *     full-height player into it.
 *   · Every clip is 4:3, so the stage is always the landscape one.
 */
export function ShortsPlayer() {
  const router = useRouter();
  const params = useSearchParams();
  const { locale } = useLocale();
  const short = getCommunityShort(params.get("id"));

  if (!short) {
    return (
      <>
        <DetailNavbar fallbackPath="/explore/shorts" />
        <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
          <CommunityEmpty
            variant="not-found"
            action={
              <Button onClick={() => router.push(localePath(locale, "/explore/shorts"))}>
                Explore AI Shorts
              </Button>
            }
          />
        </div>
      </>
    );
  }
  // Keyed by Short: picking another from the grid below starts it fresh —
  // time, like and play state reset, and it starts playing.
  return <ShortsPlayerView key={short.id} short={short} />;
}

function ShortsPlayerView({ short }: { short: CommunityShort }) {
  const router = useRouter();
  const { locale } = useLocale();
  const { requireLogin } = useAuth();
  const goBackMobile = useBackNavigation("/explore/shorts");

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const isFullscreen = useIsFullscreen();
  const [playing, setPlaying] = useState(true);
  // Sound on, falling back to muted when the browser refuses autoplay with
  // sound — `/watch`'s rule (YMW260902P0002); see `startPlayback`.
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const volumeWrapRef = useRef<HTMLDivElement>(null);
  const volumePopup = useVolumePopup(volumeWrapRef);
  const [liked, setLiked] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { openReport, reportNode } = useReportContent("short", short.id);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  /** Unmuted first, muted if the browser says no; every rejection handled (an
   *  unhandled one is a console error, which the e2e specs fail on). */
  function startPlayback(v: HTMLVideoElement | null) {
    if (!v) return;
    v.muted = muted;
    void v.play().then(
      () => setPlaying(true),
      () => {
        if (v.muted) {
          setPlaying(false);
          return;
        }
        v.muted = true;
        setMuted(true);
        void v.play().then(
          () => setPlaying(true),
          () => setPlaying(false),
        );
      },
    );
  }

  // Starts playing when it opens. Once per Short (this view is keyed by it),
  // not per mute toggle — that would restart a paused video.
  useEffect(() => {
    startPlayback(videoRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) startPlayback(v);
    else {
      v.pause();
      setPlaying(false);
    }
  }

  function setVol(next: number) {
    const v = videoRef.current;
    if (v) {
      v.volume = next;
      v.muted = next === 0;
    }
    setVolume(next);
    setMuted(next === 0);
  }

  function seek(next: number) {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = next;
    setCurrentTime(next);
  }

  /** Straight into the Agent chat, as a Skill Card's "Use Skill" does —
   *  behind the same sign-in. */
  function recreate() {
    const { path, prompt } = recreateTarget(short);
    requireLogin(() => {
      if (prompt) {
        try {
          sessionStorage.setItem(AGENT_PROMPT_KEY, prompt);
        } catch {
          // Storage blocked: the Agent falls back to its default flow.
        }
      }
      router.push(localePath(locale, path));
    });
  }

  return (
    <>
      <DetailNavbar fallbackPath="/explore/shorts" hideMobileBar />

      <div className="mv-detail shorts-player">
        <div className="mv-player" ref={playerRef}>
          <video
            className="mv-player__backdrop"
            src={short.skill.video}
            muted
            loop
            autoPlay
            playsInline
            aria-hidden="true"
          />
          <div className="mv-player__backdrop-scrim" aria-hidden="true" />

          <div className="mv-player__mobile-header">
            <a
              href={localePath(locale, "/explore/shorts")}
              onClick={(e) => {
                e.preventDefault();
                goBackMobile();
              }}
              className="mv-player__mobile-back"
              aria-label="Back"
            >
              <DpIcon name="ic_arrow_left" className="mv-player__mobile-back-icon" />
            </a>
            <div className="mv-player__mobile-heading">
              <p>{short.title}</p>
              <span>{short.type}</span>
            </div>
            <button type="button" className="report-flag" onClick={openReport} aria-label="Report">
              <DpIcon name="ic_flag" className="report-flag__icon" />
            </button>
          </div>

          <div className="mv-player__stage">
            <video
              ref={videoRef}
              className="mv-player__video"
              src={short.skill.video}
              poster={short.skill.poster}
              loop
              muted={muted}
              playsInline
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onClick={togglePlay}
            />
          </div>

          <div className="mv-player__floating">
            <div className="mv-player__meta-row">
              <div className="mv-player__meta">
                <p className="mv-player__title">{short.title}</p>
                <Link href={localePath(locale, "/creator")} className="mv-player__user">
                  <span className="mv-player__avatar">
                    <DpIcon name="ic_account" className="mv-player__avatar-icon" />
                  </span>
                  <span className="mv-player__username">{short.creator}</span>
                </Link>
              </div>

              <div className="mv-player__actions">
                <Link
                  href={localePath(locale, "/creator")}
                  className="mv-player__mobile-profile"
                  aria-label="View creator profile"
                >
                  <DpIcon name="ic_account" className="mv-player__avatar-icon" />
                </Link>
                <div className="mv-player__like-share">
                  <button
                    type="button"
                    onClick={() => requireLogin(() => setLiked((l) => !l))}
                    aria-label={liked ? "Unlike" : "Like"}
                    aria-pressed={liked}
                    className={`icon-button icon-button--medium icon-button--ghost mv-player__action-icon${
                      liked ? " mv-player__action-icon--active" : ""
                    }`}
                  >
                    <DpIcon
                      name={liked ? "ic_favorite_on" : "ic_favorite_off"}
                      className="icon-button__icon"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    aria-label="Share"
                    className="icon-button icon-button--medium icon-button--ghost mv-player__action-icon"
                  >
                    <DpIcon name="ic_share" className="icon-button__icon" />
                  </button>
                  <button
                    type="button"
                    onClick={openReport}
                    aria-label="Report"
                    className="icon-button icon-button--medium icon-button--ghost mv-player__action-icon mv-player__report"
                  >
                    <DpIcon name="ic_flag" className="icon-button__icon" />
                  </button>
                </div>
                <button
                  type="button"
                  className="button button--medium button--primary mv-player__cta"
                  onClick={recreate}
                >
                  {/* One label at every width — `/watch`'s pair of spans is
                      kept so MVDetailPage.css's width switch still finds both. */}
                  <span className="button__label mv-player__cta-desktop">Recreate</span>
                  <span className="button__label mv-player__cta-mobile">Recreate</span>
                  <DpIcon name="ic_arrow_right" className="button__icon button__icon--mask" />
                </button>
              </div>
            </div>

            <div className="mv-player__controls">
              <button
                type="button"
                className="mv-player__control-btn"
                onClick={togglePlay}
                aria-label={playing ? "Pause" : "Play"}
              >
                <DpIcon
                  name={playing ? "ic_pause" : "ic_play"}
                  className="mv-player__control-icon"
                />
              </button>
              <span className="mv-player__time">{formatTime(currentTime)}</span>
              <SeekBar
                value={currentTime}
                max={duration}
                onSeek={seek}
                label="Seek"
                className="mv-player__progress"
                trackClassName="mv-player__progress-track"
                fillClassName="mv-player__progress-fill"
                thumbClassName="mv-player__progress-thumb"
              />
              <span className="mv-player__time">{formatTime(duration)}</span>
              <div
                className={`mv-player__volume${volumePopup.open ? " mv-player__volume--open" : ""}`}
                ref={volumeWrapRef}
              >
                <div className="mv-player__volume-slider">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={muted ? 0 : volume}
                    onChange={(e) => setVol(Number(e.target.value))}
                    aria-label="Volume"
                  />
                </div>
                <button
                  type="button"
                  className="mv-player__control-btn"
                  onClick={() => volumePopup.handleMuteClick(() => setVol(muted ? 1 : 0))}
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  <DpIcon
                    name={muted || volume === 0 ? "ic_speaker_off" : "ic_speaker_on"}
                    className="mv-player__control-icon"
                  />
                </button>
              </div>
              <button
                type="button"
                className="mv-player__control-btn mv-player__fullscreen"
                onClick={() => toggleMvFullscreen(playerRef.current, videoRef.current)}
                aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                <DpIcon
                  name={isFullscreen ? "ic_shrink" : "ic_expand"}
                  className="mv-player__control-icon"
                />
              </button>
            </div>
          </div>
        </div>

        <ShortsGrid />
      </div>

      <ShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={short.title}
        url={buildShareUrl(short.id)}
      />
      {reportNode}
    </>
  );
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
