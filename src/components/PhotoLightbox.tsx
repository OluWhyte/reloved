"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

interface Props {
  /** Every photo in the set being browsed, in the order they were uploaded. */
  photos: string[];
  /** Which photo to show, or `null` when the overlay is closed. */
  index: number | null;
  /** Used in the labels: "title — photo 2 of 5". */
  title: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/**
 * Full-screen photo viewer, controlled by the caller: `index === null` means
 * closed, so the same component serves every card on a list without any of them
 * owning a hidden modal.
 *
 * Built for the admin review queue, where the decision is made on the photos
 * themselves — is the item what the description says, is it damaged — so the
 * image is shown `unoptimized` (the uploaded file at its own resolution, not the
 * 1200px copy the image optimizer would return) and can be opened as an original
 * in a new tab. Styled like `PhotoGallery`'s zoom view so the public item page
 * and the admin console feel like one app.
 */
export default function PhotoLightbox({
  photos,
  index,
  title,
  onIndexChange,
  onClose,
}: Props) {
  const count = photos.length;
  const open = index !== null && index >= 0 && index < count;

  const step = useCallback(
    (delta: number) => {
      if (index === null || count === 0) return;
      onIndexChange((index + delta + count) % count);
    },
    [index, count, onIndexChange]
  );

  // Keyboard: arrows page the set, Escape closes. Installed only while open, so
  // a closed lightbox never swallows an arrow key meant for the page.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (count <= 1) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, count, step, onClose]);

  // Hold the page still behind the overlay — otherwise a scroll gesture on the
  // dark backdrop drags the review queue underneath it.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Touch swipe, same threshold as the public gallery.
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => setTouchStart(e.touches[0].clientX);
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = touchStart - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) step(diff > 0 ? 1 : -1);
    setTouchStart(null);
  };

  if (!open || index === null) return null;

  const src = photos[index];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} — photo ${index + 1} of ${count}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-stone-950/95 backdrop-blur-md"
    >
      <div
        className="flex items-start justify-between gap-3 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="text-xs tabular-nums text-white/60">
            Photo {index + 1} of {count} · press Esc to close
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* The signed URL is the object itself, so this opens the file the guest
              uploaded — full resolution, with no optimizer in the middle. */}
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="hidden bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:block"
          >
            Open original
          </a>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      <div
        className="relative flex-1 px-2 pb-3 sm:px-6"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <Image
          key={src}
          src={src}
          alt={`${title} — photo ${index + 1}`}
          fill
          unoptimized
          sizes="100vw"
          className="object-contain"
        />

        {count > 1 && (
          <>
            <button
              onClick={() => step(-1)}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={() => step(1)}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </>
        )}
      </div>

      {/* Strip of every photo, so an admin can jump between angles instead of
          flicking through them one arrow press at a time. */}
      {count > 1 && (
        <div
          className="flex justify-center gap-2 overflow-x-auto px-4 pb-4"
          onClick={(e) => e.stopPropagation()}
        >
          {photos.map((photo, i) => (
            <button
              key={`${photo}-${i}`}
              onClick={() => onIndexChange(i)}
              aria-label={`Photo ${i + 1}`}
              aria-current={i === index}
              className={`relative h-14 w-14 shrink-0 overflow-hidden border-2 bg-white/5 transition-colors ${
                i === index ? "border-white" : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <Image src={photo} alt="" fill sizes="56px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
