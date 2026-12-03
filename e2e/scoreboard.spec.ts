import { expect, test } from "@playwright/test";

test("the public tournament opens a board with QR and a clean Streamlabs view", async ({ page }) => {
  await page.goto("/tournaments/demo-volleyball");
  await page.getByRole("link", { name: "Отвори табло" }).click();
  await expect(page.getByRole("heading", { name: "Пролетна купа София" })).toBeVisible();
  await expect(page.getByText("Демо данни", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Завършени мачове" }).locator("li")).not.toHaveCount(0);
  await expect(page.getByRole("link", { name: "Публична страница на турнира" })).toHaveAttribute("href", /\/tournaments\/demo-volleyball$/);
  const qr = page.locator(".board-share img");
  await expect(qr).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect.poll(() => qr.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(256);
  await expect(page.getByLabel("Адрес за Streamlabs Browser Source")).toHaveValue(/^http:\/\/127\.0\.0\.1:\d+\/board\/demo-volleyball\?mode=stream$/);

  await page.getByRole("link", { name: "Streamlabs", exact: true }).click();
  await expect(page).toHaveURL(/mode=stream/);
  await expect(page.getByRole("button", { name: "Цял екран" })).toHaveCount(0);
  await expect(page.locator(".site-header")).toBeHidden();
  await expect(page.locator(".site-footer")).toBeHidden();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(page.getByRole("heading", { name: "Предстоящи мачове" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1080);
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("board refresh keeps the last score during a disconnect and recovers", async ({ page }) => {
  test.setTimeout(45_000);
  const id = "board-e2e";
  let phase: "initial" | "offline" | "updated" = "initial";
  await page.route(`**/api/tournaments/${id}`, (route) => {
    if (phase === "offline") return route.fulfill({ status: 503 });
    return route.fulfill({ json: { tournament: {
      id, name: "Купа за таблото", sport: "Табла", format: "league",
      participantType: "team", startDate: "2026-12-03", endDate: "2026-12-04",
      teams: [{ id: "a", name: "Тест А", countryCode: "BG" }, { id: "b", name: "Тест Б", countryCode: "BG" }],
      matches: [{ id: "m", stage: "group", round: 1, matchOrder: 1, label: "Кръг 1",
        homeTeamId: "a", awayTeamId: "b", homeScore: phase === "initial" ? 3 : 4, awayScore: 1 }],
      groups: [], groupCount: 0, advancePerGroup: 0, createdAt: "2026-12-03T00:00:00Z",
      updatedAt: phase === "initial" ? "2026-12-03T00:00:01Z" : "2026-12-03T00:00:02Z",
    } } });
  });

  await page.goto(`/board/${id}?mode=stream`);
  await expect(page.getByText("3 : 1", { exact: true })).toBeVisible();
  phase = "offline";
  await expect(page.getByText("Връзката е прекъсната", { exact: false })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("3 : 1", { exact: true })).toBeVisible();
  phase = "updated";
  await expect(page.getByText("4 : 1", { exact: true })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("На живо", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Резултатите и класирането са обновени" })).toBeAttached();
});
