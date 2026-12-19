"use client";

import { useEffect, useRef, useState } from "react";

export interface VideoSource {
  src: string;
  type: string;
  bitrate?: "low" | "medium" | "high";
}

interface VideoPlayerProps {
  sources?: VideoSource[];
  posterGradientClass: string;
  prefetchNext?: string[]; // urls of the next 1-2 videos in-feed to prefetch
  className?: string;
  children?: React.ReactNode; // overlay content (badges, back button, etc.)
}

/**
 * Lazy-loads and only plays video that's in/near the viewport.
 * `sources` supports multiple bitrate renditions — actual transcoding
 * (Cloudflare Stream) is a backend concern; this component is built to
 * consume adaptive sources from day one. Until real sources are wired
 * up, it renders the gradient placeholder used throughout the mockups.
 */
export function VideoPlayer({
  sources,
  posterGradientClass,
  prefetchNext = [],
  className = "",
  children,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: "200px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || prefetchNext.length === 0) return;
    prefetchNext.forEach((url) => {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = url;
      link.as = "video";
      document.head.appendChild(link);
    });
  }, [inView, prefetchNext]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden bg-gradient-to-br ${posterGradientClass} ${className}`}>
      {inView && sources && sources.length > 0 ? (
        <video
          className="h-full w-full object-cover"
          muted
          playsInline
          preload="metadata"
          poster=""
        >
          {sources.map((s) => (
            <source key={s.src} src={s.src} type={s.type} />
          ))}
        </video>
      ) : null}
      {children}
    </div>
  );
}
