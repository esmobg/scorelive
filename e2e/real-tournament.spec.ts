import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

// A fresh organizer and an independent guest exercise persistence, not the demo cache.
test("organizer publishes two scores and a guest receives both live updates", async ({ page, browser }) => {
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
    await guest.getByRole("tab", { name: "Мачове" }).click();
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
    }

    await page.getByRole("tab", { name: "Отбори" }).click();
    await expect(page.getByRole("button", { name: "Генерирай мачове" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Премахни", exact: true }).first()).toBeDisabled();
    await guest.reload();
    await guest.getByRole("tab", { name: "Мачове" }).click();
    await expect(guest.getByText("3 : 1", { exact: true })).toBeVisible();
    await expect(guest.getByText("5 : 1", { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }
});
