import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// A fresh organizer and an independent guest exercise persistence, not the demo cache.
test("organizer corrects a completed score while a guest follows the tournament", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const suffix = randomUUID().slice(0, 8);
  const name = `ScoreLive Cup ${suffix}`;
  await page.goto("/register");
  await page.getByLabel("Потребителско име").fill(`cup_${suffix}`);
  await page.locator('input[name="password"]').fill("scorelive-test-password");
  await page.locator('input[name="confirmPassword"]').fill("scorelive-test-password");
  await page.getByRole("button", { name: "Регистрация" }).click();
  await expect(page).toHaveURL(/\/organize/);

  await page.getByLabel("Име на турнира").fill(name);
  await page.getByLabel("Спорт / дисциплина").fill("Табла");
  await page.getByLabel("Начална дата").fill("2026-12-10");
  await page.getByLabel("Крайна дата").fill("2026-12-11");
  await page.getByRole("combobox", { name: "Формат" }).click();
  await page.getByRole("option", { name: "Първенство" }).click();
  await page.getByRole("button", { name: "Създай и добави отбори" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  const entry = page.getByLabel("Нов отбор");
  for (const team of ["Тестов отбор А", "Тестов отбор Б", "Тестов отбор В"]) {
    await entry.fill(team);
    await page.getByRole("button", { name: "Добави", exact: true }).click();
    await expect(entry).toHaveValue("");
  }
  await page.getByRole("button", { name: "Генерирай мачове" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Програмата с мачове е генерирана" })).toBeAttached();

  const guest = await browser.newPage();
  try {
    await guest.goto(page.url().replace("/organize/", "/tournaments/"));
    await expect(guest.getByRole("heading", { name })).toBeVisible();
    const matchesTab = guest.getByRole("tab", { name: "Мачове" });
    await matchesTab.click();
    await matchesTab.focus();
    await expect(guest.getByRole("list", { name: "Списък с мачове" })).toBeVisible();
    await guest.evaluate(() => {
      const region = document.querySelector('[aria-live="polite"][aria-atomic="true"]');
      if (!region) throw new Error("Missing live score region");
      const messages: string[] = [];
      Object.assign(window, { scoreAnnouncements: messages });
      new MutationObserver(() => {
        if (region.textContent) messages.push(region.textContent);
      }).observe(region, { childList: true, subtree: true, characterData: true });
    });

    await page.getByRole("tab", { name: "Резултати" }).click();
    for (const [index, home] of [3, 5].entries()) {
      const save = page.getByRole("button", { name: "Запази резултат" }).first();
      const form = save.locator("xpath=ancestor::form");
      await form.locator("input").nth(0).fill(String(home));
      await form.locator("input").nth(1).fill("1");
      await save.click();
      await expect(guest.getByText(`${home} : 1`, { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect.poll(() => guest.evaluate(() => {
        const events = (window as Window & { scoreAnnouncements?: string[] }).scoreAnnouncements;
        return events?.filter((message) => message === "Резултатите и класирането са обновени.").length;
      })).toBe(index + 1);
      await expect(matchesTab).toBeFocused();
    }

    await expect(page.getByRole("button", { name: "Запази резултат", exact: true })).toHaveCount(1);
    const correction = page.locator("details").filter({ hasText: /Коригирай:.*3 : 1/ });
    const summary = correction.locator("summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    const scores = correction.getByRole("textbox");
    const saveCorrection = correction.getByRole("button", { name: "Запази корекцията" });
    // Reject the first write: keep the draft, keyboard focus and the viewer's original score.
    await page.route("**/api/tournaments/*/scores", async (route) => {
      if (route.request().method() === "PATCH") await route.abort();
      else await route.continue();
    });
    await page.keyboard.press("Tab");
    await expect(scores.first()).toBeFocused();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("1");
    await page.keyboard.press("Tab");
    await expect(scores.nth(1)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("3");
    await page.keyboard.press("Tab");
    await expect(saveCorrection).toBeFocused();
    await page.keyboard.press("Enter");
    const problem = correction.getByRole("group", { name: /Записът не е потвърден/ });
    await expect(problem).toBeFocused();
    await expect(scores.first()).toHaveValue("1");
    await expect(guest.getByText("3 : 1", { exact: true })).toBeVisible();
    await page.unroute("**/api/tournaments/*/scores");
    await page.keyboard.press("Tab");
    await expect(saveCorrection).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(guest.getByText("1 : 3", { exact: true })).toBeVisible({ timeout: 15_000 });
    const updated = page.locator("details").filter({ hasText: /Коригирай:.*1 : 3/ });
    await expect(updated.getByRole("group", { name: /Резултатът е обновен:.*1 : 3/ })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(updated.getByRole("button", { name: "Запази корекцията" })).toBeFocused();
    await page.getByText("История на корекциите", { exact: true }).click();
    await expect(page.getByText(/3 : 1 → 1 : 3.*Коригирал:/)).toBeVisible();
    const api = new URL(guest.url());
    api.pathname = `/api${api.pathname}`;
    const shared = await guest.request.get(api.href);
    expect(shared.ok()).toBe(true);
    expect(await shared.json()).not.toHaveProperty("tournament._scoreCorrections");
    const privateHistory = await guest.request.get(`${api.href}/scores`);
    expect(privateHistory.status()).toBe(401);

    await page.getByRole("tab", { name: "Отбори" }).click();
    await expect(page.getByRole("button", { name: "Генерирай мачове" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Премахни", exact: true }).first()).toBeDisabled();
    await guest.reload();
    await guest.getByRole("tab", { name: "Мачове" }).click();
    await expect(guest.getByText("1 : 3", { exact: true })).toBeVisible();
    await expect(guest.getByText("5 : 1", { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }
});
