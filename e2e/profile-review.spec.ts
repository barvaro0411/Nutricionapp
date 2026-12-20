import { expect, test } from "@playwright/test";
import { openTestDiary } from "./diarySession";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Se usan datos de prueba del perfil.");
test.use({ serviceWorkers: "block", timezoneId: "America/Santiago" });

test("revisa metas sin exponer medidas en la URL y conserva el borrador al volver", async ({ page }) => {
  await openTestDiary(page);
  await page.getByRole("tab", { name: "Abrir perfil" }).click();
  await page.getByRole("button", { name: /Estatura.*Toca para ajustar/ }).click();
  await expect(page.getByLabel("Edad en años")).toHaveValue("");
  await page.getByRole("button", { name: /Sexo biológico.*Hombre/ }).click();
  await page.getByLabel("Edad en años").fill("30");
  await page.getByLabel("Estatura en centímetros").fill("180");
  await page.getByLabel("Peso actual en kilogramos").fill("80");
  await page.getByRole("button", { name: /^Moderado/ }).click();
  await page.getByRole("button", { name: "Continuar a revisar metas" }).click();
  await expect(page.getByLabel("Meta de calorías", { exact: true })).toHaveValue("2759");
  const query = new URL(page.url()).searchParams;
  query.delete("__EXPO_ROUTER_key"); // Identificador de navegación que añade Expo Router.
  expect([...query.entries()]).toEqual([]);
  await page.getByRole("button", { name: "Volver a modificar medidas" }).click();
  await expect(page.getByLabel("Estatura en centímetros")).toHaveValue("180");
  await page.getByLabel("Edad en años").fill("17");
  await page.getByRole("button", { name: "Continuar a revisar metas" }).click();
  await expect(page.getByLabel("Meta de calorías", { exact: true })).toHaveValue("");
  await expect(page.getByText(/Ingresa la pauta de tu nutricionista/)).toBeVisible();
});
