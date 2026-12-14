import { expect, type Page } from "@playwright/test";

export const user = { id: "8ae1505f-57b6-4d3d-b705-bfd3a2d12093", aud: "authenticated", role: "authenticated", email: "prueba@example.com" };

export async function openTestDiary(page: Page, registered: string[] = []) {
  await page.route((url) => /^\/(auth|rest|storage|functions)\/v1\//.test(url.pathname), async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/auth/v1/token") {
      return route.fulfill({ json: {
        access_token: "test", token_type: "bearer", refresh_token: "test", expires_in: 3600, user,
      } });
    }
    if (pathname === "/rest/v1/profiles") {
      return route.fulfill({ json: { id: user.id, full_name: "Prueba", ai_consent_at: "2026-01-01T00:00:00Z" } });
    }
    if (pathname === "/rest/v1/goals") {
      return route.fulfill({ json: { calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 } });
    }
    return route.fulfill({ json: [] });
  });

  await page.route("**/rest/v1/v_daily_totals?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("user_id")).toBe("eq." + user.id);
    const ranges = params.getAll("log_date");
    const rows = registered.filter(date => ranges.every(range =>
      range.startsWith("gte.") ? date >= range.slice(4) : date <= range.slice(4)
    )).map(date => ({
      log_date: date, meal_count: 2, total_calories: 730, total_protein: 45, total_carbs: 80, total_fat: 25,
    }));
    return route.fulfill({ json: rows });
  });

  await page.goto("/");
  await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
  await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();
}
