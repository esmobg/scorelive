import { expect, test, type Page } from "@playwright/test";
import type { Match, Tournament } from "../src/lib/tournament/types";

const id = "spectator-highlights-test";
const longName = "ОтборБезИнтервали".repeat(4);
const baseMatch = {
  stage: "group", round: 1, matchOrder: 1, label: "Кръг 1",
  homeTeamId: "a", awayTeamId: "b", homeScore: null, awayScore: null,
} satisfies Omit<Match, "id">;

async function showTournament(page: Page, matches: Match[]) {
  const tournament: Tournament = {
    id, name: "Пробна купа", sport: "Табла", format: "league",
    participantType: "team", startDate: "2026-12-03", endDate: "2026-12-04",
    teams: [{ id: "a", name: longName, countryCode: "BG" }, { id: "b", name: "Сините", countryCode: "BG" }],
    groups: [], groupCount: 0, advancePerGroup: 0, matches,
    createdAt: "2026-12-03T00:00:00Z", updatedAt: "2026-12-03T00:00:00Z",
  };
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: { tournaments: [tournament] } }),
  );
  await page.route(`**/api/tournaments/${id}`, (route) =>
    route.fulfill({ json: { tournament } }),
  );
  await page.goto(`/tournaments/${id}`);
}

test("mobile spectators see the last result and next match before sharing", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await showTournament(page, [
    { ...baseMatch, id: "upcoming", round: 3 },
    { ...baseMatch, id: "later-result", round: 2, homeScore: 0, awayScore: 5 },
    { ...baseMatch, id: "bye", homeTeamId: null, byeParticipantId: "b" },
    { ...baseMatch, id: "earlier-result", homeScore: 3, awayScore: 1 },
  ]);

  const result = page.getByRole("region", { name: "Последен резултат по програма" });
  const upcoming = page.getByRole("region", { name: "Следващ мач" });
  await expect(result).toContainText(`${longName} 0 : 5 Сините`);
  await expect(upcoming).toContainText(`${longName} срещу Сините`);
  await expect(result).toBeInViewport();
  await expect(upcoming).toBeInViewport();
  const nextBox = await upcoming.boundingBox();
  const shareBox = await page.getByRole("heading", { name: "Сподели", exact: true }).boundingBox();
  expect(nextBox!.y + nextBox!.height).toBeLessThan(shareBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("do not highlight a bye, a placeholder, or an incomplete score as a match or result", async ({ page }) => {
  await showTournament(page, [
    { ...baseMatch, id: "bye", awayTeamId: null, byeParticipantId: "a" },
    { ...baseMatch, id: "placeholder", homeTeamId: null, awayTeamId: null, round: 2 },
    { ...baseMatch, id: "partial", homeScore: 3, round: 3 },
  ]);
  await expect(page.getByRole("heading", { name: "Пробна купа" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Последен резултат по програма" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Следващ мач" })).toHaveCount(0);
});
