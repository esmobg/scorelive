import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGPQWJD+H4QZYAwASfIIuaWUYoIAAAAASUVORK5CYII=", "base64");

test("owner adjusts branding without changing scores or the public address", async ({ page, browser }) => {
  test.setTimeout(60_000);
  const suffix = randomUUID().slice(0, 8);
  const name = `Brand QA ${suffix}`;
  await page.goto("/register");
  await page.getByLabel("Потребителско име").fill(`brand_${suffix}`);
  await page.locator('input[name="password"]').fill("scorelive-test-password");
  await page.locator('input[name="confirmPassword"]').fill("scorelive-test-password");
  await page.getByRole("button", { name: "Регистрация" }).click();
  await expect(page).toHaveURL(/\/organize/);
  await page.getByLabel("Име на турнира").fill(name);
  await page.getByLabel("Спорт / дисциплина").fill("Табла");
  await page.getByLabel("Начална дата").fill("2026-12-03");
  await page.getByLabel("Крайна дата").fill("2026-12-04");
  await page.getByRole("combobox", { name: "Формат" }).click();
  await page.getByRole("option", { name: "Първенство" }).click();
  await page.getByRole("button", { name: "Създай и добави отбори" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  for (const team of ["Тест А", "Тест Б"]) {
    await page.getByLabel("Нов отбор").fill(team);
    await page.getByRole("button", { name: "Добави", exact: true }).click();
    await expect(page.getByLabel("Нов отбор")).toHaveValue("");
  }
  await page.getByRole("button", { name: "Генерирай мачове" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Програмата с мачове е генерирана" })).toBeAttached();
  await page.getByRole("tab", { name: "Резултати" }).click();
  const score = page.getByRole("button", { name: "Запази резултат" }).locator("xpath=ancestor::form");
  await score.getByRole("textbox").first().fill("3");
  await score.getByRole("textbox").nth(1).fill("1");
  await score.getByRole("button", { name: "Запази резултат" }).click();
  await expect(page.getByText(/^Коригирай:.*3 : 1/)).toBeVisible();

  const publicHref = await page.getByRole("link", { name: "Публична страница за следене" }).getAttribute("href");
  const publicUrl = new URL(publicHref!, page.url()).href;
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("tab", { name: "Персонализация" }).click();
  await page.getByLabel("Име на организатора").fill("Клуб за тестове");
  await page.getByLabel("Кратко описание").fill("Описание на тестовия турнир");
  await page.getByLabel("Официален сайт").fill("example.com/competition");
  await page.getByLabel("Facebook", { exact: true }).fill("facebook.com.example.org/competition");
  await page.getByRole("button", { name: "Запази визията" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Адресът за Facebook не е валиден" })).toBeVisible();
  await page.getByLabel("Facebook", { exact: true }).fill("https://www.facebook.com/scorelive");
  await page.getByLabel("Лого на турнира").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "Преглед на каченото лого" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Запази визията" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Визията е записана" })).toBeVisible();

  const guest = await browser.newPage();
  try {
    await guest.goto(publicUrl);
    const details = guest.getByRole("region", { name: "За турнира" });
    await expect(details.getByText("Организатор: Клуб за тестове")).toBeVisible();
    await expect(details.getByText("Описание на тестовия турнир")).toBeVisible();
    await expect(details.getByRole("link", { name: "Официален сайт" })).toHaveAttribute("href", "https://example.com/competition");
    await expect(details.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "https://www.facebook.com/scorelive");
    await guest.getByRole("tab", { name: "Мачове" }).click();
    await expect(guest.getByText("3 : 1", { exact: true })).toBeVisible();
    await guest.getByRole("link", { name: "Отвори табло" }).click();
    await expect(guest.locator(".board-tournament-logo")).toHaveAttribute("src", /^data:image\/(webp|png);base64,/);
    const endpoint = new URL("/api" + new URL(publicUrl).pathname + "/branding", publicUrl);
    expect((await guest.request.patch(endpoint.href, { headers: { origin: endpoint.origin }, data: {} })).status()).toBe(401);

    await page.reload();
    await page.getByRole("tab", { name: "Персонализация" }).click();
    await expect(page.getByLabel("Име на организатора")).toHaveValue("Клуб за тестове");
    await page.getByRole("button", { name: "Премахни логото" }).click();
    await page.getByRole("button", { name: "Запази визията" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Визията е записана" })).toBeVisible();
    await expect(guest.locator(".board-tournament-logo")).toHaveCount(0, { timeout: 15_000 });
    await expect(guest.getByText("3 : 1", { exact: true })).toBeVisible();
  } finally {
    await guest.close();
  }
});
