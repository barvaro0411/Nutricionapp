import { expect, test } from "@playwright/test";
import { openTestDiary } from "./diarySession";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Se simulan las respuestas de Supabase.");
test.use({ serviceWorkers: "block", timezoneId: "America/Santiago" });

test("reparte el saldo y guarda sesiones sin duplicar el gasto de actividad", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00Z"));
  await openTestDiary(page);
  let saved: Record<string, unknown> | null = null;
  await page.route("**/rest/v1/activity_logs?**", async route => {
    if (route.request().method() === "POST") saved = route.request().postDataJSON();
    return route.fulfill({ json: saved ?? [] });
  });
  const balance = page.getByTestId("energy-balance");
  await expect(balance).toHaveText("2.000 kcal");
  await page.getByRole("button", { name: "Repartir saldo entre comidas" }).click();
  await page.getByRole("button", { name: "Repartir en 4 comidas" }).click();
  await expect(page.getByTestId("portion-summary")).toHaveText("500 kcal · 35 g de proteína por comida");
  const log = page.getByRole("button", { name: "Registrar o ver ejercicio" });
  await log.click();
  await page.getByRole("button", { name: /Caminata/ }).click();
  await page.getByRole("button", { name: "30 min", exact: true }).click();
  await expect(page.getByLabel("Pasos del día")).toHaveValue("3000");
  await page.getByRole("button", { name: "Guardar total" }).click();
  await expect.poll(() => saved).toMatchObject({ logged_at: "2026-12-14", steps: 3000, active_calories_burned: 103 });
  await expect(page.getByTestId("daily-summary")).toContainText("103 kcal activas");
  await log.click();
  await page.getByRole("button", { name: /Caminata/ }).click();
  await page.getByRole("button", { name: "30 min", exact: true }).click();
  await expect(page.getByLabel("Pasos del día")).toHaveValue("6000");
  await page.getByRole("button", { name: "Guardar total" }).click();
  await expect.poll(() => saved).toMatchObject({ steps: 6000, active_calories_burned: 206 });
  await expect(balance).toHaveText("2.000 kcal");
});

test("convierte una etiqueta de 100 ml y guarda la cantidad consumida en el día seleccionado", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00Z"));
  await openTestDiary(page);
  let meal: Record<string, unknown> | null = null;
  await page.route("**/rest/v1/rpc/save_meal", route => {
    meal = route.request().postDataJSON();
    return route.fulfill({ json: "00000000-0000-4000-8000-000000000123" });
  });
  await page.getByRole("button", { name: "Día anterior" }).click();
  await expect(page).toHaveURL(/date=2026-12-13/);
  await page.getByRole("button", { name: "Añadir comida a este día" }).click();
  await page.getByRole("button", { name: "Ingresar alimento manualmente" }).click();
  await page.getByLabel("Nombre del alimento manual").fill("Leche");
  await page.getByRole("button", { name: "100 ml", exact: true }).click();
  await page.getByLabel("Cantidad del alimento manual").fill("250");
  await page.getByLabel("Proteína de la porción manual").fill("4");
  await page.getByLabel("Carbohidratos de la porción manual").fill("5");
  await page.getByLabel("Grasas de la porción manual").fill("2");
  await expect(page.getByTestId("label-preview")).toContainText("250 ml · 135 kcal estimadas");
  await page.getByRole("button", { name: "Añadir alimento manual", exact: true }).click();
  await page.getByRole("button", { name: "Guardar comida" }).click();
  await expect.poll(() => meal).toMatchObject({
    p_logged_at: expect.stringMatching(/^2026-12-13T/),
    p_items: [expect.objectContaining({ unit: "ml", grams: 250, calories: 135, protein: 10, carbs: 12.5, fat: 5 })],
  });
  await expect(page).toHaveURL(/date=2026-12-13/);
});

test("compara períodos con comidas y omite la comparación cuando faltan datos", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00Z"));
  await openTestDiary(page, ["2026-12-14", "2026-12-05"]);
  await page.getByRole("tab", { name: "Ver progreso" }).click();
  await expect(page.getByTestId("period-comparison")).toContainText("De 730 a 730");
  await page.getByRole("button", { name: "Esta semana", exact: true }).click();
  await expect(page.getByTestId("progress-logged-days")).toHaveText("1 / 7");
  await expect(page.getByTestId("period-comparison")).toHaveCount(0);
});
