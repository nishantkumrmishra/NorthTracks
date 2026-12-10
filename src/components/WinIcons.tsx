import { useEffect, useRef, useState } from "react";
import { audioEngine } from "../audio/audioEngine";
import {
  ArrowDownloadRegular,
  CheckmarkRegular,
  ChevronDownRegular,
  ChevronLeftRegular,
  ChevronRightRegular,
  DismissRegular,
  type FluentIconsProps,
  SquareMultipleRegular,
  SquareRegular,
  SubtractRegular,
} from "@fluentui/react-icons";
import type { ArtGlyph } from "../types";

type IconProps = FluentIconsProps;

/* Sidebar Icons matching exact 1.65px stroke weight & geometry of NorthTracks reference */
export function HomeIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 8.8 10 3.5l6.5 5.3v7.2a1 1 0 0 1-1 1h-3.8v-4.8h-3.4V17H4.5a1 1 0 0 1-1-1V8.8Z" />
    </svg>
  );
}

export function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.3 3.3" />
    </svg>
  );
}

export function LibraryIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 4v12M8.5 4v12M12.5 4.3l3 11.4" />
    </svg>
  );
}

export function PlaylistsIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3.5 6h12M3.5 10h12M3.5 14h6.5" />
      <path d="m13.5 12.2 3 1.8-3 1.8v-3.6Z" fill="currentColor" />
    </svg>
  );
}

export function SunIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="3.2" />
      <path d="M10 3v1.5M10 15.5V17M3 10h1.5M15.5 10H17M5.1 5.1l1.1 1.1M13.8 13.8l1.1 1.1M14.9 5.1l-1.1 1.1M6.2 13.8l-1.1 1.1" />
    </svg>
  );
}

export function MoonIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15.8 12.2A5.8 5.8 0 0 1 7.8 4.2a5.8 5.8 0 1 0 8 8Z" />
    </svg>
  );
}

export function SidebarCollapseIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.2" y="4" width="13.6" height="12" rx="2" />
      <path d="M7.5 4v12M12.8 8l-2 2 2 2" />
    </svg>
  );
}

/* Distinct mechanical gear cog icon (clearly separated from Sun/Light Mode icon) */
export function SettingsIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.95"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

/* Folder, Music & Context Menu Icons */
export function FolderIcon({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.8 5.2a1.4 1.4 0 0 1 1.4-1.4h3.6l1.6 1.8h6.4a1.4 1.4 0 0 1 1.4 1.4v7.6a1.4 1.4 0 0 1-1.4 1.4H4.2a1.4 1.4 0 0 1-1.4-1.4V5.2Z" />
    </svg>
  );
}

export function MusicNoteIcon({ size = 15, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 14.5V5.2l7-1.4v9.3" />
      <circle cx="6" cy="14.5" r="2" />
      <circle cx="13" cy="13.1" r="2" />
    </svg>
  );
}

export function PlusIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

export function EditIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M13.5 3.8a1.8 1.8 0 0 1 2.6 2.6L7 15.5 3.5 16.5l1-3.5 9-9.2Z" />
    </svg>
  );
}

export function TrashIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 5.5h11M7.8 5.5V4h4.4v1.5M6.2 5.5l.7 10.2a1 1 0 0 0 1 .9h4.2a1 1 0 0 0 1-.9l.7-10.2" />
    </svg>
  );
}

export function CopyIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="7" y="7" width="9" height="9" rx="1.5" />
      <path d="M13 7V5.5A1.5 1.5 0 0 0 11.5 4h-6A1.5 1.5 0 0 0 4 5.5v6A1.5 1.5 0 0 0 5.5 13H7" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10 15V5M5.5 9.5 10 5l4.5 4.5" />
    </svg>
  );
}

export function ArrowDownIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M10 5v10M5.5 10.5 10 15l4.5-4.5" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 10H5M9.5 5.5 5 10l4.5 4.5" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 10h10M10.5 5.5 15 10l-4.5 4.5" />
    </svg>
  );
}

export function RefreshIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 10a6 6 0 1 1-1.6-4.1M16 3.8v3.4h-3.4" />
    </svg>
  );
}

export function InfoIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9.5v4M10 6.5h.01" />
    </svg>
  );
}

