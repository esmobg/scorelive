import { describe, expect, it } from "vitest";
import { normalizeTournamentBranding } from "./branding";

describe("tournament appearance", () => {
  it("normalizes public links and clears blank fields", () => {
    expect(normalizeTournamentBranding({
      organizer: "  Club Sofia  ", description: "  ", logoDataUrl: "",
      links: { website: "ismailov.website/events", youtube: "https://youtu.be/example", instagram: " " },
    })).toEqual({ ok: true, branding: { organizer: "Club Sofia",
      links: { website: "https://ismailov.website/events", youtube: "https://youtu.be/example" } } });
  });

  it.each([
    { facebook: "https://facebook.com.example.org/page" },
    { instagram: "https://instagram.com@example.org/" },
    { website: "javascript:alert(1)" },
    { website: "http://example.org/" },
    { tiktok: "https://tiktok.com:8000/" },
  ])("rejects misleading or unsafe links: %o", (links) => {
    expect(normalizeTournamentBranding({ links })).toMatchObject({ ok: false });
  });

  it("rejects non-raster, oversized and disguised logo data", () => {
    for (const logoDataUrl of [
      "data:image/svg+xml;base64,PHN2Zy8+",
      "data:image/png;base64,PHN2Zy8+",
      "data:image/png;base64," + "A".repeat(181_000),
    ]) {
      expect(normalizeTournamentBranding({ logoDataUrl })).toEqual({ ok: false, field: "logoDataUrl" });
    }
  });
});
