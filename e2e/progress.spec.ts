import { expect, test, type Page } from "@playwright/test";
import { openTestDiary } from "./diarySession";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Se usan datos locales del diario.");
test.use({ serviceWorkers: "block", timezoneId: "America/Santiago" });

async function openProgress(page: Page, registered: string[]) {
  await openTestDiary(page, registered);
  await page.getByRole("tab", { name: "Ver progreso" }).click();
  await expect(page.getByTestId("progress-summary")).toBeVisible();
}

test("separa los últimos siete días de esta semana y abre el registro de hoy", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await openProgress(page, ["2026-12-11", "2026-11-30"]);
  const count = page.getByTestId("progress-logged-days");
  await expect(count).toHaveText("1 / 7");
  await expect(page.getByTestId("progress-today")).toHaveText("Hoy · 0 comidas");
  await expect(page.getByTestId("progress-day-2026-12-11")).toHaveAccessibleName(/2 comidas/);
  await page.getByRole("button", { name: "Esta semana", exact: true }).click();
  await expect(count).toHaveText("0 / 7");
  await expect(page.getByTestId("progress-day-2026-12-11")).toHaveCount(0);
  await expect(page.getByTestId("progress-day-2026-12-15")).toBeDisabled();
  await page.getByRole("button", { name: "Últimos 30 días" }).click();
  await expect(count).toHaveText("2 / 30");
  await page.getByRole("button", { name: "Registrar comida de hoy" }).click();
  await expect(page).toHaveURL(/record\?.*date=2026-12-14/);
});

test("al tocar una fecha abre su diario y permite volver a hoy", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
  await openProgress(page, ["2026-12-14", "2026-12-16"]);
  await page.getByRole("button", { name: "Esta semana", exact: true }).click();
  await expect(page.getByTestId("progress-logged-days")).toHaveText("2 / 7");
  await expect(page.getByTestId("progress-today")).toHaveText("Hoy · 2 comidas");
  await page.getByTestId("progress-day-2026-12-14").click();
  await expect(page).toHaveURL(/date=2026-12-14/);
  await page.getByRole("tab", { name: "Ver progreso" }).click();
  await page.getByRole("button", { name: "Ver diario de hoy" }).click();
  await expect(page).toHaveURL(/date=2026-12-16/);
});

test("si la app sigue abierta, el lunes se inicia una semana nueva en horario chileno", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-14T02:59:00Z") });
  await openProgress(page, ["2026-12-13"]);
  await page.getByRole("button", { name: "Esta semana", exact: true }).click();
  await expect(page.getByTestId("progress-today")).toHaveText("Hoy · 2 comidas");
  await page.clock.fastForward(65000);
  await expect(page.getByTestId("progress-logged-days")).toHaveText("0 / 7");
  await expect(page.getByTestId("progress-today")).toHaveText("Hoy · 0 comidas");
  await expect(page.getByText("1 día hasta ayer")).toBeVisible();
});

test("registrar desde la racha usa hoy aunque el diario muestre ayer", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await openTestDiary(page, ["2026-12-13"]);
  await page.getByRole("button", { name: "Día anterior" }).click();
  await expect(page).toHaveURL(/date=2026-12-13/);
  await page.getByRole("button", { name: "Racha de 1 día hasta ayer" }).click();
  await expect(page.getByText(/Tu racha llega hasta ayer/)).toBeVisible();
  await page.getByRole("button", { name: "Registrar comida de hoy" }).click();
  await expect(page).toHaveURL(/record\?.*date=2026-12-14/);
});

test("la semana excluye pesajes y agua anteriores al lunes", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T12:00:00Z"));
  await openTestDiary(page, ["2026-12-11"]);
  await page.route("**/rest/v1/weight_logs?**", (route) => route.fulfill({ json: [
    { logged_date: "2026-12-11", logged_at: "2026-12-11T13:00:00Z", weight_kg: 75 },
  ] }));
  await page.route("**/rest/v1/water_logs?**", (route) => route.fulfill({ json: [
    { logged_at: "2026-12-11T13:00:00Z", amount_ml: 500 },
    { logged_at: "2026-12-14T13:00:00Z", amount_ml: 250 },
  ] }));
  await page.getByRole("tab", { name: "Ver progreso" }).click();
  await expect(page.getByText(/75 kg · Ver curva/)).toBeVisible();
  await expect(page.getByText(/Promedio 375 ml/)).toBeVisible();
  await page.getByRole("button", { name: "Esta semana", exact: true }).click();
  await expect(page.getByText(/Promedio 250 ml/)).toBeVisible();
  await expect(page.getByTestId("progress-logged-days")).toHaveText("0 / 7");
  await page.getByText("Peso y evolución", { exact: true }).click();
  await expect(page.getByText("Sin pesajes en este período")).toBeVisible();
  await page.getByRole("button", { name: "Pesarme hoy" }).click();
  await expect(page.getByLabel("Peso en kilogramos", { exact: true })).toHaveValue("");
});
