"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  addTeam,
  canGenerateNextSwissRound,
  generateFixtures,
  generateNextSwissRound,
  removeTeam,
  sortMatches,
} from "@/lib/tournament";
import { COUNTRIES, countryDisplayName } from "@/lib/countries";
import { compressLogoFile } from "@/lib/logo-compress";
import { useAuth } from "@/lib/auth/auth-provider";
import { useTournamentStore } from "@/lib/storage/use-tournament-store";
import type { Tournament } from "@/lib/tournament";
import { formatLabel } from "@/i18n";
import { useLocale } from "@/i18n/locale-provider";
import { TournamentBrandingForm } from "@/components/tournament/tournament-branding-form";
import { LiveScoreRegion } from "@/components/a11y/live-score-region";
import { hasRecordedScore, planScoreEdit } from "@/lib/tournament/score-edit";
import { ScoreCorrectionHistory } from "@/components/tournament/score-correction-history";
import { ScoreEntryForm } from "@/components/tournament/score-entry-form";
import { MatchList } from "@/components/tournament/match-list";
import { TeamBadge } from "@/components/tournament/team-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Soft ACL: seed demos (no owner) stay editable; owned tournaments require match. */
function canMutateTournament(
  tournament: Tournament,
  username: string | null,
): boolean {
  if (!tournament.ownerUsername) {
    return true;
  }
  return Boolean(username) && tournament.ownerUsername === username;
}

