"use client";

import { useEffect, useState } from "react";

interface LiveScoreRegionProps {
  event: { message: string } | null;
}

/** Polite aria-live region for score update announcements. */
export function LiveScoreRegion({ event }: LiveScoreRegionProps) {
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (!event) return;
    // Clear first so two successive events with the same text are announced.
    const clearId = window.setTimeout(() => setAnnouncement(""), 0);
    const speakId = window.setTimeout(() => setAnnouncement(event.message), 75);
    return () => {
      window.clearTimeout(clearId);
      window.clearTimeout(speakId);
    };
  }, [event]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {announcement}
    </div>
  );
}
