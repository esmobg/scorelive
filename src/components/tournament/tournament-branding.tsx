import { BRANDING_LINKS, type TournamentBranding } from "@/lib/tournament/branding";
import type { TranslateFn } from "@/i18n";

export function TournamentLogo({ src, className }: { src?: string; className: string }) {
  if (!src) return null;
  // The compressed raster comes from this tournament's own data; no external image is requested.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={className} />;
}

export function TournamentBrandDetails({ branding, t }: { branding: TournamentBranding; t: TranslateFn }) {
  const links = BRANDING_LINKS.flatMap((name) => {
    const href = branding.links?.[name];
    return href ? [{ name, href }] : [];
  });
  if (!branding.organizer && !branding.description && links.length === 0) return null;
  return (
    <section aria-labelledby="tournament-details-title" className="space-y-3 rounded-lg border border-[var(--tf-line)] bg-[var(--tf-foam)] p-4">
      <h2 id="tournament-details-title" className="text-lg font-semibold">{t("brand.about")}</h2>
      {branding.organizer && <p className="wrap-anywhere">{t("brand.organizerValue", { name: branding.organizer })}</p>}
      {branding.description && <p className="whitespace-pre-line wrap-anywhere">{branding.description}</p>}
      {links.length > 0 && (
        <ul aria-label={t("brand.links")} className="flex flex-wrap gap-x-4 gap-y-1">
          {links.map(({ name, href }) => (
            <li key={name}>
              <a href={href} rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline focus-visible:outline-2">
                {t(`brand.${name}`)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
