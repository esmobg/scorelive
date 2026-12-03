import type { Metadata } from "next";
import QRCode from "qrcode";
import { ScoreboardPage } from "@/components/pages/scoreboard-page";
import { SITE_URL } from "@/lib/social";
import { getSeedTournaments } from "@/lib/storage/tournaments";

export const metadata: Metadata = {
  title: "Турнирно табло",
  robots: { index: false, follow: true },
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string; lang?: string }>;
};

export default async function BoardRoute({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const publicPath = `/tournaments/${encodeURIComponent(id)}`;
  const publicUrl = new URL(publicPath, SITE_URL).href;
  const demo = id.startsWith("demo-") ? getSeedTournaments().find((item) => item.id === id) ?? null : null;
  const qr = await QRCode.toDataURL(publicUrl, { errorCorrectionLevel: "M", margin: 4, width: 256 }).catch(() => null);
  return (
    <ScoreboardPage key={id} id={id} demo={demo} publicPath={publicPath}
      publicUrl={publicUrl} qr={qr} stream={query.mode === "stream"}
      language={query.lang === "en" || query.lang === "bg" ? query.lang : undefined} />
  );
}
