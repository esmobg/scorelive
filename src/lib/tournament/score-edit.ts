import { advanceFromGroups, setMatchScore } from "./fixtures";
import type { Match, Tournament } from "./types";

export type ScoreWarning = "winner_changes" | "swiss_pairings_kept";
export type ScoreBlock = "invalid_score" | "downstream_scored" | "knockout_seeded";

export interface ScoreCorrection {
  at: string;
  by: string;
  matchId: string;
  home: string;
  away: string;
  before: [number, number];
  after: [number, number];
}

export function hasRecordedScore(match: Match): match is Match & {
  homeTeamId: string; awayTeamId: string; homeScore: number; awayScore: number;
} {
  return Boolean(match.homeTeamId && match.awayTeamId &&
    match.homeScore !== null && match.awayScore !== null);
}

type ScorePlan =
  | { ok: false; error: ScoreBlock }
  | { ok: true; tournament: Tournament; match: Match; warning?: ScoreWarning };

function seedFingerprint(tournament: Tournament): string {
  return JSON.stringify(advanceFromGroups(tournament).matches
    .filter((match) => match.stage === "knockout" && match.round === 1)
    .map(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]));
}

/** Apply the same rules in the form and on the server. Never discard an already played match. */
export function planScoreEdit(tournament: Tournament, matchId: string, home: number, away: number): ScorePlan {
  const match = tournament.matches.find((row) => row.id === matchId);
  if (!match?.homeTeamId || !match.awayTeamId || !Number.isSafeInteger(home) ||
      !Number.isSafeInteger(away) || home < 0 || away < 0 ||
      (match.stage === "knockout" && home === away)) {
    return { ok: false, error: "invalid_score" };
  }
  if (match.homeScore === home && match.awayScore === away) {
    return { ok: true, tournament, match };
  }
  let warning: ScoreWarning | undefined;
  if (hasRecordedScore(match) && match.stage === "knockout" && match.nextMatchId &&
      Math.sign(match.homeScore - match.awayScore) !== Math.sign(home - away)) {
    const byId = new Map(tournament.matches.map((row) => [row.id, row]));
    const seen = new Set([match.id]);
    for (let id: string | undefined = match.nextMatchId; id;) {
      const downstream = byId.get(id);
      if (!downstream || seen.has(id) || downstream.homeScore !== null || downstream.awayScore !== null) {
        return { ok: false, error: "downstream_scored" };
      }
      seen.add(id);
      id = downstream.nextMatchId;
    }
    warning = "winner_changes";
  }
  if (hasRecordedScore(match) && match.stage === "swiss" &&
      tournament.matches.some((row) => row.stage === "swiss" && row.round > match.round)) {
    warning = "swiss_pairings_kept";
  }
  const next = setMatchScore(tournament, matchId, home, away);
  if (match.stage === "group" && tournament.format === "groups_knockout" &&
      tournament.matches.some((row) => row.stage === "knockout") &&
      seedFingerprint(tournament) !== seedFingerprint(next)) {
    return { ok: false, error: "knockout_seeded" };
  }
  return { ok: true, tournament: next, match, warning };
}
