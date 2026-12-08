"use client";

import { useState, useCallback, useEffect } from "react";
import Image from "next/image";

interface Props {
  photos: string[];
  title: string;
}

export default function PhotoGallery({ photos, title }: Props) {
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const prev = useCallback(() => {
    setLoaded(false);
    setActive((i) => (i - 1 + photos.length) % photos.length);
  }, [photos.length]);
  const next = useCallback(() => {
    setLoaded(false);
    setActive((i) => (i + 1) % photos.length);
  }, [photos.length]);

  const show = useCallback((i: number) => {
    setLoaded(false);
    setActive(i);
  }, []);

  // React can miss the `load` event when the photo is already in the browser
  // cache by the time it hydrates — very common for the `priority` photo, whose
  // preload starts during server render. Checking `complete` on mount closes
  // that gap, otherwise the frame sits on the placeholder forever.
  const revealIfComplete = useCallback((node: HTMLImageElement | null) => {
    if (node?.complete) setLoaded(true);
  }, []);

  // Keyboard: arrows page the gallery, Escape backs out of the zoom view.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setZoomed(false);
        return;
      }
      if (photos.length <= 1) return;
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [prev, next, photos.length]);

  // Hold the page still behind the zoom overlay — otherwise a scroll gesture on
  // the dark backdrop drags the listing underneath it.
  useEffect(() => {
    if (!zoomed) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [zoomed]);

  // Touch swipe
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => setTouchStart(e.touches[0].clientX);
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = touchStart - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) next();
      else prev();
    }
    setTouchStart(null);
  };

  if (photos.length === 0) {
    return (
      <div className="grid h-64 place-items-center bg-gradient-to-br from-stone-100 to-stone-200 text-7xl sm:h-96 lg:h-[28rem]">
        📦
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Main image.
          `object-contain`, not `cover`: listing photos arrive in every shape —
          a tall phone snapshot, a square, a wide panorama — and contain shows
          the whole photo inside the frame at whatever size fits. Nothing is
          cropped at the edges (too zoomed in) and nothing shrinks into a
          postage stamp in the middle (too zoomed out). The frame keeps a fixed
          height, so paging through photos never makes the page jump. */}
      <div
        className="relative h-64 overflow-hidden bg-stone-50 select-none sm:h-96 lg:h-[28rem]"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Blur placeholder shown while image loads */}
        {!loaded && (
          <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-stone-100 to-stone-200" />
        )}

        <button
          type="button"
          onClick={() => setZoomed(true)}
          aria-label={`Enlarge photo ${active + 1} of ${photos.length}`}
          className="absolute inset-0 cursor-zoom-in"
        >
          <Image
            key={photos[active]}
            ref={revealIfComplete}
            src={photos[active]}
            alt={`${title} — photo ${active + 1}`}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 66vw, 50vw"
            className={`object-contain transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
            priority={active === 0}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
          />
        </button>

        {/* Prev / Next arrows — only when multiple photos */}
        {photos.length > 1 && (
          <>
            <button
              onClick={prev}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={next}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>

            {/* Dot indicators — on a translucent pill so they read on a dark photo */}
            <div className="absolute bottom-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/30 px-2 py-1.5 backdrop-blur-sm">
              {photos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => show(i)}
                  aria-label={`Photo ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === active ? "w-4 bg-white" : "w-1.5 bg-white/60 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          </>
        )}

        {/* Zoom affordance — the whole frame is clickable, this just says so */}
        <button
          type="button"
          onClick={() => setZoomed(true)}
          aria-label="View photo full screen"
          className="absolute bottom-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5" />
          </svg>
        </button>
      </div>

      {/* Thumbnail strip — only when multiple photos */}
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((src, i) => (
            <button
              key={i}
              onClick={() => show(i)}
              aria-label={`View photo ${i + 1}`}
              className={`relative h-14 w-14 shrink-0 overflow-hidden border-2 bg-stone-50 transition-colors ${
                i === active ? "border-stone-900" : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="56px"
                className="object-contain"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}

      {/* Full-screen view. Same `object-contain` rule as the frame, just given the
          whole viewport to work with, so a photo can be inspected at its largest
          size without ever being cropped. */}
      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} — photo ${active + 1} of ${photos.length}`}
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-50 flex flex-col bg-stone-950/95 backdrop-blur-md"
        >
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <span className="text-xs font-semibold tabular-nums">
              {photos.length > 1 ? `${active + 1} / ${photos.length}` : title}
            </span>
            <button
              onClick={() => setZoomed(false)}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div
            className="relative flex-1 px-2 pb-4 sm:px-6"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <Image
              key={`zoom-${photos[active]}`}
              src={photos[active]}
              alt={`${title} — photo ${active + 1}`}
              fill
              sizes="(max-width: 640px) 96vw, 90vw"
              className="object-contain"
            />

            {photos.length > 1 && (
              <>
                <button
                  onClick={prev}
                  aria-label="Previous photo"
                  className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  onClick={next}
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
        </div>
      )}
    </div>
  );
}