export function DownloadSpinnerIcon({
  size = 15,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      className={`nt-spinner-icon ${className}`.trim()}
      aria-hidden="true"
    >
      <circle
        cx="10"
        cy="10"
        r="7"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="2.2"
      />
      <path
        d="M10 3a7 7 0 0 1 7 7"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MinimizeIcon(props: IconProps) {
  return <SubtractRegular {...props} />;
}

export function MaximizeIcon(props: IconProps) {
  return <SquareRegular {...props} />;
}

export function RestoreIcon(props: IconProps) {
  return <SquareMultipleRegular {...props} />;
}

export function CloseIcon(props: IconProps) {
  return <DismissRegular {...props} />;
}

export function CheckIcon(props: IconProps) {
  return <CheckmarkRegular {...props} />;
}

export function ChevronDownIcon(props: IconProps) {
  return <ChevronDownRegular {...props} />;
}

export function BackIcon(props: IconProps) {
  return <ChevronLeftRegular {...props} />;
}

export function ForwardIcon(props: IconProps) {
  return <ChevronRightRegular {...props} />;
}

export function DownloadIcon(props: IconProps) {
  return <ArrowDownloadRegular {...props} />;
}

/* Artwork Placeholder Geometric Symbols (1.5px stroke, fallback when track/folder has no cover) */
export function ArtworkGlyph({
  glyph,
  size = 20,
  strokeWidth = 1.5,
  className = "",
}: {
  glyph: ArtGlyph;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  if (glyph === "moon") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <path d="M18.5 14.5A6.5 6.5 0 0 1 9.5 5.5a6.5 6.5 0 1 0 9 9Z" />
      </svg>
    );
  }
  if (glyph === "sun") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 3v2M12 19v2M3 12h2M19 12h2" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m3 18 6-8 4 5 3-4 5 7H3Z" />
      <circle cx="17" cy="6.5" r="2" />
    </svg>
  );
}

export function ArtworkCover({
  src,
  alt = "",
  glyph,
  glyphSize = 20,
  strokeWidth = 1.5,
  emptyCaption,
}: {
  src?: string | null;
  alt?: string;
  glyph: ArtGlyph;
  glyphSize?: number;
  strokeWidth?: number;
  emptyCaption?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const cleanSrc = typeof src === "string" ? src.trim() : "";
  if (cleanSrc.length > 0 && !failed) {
    return (
      <img
        src={cleanSrc}
        alt={alt}
        className="nt-art-img"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <>
      <ArtworkGlyph glyph={glyph} size={glyphSize} strokeWidth={strokeWidth} />
      {emptyCaption && <span className="mono-sm nt-cover-caption">{emptyCaption}</span>}
    </>
  );
}

/* Custom Player Bar & Utility Icons matching NorthTracks Design Spec */
export function HeartIcon({
  filled = false,
  size = 18,
}: {
  filled?: boolean;
  size?: number;
}) {
  return filled ? (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 16.5s-6-3.8-6-8.4A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.5c0 4.6-6 8.4-6 8.4Z" />
    </svg>
  ) : (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M10 16.5s-6-3.8-6-8.4A3.6 3.6 0 0 1 10 5.6a3.6 3.6 0 0 1 6 2.5c0 4.6-6 8.4-6 8.4Z" />
    </svg>
  );
}

export function ShuffleIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h3.5l7 8H17m-2.5-2 2.5 2-2.5 2M17 6h-3.5l-2 2.3M3 14h3.5l2-2.3M14.5 4 17 6l-2.5 2" />
    </svg>
  );
}

export function PrevTrackIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M5 4.5h1.8v11H5v-11Zm3.5 5.5 7.5 5V5l-7.5 5Z" />
    </svg>
  );
}

export function NextTrackIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M13.2 4.5H15v11h-1.8v-11ZM4 15l7.5-5L4 5v10Z" />
    </svg>
  );
}

export function PlayGlyphIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M6.5 4.8v10.4L15 10 6.5 4.8Z" />
    </svg>
  );
}

export function PauseGlyphIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <rect x="5.5" y="4.5" width="3" height="11" rx="1" />
      <rect x="11.5" y="4.5" width="3" height="11" rx="1" />
    </svg>
  );
}