export function OrganizeManagePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;
  const { getById, save, ready, acceptTournament, refreshTournament } = useTournamentStore();
  const { username } = useAuth();
  const tournament = getById(id);
  const { locale, t } = useLocale();
  const [teamName, setTeamName] = useState("");
  const [countryCode, setCountryCode] = useState("BG");
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>();
  const [logoStatus, setLogoStatus] = useState("");
  const [liveEvent, setLiveEvent] = useState<{ message: string } | null>(null);
  const [formError, setFormError] = useState("");
  const [scoreFailure, setScoreFailure] = useState("");
  const [scoreSuccessEvent, setScoreSuccessEvent] = useState<{ message: string } | null>(null);
  const [scoreSaving, setScoreSaving] = useState(false);
  const scoreLock = useRef(false);

  const availableMatches = useMemo(() =>
    sortMatches((tournament?.matches ?? []).filter((match) => match.homeTeamId && match.awayTeamId)),
    [tournament],
  );
  const pendingMatches = availableMatches.filter((match) => !hasRecordedScore(match));
  const finishedMatches = availableMatches.filter(hasRecordedScore);

  if (!ready) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <p role="status">{t("manage.loading")}</p>
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10">
        <Alert>
          <AlertTitle>{t("manage.notFoundTitle")}</AlertTitle>
          <AlertDescription>{t("manage.notFoundBody")}</AlertDescription>
        </Alert>
        <Link
          href="/organize"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tf-accent)]"
        >
          {t("manage.backOrganize")}
        </Link>
      </div>
    );
  }

  if (!canMutateTournament(tournament, username)) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10">
        <Alert>
          <AlertTitle>{t("manage.forbiddenTitle")}</AlertTitle>
          <AlertDescription>{t("manage.forbiddenBody")}</AlertDescription>
        </Alert>
        <Link
          href="/organize"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tf-accent)]"
        >
          {t("manage.backOrganize")}
        </Link>
      </div>
    );
  }

  const isIndividual = tournament.participantType === "individual";
  const hasResults = tournament.matches.some(
    (match) => match.homeTeamId && match.awayTeamId &&
      match.homeScore !== null && match.awayScore !== null,
  );

  async function handleLogoChange(file: File | null) {
    if (!file) {
      setLogoDataUrl(undefined);
      setLogoStatus("");
      return;
    }
    const result = await compressLogoFile(file);
    if (!result.ok) {
      const message =
        result.error === "type"
          ? t("manage.errorLogoType")
          : result.error === "size"
            ? t("manage.errorLogoSize")
            : t("manage.errorLogoRead");
      setLogoStatus(message);
      setLogoDataUrl(undefined);
      return;
    }
    setLogoDataUrl(result.dataUrl);
    setLogoStatus("");
  }

  function reportSaveError(
    result: Awaited<ReturnType<typeof save>>,
  ): boolean {
    if (result.ok) {
      return false;
    }
    if (result.error === "unauthorized") {
      router.replace(`/login?next=${encodeURIComponent(`/organize/${id}`)}`);
      return true;
    }
    if (result.error === "forbidden") {
      setFormError(t("manage.forbiddenBody"));
      return true;
    }
    setFormError(t(result.error === "conflict" ? "score.conflict" : "manage.errorSync"));
    return true;
  }

  async function handleAddTeam(event: React.FormEvent) {
    event.preventDefault();
    if (hasResults) return;
    if (!teamName.trim()) {
      setFormError(
        t(isIndividual ? "manage.errorPlayerName" : "manage.errorTeamName"),
      );
      return;
    }
    if (!isIndividual && !countryCode) {
      setFormError(t("manage.errorCountry"));
      return;
    }
    setFormError("");
    const result = await save(
      addTeam(tournament!, {
        name: teamName,
        countryCode: countryCode || "BG",
        ...(isIndividual ? {} : { logoDataUrl }),
      }),
    );
    if (reportSaveError(result)) {
      return;
    }
    setTeamName("");
    setLogoDataUrl(undefined);
    setLogoStatus("");
  }

  async function handleRemoveTeam(teamId: string) {
    if (hasResults) return;
    setFormError("");
    reportSaveError(await save(removeTeam(tournament!, teamId)));
  }

  async function handleGenerate() {
    if (hasResults) return;
    if (tournament!.teams.length < 2) {
      setFormError(
        t(isIndividual ? "manage.errorMinPlayers" : "manage.errorMinTeams"),
      );
      return;
    }
    setFormError("");
    const result = await save(generateFixtures(tournament!));
    if (reportSaveError(result)) {
      return;
    }
    setLiveEvent({ message: t("manage.fixturesGenerated") });
  }

  async function handleNextSwissRound() {
    if (!canGenerateNextSwissRound(tournament!)) {
      setFormError(t("manage.nextSwissRoundBlocked"));
      return;
    }
    setFormError("");
    const result = await save(generateNextSwissRound(tournament!));
    if (reportSaveError(result)) {
      return;
    }
    setLiveEvent({ message: t("manage.nextSwissRoundDone") });
  }

  const isDemo = !tournament.ownerUsername || tournament.id.startsWith("demo-");

  function scoreProblem(code: string): string {
    if (code === "conflict") return t("score.conflict");
    if (code === "downstream_scored") return t("score.downstreamScored");
    if (code === "knockout_seeded") return t("score.knockoutSeeded");
    if (code === "invalid_score") return t("score.errorNumbers");
    return t("score.notConfirmed");
  }

  function checkScore(matchId: string, homeScore: number, awayScore: number) {
    const plan = planScoreEdit(tournament!, matchId, homeScore, awayScore);
    if (!plan.ok) return { error: scoreProblem(plan.error) };
    if (plan.warning) return {
      warning: t(plan.warning === "winner_changes" ? "score.winnerChanges" : "score.swissPairingsKept"),
    };
    return {};
  }

  async function handleScore(
    matchId: string,
    homeScore: number,
    awayScore: number,
    confirmed: boolean,
  ) {
    const failed = (message: string) => ({ kind: "error" as const, message });
    if (scoreLock.current) return failed(t("score.saving"));
    const plan = planScoreEdit(tournament!, matchId, homeScore, awayScore);
    if (!plan.ok) return failed(scoreProblem(plan.error));
    if (plan.warning && !confirmed) return failed(t("score.notConfirmed"));
    if (plan.tournament === tournament) return failed(t("score.noChange"));

    scoreLock.current = true;
    setScoreSaving(true);
    setScoreFailure("");
    setLiveEvent(null);
    setScoreSuccessEvent(null);
    try {
      if (isDemo) {
        const result = await save(plan.tournament);
        if (!result.ok) return failed(scoreProblem(result.error));
      } else {
        const response = await fetch(`/api/tournaments/${encodeURIComponent(id)}/scores`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId, home: homeScore, away: awayScore, expectedUpdatedAt: tournament!.updatedAt, confirm: confirmed }),
        });
        if (response.status === 401) {
          router.replace(`/login?next=${encodeURIComponent(`/organize/${id}`)}`);
          return undefined;
        }
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          const problem = scoreProblem(data.error ?? "");
          if (data.error === "conflict") {
            if (!hasRecordedScore(plan.match)) setScoreFailure(problem);
            await refreshTournament(id);
            return failed(problem);
          }
          return failed(problem);
        }
        const data = (await response.json()) as { tournament: Tournament };
        acceptTournament(data.tournament);
      }
      const home = tournament!.teams.find((team) => team.id === plan.match.homeTeamId)?.name ?? "";
      const away = tournament!.teams.find((team) => team.id === plan.match.awayTeamId)?.name ?? "";
      const message = t(isDemo ? "score.demoSaved" : "manage.scoreUpdated", { home, homeScore, awayScore, away });
      if (!hasRecordedScore(plan.match)) setScoreSuccessEvent({ message });
      return { kind: "success" as const, message };
    } catch {
      return failed(t("score.notConfirmed"));
    } finally {
      scoreLock.current = false;
      setScoreSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <LiveScoreRegion event={liveEvent} />
      <LiveScoreRegion event={scoreSuccessEvent} />

      <header className="space-y-2">
        <p className="text-sm font-medium text-[var(--tf-ink-muted)]">
          {tournament.sport} · {formatLabel(tournament.format, t)}
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-[var(--tf-ink)] sm:text-4xl">
          {tournament.name}
        </h1>
        <p className="text-[var(--tf-ink-muted)]">
          {tournament.startDate} — {tournament.endDate}
        </p>
        <p>
          <Link
            href={`/tournaments/${tournament.id}`}
            className="inline-flex min-h-11 items-center font-semibold text-[var(--tf-accent-deep)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tf-accent)]"
          >
            {t("manage.publicLink")}
          </Link>
        </p>
      </header>

      <Tabs defaultValue="teams">
        <TabsList aria-label={t("manage.tabsLabel")} className="max-w-full flex-wrap justify-start gap-y-1">
          <TabsTrigger value="teams">
            {t(isIndividual ? "manage.tabPlayers" : "manage.tabTeams")}
          </TabsTrigger>
          <TabsTrigger value="fixtures">{t("manage.tabFixtures")}</TabsTrigger>
          <TabsTrigger value="scores">{t("manage.tabScores")}</TabsTrigger>
          {!isDemo && <TabsTrigger value="branding">{t("brand.tab")}</TabsTrigger>}
        </TabsList>

        <TabsContent value="teams" className="space-y-4 pt-4">
          {hasResults ? (
            <p className="text-[var(--tf-ink-muted)]">{t("manage.rosterLocked")}</p>
          ) : null}
          <form onSubmit={handleAddTeam}>
            <fieldset disabled={hasResults} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="team-name">
                    {t(isIndividual ? "manage.playerName" : "manage.teamName")}
                  </Label>
                  <Input
                    id="team-name"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    autoComplete="off"
                    className="min-h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="team-country">
                    {t(
                      isIndividual
                        ? "manage.countryOptional"
                        : "manage.country",
                    )}
                  </Label>
                  <Select
                    value={countryCode}
                    onValueChange={(value) => {
                      if (typeof value === "string") {
                        setCountryCode(value);
                      }
                    }}
                  >
                    <SelectTrigger id="team-country" className="w-full min-h-11">
                      <SelectValue>
                        {countryDisplayName(countryCode, locale)}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRIES.map((country) => (
                        <SelectItem key={country.code} value={country.code}>
                          {locale === "bg" ? country.nameBg : country.nameEn} (
                          {country.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {!isIndividual ? (
                <div className="space-y-1.5">
                  <Label htmlFor="team-logo">{t("manage.logo")}</Label>
                  <Input
                    id="team-logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="min-h-11 cursor-pointer pt-2"
                    onChange={(e) => {
                      void handleLogoChange(e.target.files?.[0] ?? null);
                    }}
                  />
                  <p className="text-xs text-[var(--tf-ink-muted)]">
                    {t("manage.logoHelp")}
                  </p>
                  <div aria-live="polite" className="min-h-5 text-sm font-medium text-[var(--tf-danger)]">
                    {logoStatus}
                  </div>
                  {logoDataUrl ? (
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logoDataUrl}
                        alt=""
                        className="h-11 w-11 rounded-md border border-[var(--tf-line)] object-cover"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11"
                        onClick={() => {
                          setLogoDataUrl(undefined);
                          setLogoStatus("");
                        }}
                      >
                        {t("manage.logoClear")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <Button type="submit" className="min-h-11">
                {t("manage.addTeam")}
              </Button>
            </fieldset>
          </form>

          {formError ? (
            <p role="alert" className="text-sm font-medium text-[var(--tf-danger)]">
              {formError}
            </p>
          ) : null}

          {tournament.teams.length === 0 ? (
            <p className="text-[var(--tf-ink-muted)]">
              {t(isIndividual ? "manage.noPlayers" : "manage.noTeams")}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--tf-line)] rounded-lg border border-[var(--tf-line)] bg-[var(--tf-foam)]">
              {tournament.teams.map((team) => (
                <li
                  key={team.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <TeamBadge team={team} />
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11"
                    disabled={hasResults}
                    onClick={() => void handleRemoveTeam(team.id)}
                  >
                    {t("manage.removeTeam")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={hasResults} onClick={() => void handleGenerate()} className="min-h-11">
              {t("manage.generate")}
            </Button>
            {tournament.format === "swiss" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleNextSwissRound()}
                className="min-h-11"
                disabled={!canGenerateNextSwissRound(tournament)}
              >
                {t("manage.nextSwissRound")}
              </Button>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="fixtures" className="space-y-4 pt-4">
          <MatchList
            matches={tournament.matches}
            teams={tournament.teams}
            groups={tournament.groups}
            emptyMessage={t(
              isIndividual
                ? "manage.fixturesEmptyPlayers"
                : "manage.fixturesEmpty",
            )}
          />
          {tournament.format === "swiss" ? (
            <Button
              type="button"
              onClick={() => void handleNextSwissRound()}
              className="min-h-11"
              disabled={!canGenerateNextSwissRound(tournament)}
            >
              {t("manage.nextSwissRound")}
            </Button>
          ) : null}
        </TabsContent>

        <TabsContent value="scores" className="space-y-5 pt-4">
          {scoreFailure ? <p role="alert" className="font-medium text-[var(--tf-danger)]">{scoreFailure}</p> : null}
          {scoreSuccessEvent ? <p aria-hidden="true" className="font-medium text-[var(--tf-accent-deep)]">{scoreSuccessEvent.message}</p> : null}
          <section aria-labelledby="score-pending-heading" className="space-y-3">
            <h2 id="score-pending-heading" className="text-xl font-semibold">{t("score.pendingMatches")}</h2>
            {pendingMatches.length === 0 ? (
              <p>{t(tournament.matches.length === 0 ? "manage.scoresNeedFixtures" :
                finishedMatches.length > 0
                  ? "manage.scoresAllDone" : "score.noPending")}</p>
            ) : null}
            {pendingMatches.map((match) => (
              <ScoreEntryForm key={`${match.id}-${match.homeTeamId}-${match.awayTeamId}`} match={match}
                teams={tournament.teams} groups={tournament.groups} participantType={tournament.participantType}
                saving={scoreSaving} checkChange={(home, away) => checkScore(match.id, home, away)} onSave={handleScore} />
            ))}
          </section>
          {finishedMatches.length > 0 ? (
            <section aria-labelledby="score-finished-heading" className="space-y-3">
              <h2 id="score-finished-heading" className="text-xl font-semibold">{t("score.finishedMatches")}</h2>
              {finishedMatches.map((match) => {
                const home = tournament.teams.find((team) => team.id === match.homeTeamId)?.name ?? "";
                const away = tournament.teams.find((team) => team.id === match.awayTeamId)?.name ?? "";
                return (
                  <details key={match.id} className="rounded-md border border-[var(--tf-line)] p-3">
                    <summary className="cursor-pointer rounded-sm py-2 font-semibold focus-visible:outline focus-visible:outline-2">
                      {t("score.correctMatch", { home, away, homeScore: match.homeScore, awayScore: match.awayScore })}
                    </summary>
                    <ScoreEntryForm match={match}
                      teams={tournament.teams} groups={tournament.groups} participantType={tournament.participantType}
                      correction saving={scoreSaving} checkChange={(home, away) => checkScore(match.id, home, away)} onSave={handleScore} />
                  </details>
                );
              })}
            </section>
          ) : null}
          {!isDemo && <ScoreCorrectionHistory key={tournament.updatedAt} tournamentId={id} />}
        </TabsContent>
        {!isDemo && <TabsContent value="branding" className="pt-4">
          <TournamentBrandingForm key={tournament.id} tournament={tournament} />
        </TabsContent>}
      </Tabs>
    </div>
  );
}
