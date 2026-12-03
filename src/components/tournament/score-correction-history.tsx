"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/locale-provider";
import type { ScoreCorrection } from "@/lib/tournament/score-edit";

export function ScoreCorrectionHistory({ tournamentId }: { tournamentId: string }) {
  const { t, locale } = useLocale();
  const [history, setHistory] = useState<ScoreCorrection[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`/api/tournaments/${encodeURIComponent(tournamentId)}/scores`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const data = (await response.json()) as { history: ScoreCorrection[] };
        if (!controller.signal.aborted) setHistory(data.history);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void read();
    return () => controller.abort();
  }, [tournamentId]);

  return (
    <details className="space-y-3 rounded-md border border-[var(--tf-line)] p-3">
      <summary className="cursor-pointer py-2 font-semibold">{t("score.history")}</summary>
      {failed ? <p>{t("score.historyFailed")}</p> : history === null ? <p>{t("manage.loading")}</p> :
        history.length === 0 ? <p>{t("score.noHistory")}</p> : (
          <ol className="space-y-2">
            {history.map((item) => (
              <li key={`${item.matchId}-${item.at}`}>
                <p>{t("score.historyEntry", { home: item.home, away: item.away, before: item.before.join(" : "), after: item.after.join(" : "), by: item.by })}</p>
                <time dateTime={item.at} className="text-sm text-[var(--tf-ink-muted)]">
                  {new Intl.DateTimeFormat(locale === "bg" ? "bg-BG" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.at))}
                </time>
              </li>
            ))}
          </ol>
        )}
    </details>
  );
}
