"use client";

import { useId, useState } from "react";
import type { Group, Match, ParticipantType, Team } from "@/lib/tournament";
import { localizeMatchLabel } from "@/lib/tournament";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TeamBadge, findTeam } from "@/components/tournament/team-badge";
import { useLocale } from "@/i18n/locale-provider";

interface ScoreEntryFormProps {
  match: Match;
  teams: Team[];
  groups?: Group[];
  participantType?: ParticipantType;
  saving?: boolean;
  correction?: boolean;
  checkChange?: (home: number, away: number) => { warning?: string; error?: string };
  onSave: (
    matchId: string,
    homeScore: number,
    awayScore: number,
    confirmed: boolean,
  ) => Promise<string | undefined>;
}

export function ScoreEntryForm({
  match,
  teams,
  groups = [],
  participantType = "team",
  onSave,
  saving = false,
  correction = false,
  checkChange,
}: ScoreEntryFormProps) {
  const { t } = useLocale();
  const formId = useId();
  const savedHome = match.homeScore === null ? "" : String(match.homeScore);
  const savedAway = match.awayScore === null ? "" : String(match.awayScore);
  const savedScore = `${savedHome}:${savedAway}`;
  const [draft, setDraft] = useState({ savedScore, home: savedHome, away: savedAway });
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = saving || submitting;

  // Sync to a newly committed score without replacing the focused controls.
  if (draft.savedScore !== savedScore) {
    setDraft({ savedScore, home: savedHome, away: savedAway });
    setError("");
    setWarning("");
  }
  const { home, away } = draft;

  const ready = Boolean(match.homeTeamId && match.awayTeamId);
  const homeTeam = findTeam(teams, match.homeTeamId);
  const awayTeam = findTeam(teams, match.awayTeamId);
  const homeName = homeTeam?.name ?? t("matches.waiting");
  const awayName = awayTeam?.name ?? t("matches.waiting");
  const label = localizeMatchLabel(match, groups, t);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!ready) {
      setError(
        t(
          participantType === "individual"
            ? "score.errorNoPlayers"
            : "score.errorNoTeams",
        ),
      );
      return;
    }
    const homeScore = Number(home);
    const awayScore = Number(away);
    if (
      !home.trim() || !away.trim() ||
      !Number.isSafeInteger(homeScore) ||
      !Number.isSafeInteger(awayScore) ||
      homeScore < 0 ||
      awayScore < 0
    ) {
      setError(t("score.errorNumbers"));
      return;
    }
    if (match.stage === "knockout" && homeScore === awayScore) {
      setError(t("score.errorDraw"));
      return;
    }
    const impact = checkChange?.(homeScore, awayScore);
    if (impact?.error) { setWarning(""); setError(impact.error); return; }
    if (impact?.warning && impact.warning !== warning) {
      setError("");
      setWarning(impact.warning);
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const problem = await onSave(match.id, homeScore, awayScore, Boolean(impact?.warning));
      setError(problem ?? "");
      if (!problem) setWarning("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-md border border-[var(--tf-line)] bg-[var(--tf-foam)] p-4"
      aria-describedby={error ? `${formId}-error` : warning ? `${formId}-warning` : undefined}
    >
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--tf-ink-muted)]">
          {label}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {homeTeam ? <TeamBadge team={homeTeam} compact /> : homeName}
          <span className="text-[var(--tf-ink-muted)]">—</span>
          {awayTeam ? <TeamBadge team={awayTeam} compact /> : awayName}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-home`}>
            {t("score.home", { team: homeName })}
          </Label>
          <Input
            id={`${formId}-home`}
            inputMode="numeric"
            pattern="[0-9]*"
            value={home}
            onChange={(e) => { setDraft({ ...draft, home: e.target.value }); setWarning(""); }}
            disabled={!ready}
            readOnly={busy}
            required
            aria-required="true"
            className="min-h-11"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-away`}>
            {t("score.away", { team: awayName })}
          </Label>
          <Input
            id={`${formId}-away`}
            inputMode="numeric"
            pattern="[0-9]*"
            value={away}
            onChange={(e) => { setDraft({ ...draft, away: e.target.value }); setWarning(""); }}
            disabled={!ready}
            readOnly={busy}
            required
            aria-required="true"
            className="min-h-11"
          />
        </div>
      </div>

      {error ? (
        <p
          id={`${formId}-error`}
          role="alert"
          className="text-sm font-medium text-[var(--tf-danger)]"
        >
          {error}
        </p>
      ) : null}

      {warning ? (
        <p id={`${formId}-warning`} role="alert" className="text-sm font-medium">{warning}</p>
      ) : null}
      <Button
        type="submit"
        disabled={!ready || busy}
        focusableWhenDisabled={ready}
        className="min-h-11 aria-disabled:opacity-70"
      >
        {submitting ? t("score.saving") : warning ? t("score.confirm") : t(correction ? "score.saveCorrection" : "score.save")}
      </Button>
      {warning && !saving ? (
        <Button type="button" variant="ghost" onClick={() => setWarning("")} className="min-h-11">
          {t("score.cancel")}
        </Button>
      ) : null}
    </form>
  );
}
