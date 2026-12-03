import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/auth/request-guards";
import { getSession } from "@/lib/auth/session";
import { getStoredTournament, readScoreCorrections, updateTournamentPayload } from "@/lib/db/tournaments";
import { findUserByUsername } from "@/lib/db/users";
import { hasRecordedScore, planScoreEdit } from "@/lib/tournament/score-edit";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store" };
const error = (code: string, status: number) => NextResponse.json({ error: code }, { status, headers: privateHeaders });

async function getOwnedTournament(context: Context) {
  const session = await getSession();
  if (!session) return { response: error("unauthorized", 401) };
  const { id } = await context.params;
  const stored = await getStoredTournament(id);
  if (!stored) return { response: error("not_found", 404) };
  const user = await findUserByUsername(session.username);
  if (!user || stored.row.ownerUserId !== user.id) return { response: error("forbidden", 403) };
  return { stored, username: user.username };
}

export async function GET(_request: Request, context: Context) {
  const { response, stored } = await getOwnedTournament(context);
  if (!stored) return response;
  return NextResponse.json({ history: readScoreCorrections(stored.row.payload) }, { headers: privateHeaders });
}

export async function PATCH(request: Request, context: Context) {
  if (!assertSameOrigin(request)) return error("forbidden", 403);
  const { response, stored, username } = await getOwnedTournament(context);
  if (!stored) return response;

  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return error("invalid_score", 400);
  const { matchId, home, away, expectedUpdatedAt, confirm } = input as Record<string, unknown>;
  if (typeof matchId !== "string" || typeof home !== "number" || typeof away !== "number" ||
      typeof expectedUpdatedAt !== "string" || (confirm !== undefined && typeof confirm !== "boolean")) {
    return error("invalid_score", 400);
  }
  if (expectedUpdatedAt !== stored.tournament.updatedAt) return error("conflict", 409);
  const plan = planScoreEdit(stored.tournament, matchId, home, away);
  if (!plan.ok) return error(plan.error, plan.error === "invalid_score" ? 400 : 409);
  if (plan.warning && confirm !== true) return error(plan.warning, 409);

  if (plan.tournament === stored.tournament) {
    return NextResponse.json({ tournament: stored.tournament, history: readScoreCorrections(stored.row.payload) }, { headers: privateHeaders });
  }
  const match = plan.match;
  const correction = hasRecordedScore(match) ? {
    by: username,
    matchId,
    home: stored.tournament.teams.find((team) => team.id === match.homeTeamId)?.name ?? match.homeTeamId,
    away: stored.tournament.teams.find((team) => team.id === match.awayTeamId)?.name ?? match.awayTeamId,
    before: [match.homeScore, match.awayScore] as [number, number],
    after: [home, away] as [number, number],
  } : undefined;
  const saved = await updateTournamentPayload(stored.row, plan.tournament, correction);
  if (!saved) return error("conflict", 409);
  return NextResponse.json(saved, { headers: privateHeaders });
}