export function RepeatIcon({ one = false }: { one?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 5H6.5A3.5 3.5 0 0 0 3 8.5V10m12-5-2-2m2 2-2 2M5 15h8.5A3.5 3.5 0 0 0 17 11.5V10M5 15l2 2m-2-2 2-2" />
      {one && <path d="M10 8v4m0-4-1 .8" strokeWidth="1.4" />}
    </svg>
  );
}

export function EqualizerKnobsIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 4v3.5m0 3.5v5M10 4v7.5m0 3.5v1M15.5 4v2m0 3.5V16" />
      <circle cx="4.5" cy="9.25" r="1.75" />
      <circle cx="10" cy="13.25" r="1.75" />
      <circle cx="15.5" cy="7.75" r="1.75" />
    </svg>
  );
}

export function SleepTimerStopwatchIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="10" cy="11" r="6" />
      <path d="M10 8v3l2 1.5M8 3h4M10 3v2M14.5 6.5l1-1" />
    </svg>
  );
}

export function LyricsIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 6h12M4 10h8M4 14h5" />
      <circle cx="14.5" cy="13.5" r="2" />
    </svg>
  );
}

export function QueueIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 6h12M4 10h12M4 14h7" />
      <path d="m14 12.5 3 2-3 2v-4Z" />
    </svg>
  );
}

export function VolumeIcon({ muted = false }: { muted?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 8.5v3h3l4 3.5V5L6.5 8.5h-3Z" />
      {muted ? (
        <path d="m13.5 8 3 4m0-4-3 4" />
      ) : (
        <path d="M13.5 7.5a4 4 0 0 1 0 5" />
      )}
    </svg>
  );
}

export function MoreDotsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="10" r="1.4" />
      <circle cx="10" cy="10" r="1.4" />
      <circle cx="15" cy="10" r="1.4" />
    </svg>
  );
}

export function FullScreenExpandIcon({ active = false }: { active?: boolean }) {
  return active ? (
    <svg
      width="15"
      height="15"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 4v4h-4M5 16v-4h4M15 4l-4.5 4.5M5 16l4.5-4.5" />
    </svg>
  ) : (
    <svg
      width="15"
      height="15"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 4H16v3.5M16 4l-4.5 4.5M7.5 16H4v-3.5M4 16l4.5-4.5" />
    </svg>
  );
}

export function DragHandleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <circle cx="7" cy="6" r="1.2" />
      <circle cx="13" cy="6" r="1.2" />
      <circle cx="7" cy="10" r="1.2" />
      <circle cx="13" cy="10" r="1.2" />
      <circle cx="7" cy="14" r="1.2" />
      <circle cx="13" cy="14" r="1.2" />
    </svg>
  );
}

export function LinkIcon({ size = 15, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.2-2.2a3.5 3.5 0 0 0-5-5L9.4 5.6" />
      <path d="M11.5 8.5a3.5 3.5 0 0 0-5 0l-2.2 2.2a3.5 3.5 0 0 0 5 5l1.3-1.3" />
    </svg>
  );
}

