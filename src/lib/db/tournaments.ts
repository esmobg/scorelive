import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { ensureSchema } from "@/lib/db/migrate";
import { tournaments, users, type DbTournament } from "@/lib/db/schema";
import { coerceParticipantType } from "@/lib/api/tournament-payload";
import { ensureMatchOrders } from "@/lib/tournament/match-order";
import type { ScoreCorrection } from "@/lib/tournament/score-edit";
import { normalizeTournamentBranding } from "@/lib/tournament/branding";
import type { Tournament } from "@/lib/tournament/types";

type StoredPayload = Tournament & { _scoreCorrections?: ScoreCorrection[] };

function publicPayload(payload: StoredPayload): Tournament {
  const clean = { ...payload };
  delete clean._scoreCorrections;
  const branding = normalizeTournamentBranding(clean.branding);
  if (branding.ok && Object.keys(branding.branding).length) clean.branding = branding.branding;
  else delete clean.branding;
  return clean;
}

export function readScoreCorrections(raw: string): ScoreCorrection[] {
  const data = JSON.parse(raw) as StoredPayload;
  return Array.isArray(data._scoreCorrections) ? data._scoreCorrections : [];
}

function parsePayload(raw: string): Tournament | null {
  try {
    const parsed = JSON.parse(raw) as StoredPayload & {
      participantType?: unknown;
    };
    if (!parsed || typeof parsed !== "object" || typeof parsed.id !== "string") {
      return null;
    }
    const matches = Array.isArray(parsed.matches)
      ? ensureMatchOrders(parsed.matches)
      : [];
    return {
      ...publicPayload(parsed),
      participantType: coerceParticipantType(parsed.participantType),
      matches,
    };
  } catch {
    return null;
  }
}

export interface StoredTournamentRow {
  row: DbTournament;
  tournament: Tournament;
  ownerUsername: string;
}

export async function listStoredTournaments(): Promise<StoredTournamentRow[]> {
  await ensureSchema();
  const rows = await getDb()
    .select({
      tournament: tournaments,
      ownerUsername: users.username,
    })
    .from(tournaments)
    .innerJoin(users, eq(tournaments.ownerUserId, users.id))
    .orderBy(desc(tournaments.updatedAt));

  const out: StoredTournamentRow[] = [];
  for (const item of rows) {
    const tournament = parsePayload(item.tournament.payload);
    if (!tournament) continue;
    out.push({
      row: item.tournament,
      tournament: {
        ...tournament,
        id: item.tournament.id,
        ownerUsername: item.ownerUsername,
      },
      ownerUsername: item.ownerUsername,
    });
  }
  return out;
}

export async function getStoredTournament(
  id: string,
): Promise<StoredTournamentRow | null> {
  await ensureSchema();
  const rows = await getDb()
    .select({
      tournament: tournaments,
      ownerUsername: users.username,
    })
    .from(tournaments)
    .innerJoin(users, eq(tournaments.ownerUserId, users.id))
    .where(eq(tournaments.id, id))
    .limit(1);
  const item = rows[0];
  if (!item) return null;
  const tournament = parsePayload(item.tournament.payload);
  if (!tournament) return null;
  return {
    row: item.tournament,
    tournament: {
      ...tournament,
      id: item.tournament.id,
      ownerUsername: item.ownerUsername,
    },
    ownerUsername: item.ownerUsername,
  };
}

export async function insertTournament(input: {
  id: string;
  ownerUserId: string;
  tournament: Tournament;
}): Promise<Tournament> {
  await ensureSchema();
  const now = new Date().toISOString();
  const payload: Tournament = {
    ...publicPayload(input.tournament),
    id: input.id,
    updatedAt: now,
    createdAt: input.tournament.createdAt || now,
  };
  await getDb().insert(tournaments).values({
    id: input.id,
    ownerUserId: input.ownerUserId,
    payload: JSON.stringify(payload),
    createdAt: payload.createdAt,
    updatedAt: now,
  });
  return payload;
}

export async function updateTournamentPayload(
  previous: DbTournament,
  tournament: Tournament,
  correction?: Omit<ScoreCorrection, "at">,
): Promise<{ tournament: Tournament; history: ScoreCorrection[] } | null> {
  const now = new Date(Math.max(Date.now(), Date.parse(previous.updatedAt) + 1 || 0)).toISOString();
  const payload: Tournament = { ...publicPayload(tournament), id: previous.id, updatedAt: now };
  const existing = readScoreCorrections(previous.payload);
  const history = correction ? [{ ...correction, at: now }, ...existing].slice(0, 100) : existing;
  const [updated] = await getDb()
    .update(tournaments)
    .set({
      payload: JSON.stringify({ ...payload, _scoreCorrections: history }),
      updatedAt: now,
    })
    .where(and(eq(tournaments.id, previous.id), eq(tournaments.payload, previous.payload)))
    .returning({ id: tournaments.id });
  return updated ? { tournament: payload, history } : null;
}

export async function deleteStoredTournament(id: string): Promise<void> {
  await ensureSchema();
  await getDb().delete(tournaments).where(eq(tournaments.id, id));
}
