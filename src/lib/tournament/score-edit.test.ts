import { describe, expect, it } from "vitest";
import { addTeam, createEmptyTournament, generateFixtures, setMatchScore } from "./fixtures";
import { planScoreEdit } from "./score-edit";

function knockout() {
  const initial = createEmptyTournament({
    name: "Cup", sport: "Bowling", format: "knockout",
    startDate: "2026-12-03", endDate: "2026-12-03",
  });
  const fixtures = generateFixtures(["A", "B", "C", "D"].reduce((tournament, name) => addTeam(tournament, name), initial));
  const [first, second, final] = fixtures.matches;
  const firstPlayed = setMatchScore(fixtures, first.id, 3, 0);
  return { tournament: setMatchScore(firstPlayed, second.id, 2, 1), first, final };
}

describe("score corrections", () => {
  it("keeps a played final when the semifinal winner stays the same", () => {
    const { tournament, first, final } = knockout();
    const played = setMatchScore(tournament, final.id, 4, 2);
    const plan = planScoreEdit(played, first.id, 3, 1);
    expect(plan.ok).toBe(true);
    if (!plan.ok) throw new Error("expected valid correction");
    expect(plan.warning).toBeUndefined();
    expect(plan.tournament.matches.find((match) => match.id === final.id)).toEqual(
      played.matches.find((match) => match.id === final.id),
    );
  });

  it("warns before replacing the participant in an unplayed final", () => {
    const { tournament, first, final } = knockout();
    const plan = planScoreEdit(tournament, first.id, 0, 3);
    expect(plan.ok).toBe(true);
    if (!plan.ok) throw new Error("expected valid correction");
    expect(plan.warning).toBe("winner_changes");
    expect(plan.tournament.matches.find((match) => match.id === final.id)?.homeTeamId).toBe(first.awayTeamId);
  });

  it("blocks a changed winner when the downstream match is already scored", () => {
    const { tournament, first, final } = knockout();
    const played = setMatchScore(tournament, final.id, 4, 2);
    expect(planScoreEdit(played, first.id, 0, 3)).toEqual({ ok: false, error: "downstream_scored" });
  });

  it("rejects draws, invalid scores and incomplete fixtures", () => {
    const { tournament, first } = knockout();
    expect(planScoreEdit(tournament, first.id, 1, 1)).toMatchObject({ ok: false, error: "invalid_score" });
    expect(planScoreEdit(tournament, first.id, -1, 1)).toMatchObject({ ok: false, error: "invalid_score" });
    expect(planScoreEdit(tournament, "missing", 3, 1)).toMatchObject({ ok: false, error: "invalid_score" });
  });
});
