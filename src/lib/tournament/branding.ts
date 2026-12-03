export const BRANDING_LINKS = ["website", "facebook", "instagram", "youtube", "tiktok"] as const;
export type BrandingLink = (typeof BRANDING_LINKS)[number];
export type TournamentBranding = {
  organizer?: string;
  description?: string;
  logoDataUrl?: string;
  links?: Partial<Record<BrandingLink, string>>;
};

const SOCIAL_HOSTS: Record<Exclude<BrandingLink, "website">, string[]> = {
  facebook: ["facebook.com", "fb.me"],
  instagram: ["instagram.com"],
  youtube: ["youtube.com", "youtu.be"],
  tiktok: ["tiktok.com"],
};

type InvalidBranding = "organizer" | "description" | "logoDataUrl" | "branding" | BrandingLink;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedLink(raw: unknown, key: BrandingLink): string | undefined | null {
  if (raw === undefined || raw === "") return undefined;
  if (typeof raw !== "string" || raw.length > 500) return null;
  const text = raw.trim();
  if (!text) return undefined;
  if (/[\u0000-\u0020\u007f\\]/.test(text) || text.startsWith("//")) return null;
  try {
    const url = new URL(text.includes("://") ? text : `https://${text}`);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || !host.includes(".") || host.endsWith(".")) return null;
    if (key !== "website" && (url.port || !SOCIAL_HOSTS[key].some((domain) => host === domain || host.endsWith(`.${domain}`)))) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function rasterLogo(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 180_000) return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) return false;
  try {
    const head = atob(match[2].slice(0, 20));
    if (match[1] === "png") return head.startsWith("\x89PNG\r\n\x1a\n");
    if (match[1] === "jpeg") return head.startsWith("\xff\xd8\xff");
    return head.startsWith("RIFF") && head.slice(8, 12) === "WEBP";
  } catch {
    return false;
  }
}

type BrandingResult = { ok: true; branding: TournamentBranding } | { ok: false; field: InvalidBranding };

/** Same rules before presenting a form error and before accepting data on the server. */
export function normalizeTournamentBranding(value: unknown): BrandingResult {
  if (!object(value)) return { ok: false, field: "branding" };
  const branding: TournamentBranding = {};
  for (const [field, max] of [["organizer", 100], ["description", 600]] as const) {
    const raw = value[field];
    if (raw === undefined) continue;
    if (typeof raw !== "string" || raw.trim().length > max) return { ok: false, field };
    const trimmed = raw.trim();
    if (trimmed) branding[field] = trimmed;
  }
  if (value.logoDataUrl !== undefined && value.logoDataUrl !== "") {
    if (!rasterLogo(value.logoDataUrl)) return { ok: false, field: "logoDataUrl" };
    branding.logoDataUrl = value.logoDataUrl;
  }
  if (value.links !== undefined) {
    if (!object(value.links)) return { ok: false, field: "branding" };
    const links: TournamentBranding["links"] = {};
    for (const key of BRANDING_LINKS) {
      const url = normalizedLink(value.links[key], key);
      if (url === null) return { ok: false, field: key };
      if (url) links[key] = url;
    }
    if (Object.keys(links).length) branding.links = links;
  }
  return { ok: true, branding };
}
