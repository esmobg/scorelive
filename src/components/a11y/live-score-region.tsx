"use client";

import { useEffect, useState } from "react";

interface LiveScoreRegionProps {
  event: { message: string } | null;
  useStatusRole?: boolean;
}

/** Polite aria-live region for score update announcements. */
export function LiveScoreRegion({ event, useStatusRole = true }: LiveScoreRegionProps) {
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (!event) return;
    // Clear first so two successive events with the same text are announced.
    const clearId = window.setTimeout(() => setAnnouncement(""), 0);
    // Let score and standings mutations settle before presenting spectator updates.
    const speakId = window.setTimeout(() => setAnnouncement(event.message), useStatusRole ? 75 : 200);
    return () => {
      window.clearTimeout(clearId);
      window.clearTimeout(speakId);
    };
  }, [event, useStatusRole]);

  return (
    <div
      role={useStatusRole ? "status" : undefined}
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {announcement}
    </div>
  );
}