export function EqualizerBarsIcon({
  size = 13,
  active = true,
  bpm = 110,
}: {
  size?: number;
  active?: boolean;
  bpm?: number;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const bar1Ref = useRef<SVGRectElement>(null);
  const bar2Ref = useRef<SVGRectElement>(null);
  const bar3Ref = useRef<SVGRectElement>(null);
  const smoothRef = useRef<[number, number, number]>([0, 0, 0]);
  const smoothBloomRef = useRef<number>(0);
  const seenLiveSignalRef = useRef<boolean>(false);

  useEffect(() => {
    const parent = svgRef.current?.parentElement ?? null;
    let rafId = 0;
    const startMs = performance.now();
    const MIN_H = 2.6; // equals bar width -> perfect circular dot when silent/paused
    const MAX_H = 12.8;
    const CENTER_Y = 8.0;

    const applyBar = (el: SVGRectElement | null, level: number) => {
      if (!el) return;
      const clamped = Math.max(0, Math.min(1, level));
      const h = MIN_H + clamped * (MAX_H - MIN_H);
      const y = CENTER_Y - h / 2;
      el.setAttribute("height", h.toFixed(2));
      el.setAttribute("y", y.toFixed(2));
    };

    const tick = (now: number) => {
      const smooth = smoothRef.current;

      if (!active) {
        const settleLerp = 0.24;
        smooth[0] += (0 - smooth[0]) * settleLerp;
        smooth[1] += (0 - smooth[1]) * settleLerp;
        smooth[2] += (0 - smooth[2]) * settleLerp;
        smoothBloomRef.current += (0 - smoothBloomRef.current) * settleLerp;

        const done =
          smooth[0] < 0.006 &&
          smooth[1] < 0.006 &&
          smooth[2] < 0.006 &&
          smoothBloomRef.current < 0.006;

        if (done) {
          smoothRef.current = [0, 0, 0];
          smoothBloomRef.current = 0;
          applyBar(bar1Ref.current, 0);
          applyBar(bar2Ref.current, 0);
          applyBar(bar3Ref.current, 0);
          if (parent) parent.style.setProperty("--nt-bloom", "0");
          return;
        }

        applyBar(bar1Ref.current, smooth[0]);
        applyBar(bar2Ref.current, smooth[1]);
        applyBar(bar3Ref.current, smooth[2]);
        if (parent) {
          parent.style.setProperty("--nt-bloom", smoothBloomRef.current.toFixed(3));
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const t = (now - startMs) / 1000;
      const beatHz = Math.max(1.2, Math.min(3.2, bpm / 60));
      const [low, mid, high, energy] = audioEngine.getVisualizerLevels();

      if (energy > 0.015) {
        seenLiveSignalRef.current = true;
      }

      const hasLiveSignal = energy > 0.006 || seenLiveSignalRef.current;
      const fallback1 =
        0.26 +
        0.44 * Math.abs(Math.sin(t * Math.PI * beatHz * 1.0 + 0.2)) +
        0.18 * Math.sin(t * 7.3);
      const fallback2 =
        0.34 +
        0.52 * Math.abs(Math.sin(t * Math.PI * beatHz * 1.15 + 1.4)) +
        0.14 * Math.cos(t * 9.1);
      const fallback3 =
        0.24 +
        0.46 * Math.abs(Math.sin(t * Math.PI * beatHz * 0.92 + 2.5)) +
        0.18 * Math.sin(t * 6.4);

      const target0 = hasLiveSignal
        ? energy < 0.012
          ? 0
          : Math.min(1, low * 0.95)
        : fallback1;
      const target1 = hasLiveSignal
        ? energy < 0.012
          ? 0
          : Math.min(1, Math.max(mid, low * 0.65) * 0.98)
        : fallback2;
      const target2 = hasLiveSignal
        ? energy < 0.012
          ? 0
          : Math.min(1, Math.max(high * 1.25, mid * 0.6) * 0.95)
        : fallback3;

      const lerp = 0.3;
      smooth[0] += (target0 - smooth[0]) * lerp;
      smooth[1] += (target1 - smooth[1]) * lerp;
      smooth[2] += (target2 - smooth[2]) * lerp;

      applyBar(bar1Ref.current, smooth[0]);
      applyBar(bar2Ref.current, smooth[1]);
      applyBar(bar3Ref.current, smooth[2]);

      const targetBloom = hasLiveSignal
        ? Math.min(1, energy * 1.25)
        : 0.25 + 0.55 * Math.abs(Math.sin(t * Math.PI * beatHz));
      smoothBloomRef.current += (targetBloom - smoothBloomRef.current) * 0.2;
      if (parent) {
        parent.style.setProperty("--nt-bloom", smoothBloomRef.current.toFixed(3));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (parent && !active) {
        parent.style.setProperty("--nt-bloom", "0");
      }
    };
  }, [active, bpm]);

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect ref={bar1Ref} x="2.0" y="6.7" width="2.6" height="2.6" rx="1.3" />
      <rect ref={bar2Ref} x="6.7" y="6.7" width="2.6" height="2.6" rx="1.3" />
      <rect ref={bar3Ref} x="11.4" y="6.7" width="2.6" height="2.6" rx="1.3" />
    </svg>
  );
}
