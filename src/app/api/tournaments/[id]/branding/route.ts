import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/auth/request-guards";
import { getSession } from "@/lib/auth/session";
import { getStoredTournament, updateTournamentPayload } from "@/lib/db/tournaments";
import { findUserByUsername } from "@/lib/db/users";
import { normalizeTournamentBranding } from "@/lib/tournament/branding";

type Context = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };

export async function PATCH(request: Request, context: Context) {
  function error(code: string, status: number) {
    return NextResponse.json({ error: code }, { status, headers });
  }
  if (!assertSameOrigin(request)) return error("forbidden", 403);
  const session = await getSession();
  if (!session) return error("unauthorized", 401);
  const { id } = await context.params;
  const stored = await getStoredTournament(id);
  if (!stored) return error("not_found", 404);
  const user = await findUserByUsername(session.username);
  if (!user || stored.row.ownerUserId !== user.id) return error("forbidden", 403);

  // The compressed logo fits within 180 KB; allow room for metadata and reject oversized JSON.
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 200_000) return error("invalid_branding", 413);
  const raw = await request.text();
  if (raw.length > 200_000) return error("invalid_branding", 413);
  let input;
  try { input = JSON.parse(raw) as { branding?: unknown; expectedUpdatedAt?: unknown } | null; }
  catch { return error("invalid_branding", 400); }
  if (!input || input.expectedUpdatedAt !== stored.tournament.updatedAt) return error("conflict", 409);
  const normalized = normalizeTournamentBranding(input.branding);
  if (!normalized.ok) {
    return NextResponse.json({ error: "invalid_branding", field: normalized.field }, { status: 400, headers });
  }
  const saved = await updateTournamentPayload(stored.row, { ...stored.tournament, branding: normalized.branding });
  if (!saved) return error("conflict", 409);
  return NextResponse.json({ tournament: saved.tournament }, { headers });
}
