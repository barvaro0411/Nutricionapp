import { test, expect } from "@playwright/test";

test.describe("NutricionApp PWA", () => {
  test("abre el inicio de sesión y valida el formulario vacío", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/");
    await expect(page).toHaveTitle(/Nutrici[oó]n/i);
    await expect(page.getByRole("heading", { name: "Qué bueno verte" })).toBeVisible();
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Ingresa tu correo y contraseña para continuar." })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("muestra las tres secciones legales sin iniciar sesión", async ({ page }) => {
    const response = await page.goto("/legal");
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Privacidad, Términos e IA", { exact: true })).toBeVisible();
    await expect(page.getByText(/Política de Privacidad/)).toBeVisible();

    await page.getByRole("button", { name: "Términos", exact: true }).click();
    await expect(page.getByText("Términos y Condiciones de Uso", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Datos e IA", exact: true }).click();
    await expect(page.getByText("Consentimiento de Procesamiento con IA", { exact: true })).toBeVisible();
  });
});
