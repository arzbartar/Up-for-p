"use client";

import { useEffect, useState } from "react";
import { clsx } from "clsx";

interface Slide {
  id: string;
  image_url: string;
  link_url: string | null;
}

const ROTATE_MS = 5000;

export function HeroSlider({
  section = "matches",
  initialSlides,
}: {
  section?: "matches" | "channels";
  initialSlides?: Slide[];
}) {
  const [slides, setSlides] = useState<Slide[] | null>(initialSlides?.length ? initialSlides : null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (initialSlides?.length) return; // server-rendered slides already present — skip client fetch
    fetch(`/api/slides?section=${section}`)
      .then((r) => (r.ok ? r.json() : { slides: [] }))
      .then((body) => setSlides(body.slides ?? []))
      .catch(() => setSlides([]));
  }, []);

  useEffect(() => {
    if (!slides || slides.length < 2) return;
    const t = setInterval(() => setActive((i) => (i + 1) % slides.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [slides]);

  if (!slides || slides.length === 0) return null;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl2 border border-void-700 bg-void-900">
      {slides.map((slide, i) => {
        const img = (
          // Any source image size/aspect ratio is normalized to fill this
          // fixed box, so all slides display at the exact same size no
          // matter what the admin uploaded.
          <img
            src={slide.image_url}
            alt="Arena Live"
            className="h-full w-full object-cover"
            draggable={false}
            // LCP element: first visible slide loads eagerly with high priority;
            // later slides may stay lazy so they don't compete for bandwidth.
            {...(i === active
              ? { fetchPriority: "high" as const, loading: "eager" as const, decoding: "sync" as const }
              : { loading: "lazy" as const })}
          />
        );
        return (
          <div
            key={slide.id}
            className={clsx(
              "absolute inset-0 transition-opacity duration-700",
              i === active ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
          >
            {slide.link_url ? (
              <a href={slide.link_url} target="_blank" rel="noreferrer" className="block h-full w-full">
                {img}
              </a>
            ) : (
              img
            )}
          </div>
        );
      })}

      {slides.length > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
          {slides.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setActive(i)}
              aria-label={`Slide ${i + 1}`}
              className={clsx(
                "h-1.5 rounded-full transition-all",
                i === active ? "w-5 bg-ion-500" : "w-1.5 bg-mist-100/30 hover:bg-mist-100/50"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
