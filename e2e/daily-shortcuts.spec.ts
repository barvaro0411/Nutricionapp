import { expect, test } from "@playwright/test";
import { getDateKey } from "../src/utils/dates";

const user = { id: "8ae1505f-57b6-4d3d-b705-bfd3a2d12093", aud: "authenticated", role: "authenticated", email: "prueba@example.com" };

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Estas pruebas simulan el backend de la compilación local.");
test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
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

  await page.goto("/");
  await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
  await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();
});

test("busca una comida reciente y guarda una copia ajustada en el día y momento elegidos", async ({ page }) => {
  const fruit = { food_name: "Plátano", grams: 100, unit: "g", calories: 90, protein: 1, carbs: 21, fat: 0.3 };
  const milk = { food_name: "Leche", grams: 120.5, unit: "ml", calories: 60, protein: 4, carbs: 7, fat: 2 };
  const extra = { ...fruit, food_name: "Avena" };
  const writes: string[] = [];
  const target = new Date(getDateKey() + "T12:00:00Z");
  target.setUTCDate(target.getUTCDate() - 1);
  await page.route("**/rest/v1/meals?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("limit") !== "30") return route.fulfill({ json: [] });
    expect(params.get("user_id")).toBe("eq." + user.id);
    expect(params.get("select")).not.toMatch(/image_path|notes/);
    return route.fulfill({ json: [
      { id: "original", meal_type: "desayuno", logged_at: new Date().toISOString(), meal_items: [fruit, extra, milk] },
      { id: "otro", meal_type: "snack", logged_at: target.toISOString(), meal_items: [milk] },
    ] });
  });
  await page.route("**/rest/v1/rpc/save_meal", (route) => route.fulfill({ json: { id: "copia" } }));
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && /storage|functions|save_meal|update_meal|delete_meal/.test(path)) writes.push(path);
  });
  await page.getByRole("button", { name: "Día anterior" }).click();
  await page.getByRole("button", { name: "Añadir comida a este día" }).click();
  await page.getByRole("button", { name: "Elegir Almuerzo" }).click();
  await page.getByRole("button", { name: "Registrar comida frecuente" }).click();
  await page.getByRole("tab", { name: "Recientes" }).click();
  const search = page.getByLabel("Buscar por alimento");
  await expect(page.getByRole("button", { name: /^Repetir Leche/ })).toBeVisible();
  await search.fill("pera");
  await expect(page.getByText("Sin coincidencias")).toBeVisible();
  await search.fill("platano");
  await expect(page.getByRole("button", { name: /^Repetir Leche/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Repetir Plátano/ }).click();
  await expect(page.getByLabel("Cantidad de Leche", { exact: true })).toHaveValue("120,5");
  const liquid = page.getByLabel("Cantidad de Leche", { exact: true });
  await liquid.fill("0");
  await page.getByRole("button", { name: "Quitar Avena" }).click();
  await expect(liquid).toHaveValue("0");
  await expect(page.getByRole("button", { name: /Guardar como frecuente/ })).toBeDisabled();
  await liquid.fill("125,5");
  await liquid.blur();
  await expect(liquid).toHaveValue("125,5");
  const quantity = page.getByLabel("Cantidad de Plátano", { exact: true });
  await quantity.fill("150");
  await quantity.blur();
  expect(writes).toEqual([]);
  const result = page.waitForRequest("**/rest/v1/rpc/save_meal");
  await page.getByRole("button", { name: "Guardar comida", exact: true }).click();
  const payload = (await result).postDataJSON();
  expect(payload).toMatchObject({
    p_meal_type: "almuerzo", p_image_path: null,
    p_items: [{ food: "Plátano", grams: 150, calories: 135 }, { food: "Leche", grams: 125.5, unit: "ml" }],
  });
  expect(getDateKey(new Date(payload.p_logged_at))).toBe(getDateKey(target));
  expect(writes).toEqual(["/rest/v1/rpc/save_meal"]);
});

test("registra agua personalizada y deshace solo el último ingreso", async ({ page }) => {
  const logs: {id: string; amount_ml: number; logged_at: string}[] = [];
  await page.route("**/rest/v1/water_logs*", (route) => {
    const request = route.request();
    const params = new URL(request.url()).searchParams;
    if (request.method() === "POST") {
      logs.unshift(request.postDataJSON());
      return route.fulfill({ status: 201 });
    }
    if (request.method() === "DELETE") {
      expect(params.get("id")).toBe("eq." + logs[0].id);
      expect(params.get("user_id")).toBe("eq." + user.id);
      logs.shift();
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: logs });
  });
  await page.getByRole("button", { name: "Añadir 750 ml de agua" }).click();
  const undo750 = page.getByRole("button", { name: "Deshacer último registro de 750 ml de agua" });
  await expect(undo750).toBeEnabled();
  await page.getByRole("button", { name: "Otra cantidad de agua" }).click();
  const field = page.getByLabel("Cantidad de agua en mililitros");
  const submit = page.getByRole("button", { name: "Añadir cantidad de agua" });
  for (const invalid of ["5001", "0", "10,5", ""]) {
    await field.fill(invalid);
    await expect(submit).toBeDisabled();
  }
  await field.fill("330");
  await submit.click();
  const undo330 = page.getByRole("button", { name: "Deshacer último registro de 330 ml de agua" });
  await expect(undo330).toBeEnabled();
  expect(logs.map((log) => log.amount_ml)).toEqual([330, 750]);
  await undo330.click();
  await expect(undo750).toBeEnabled();
  expect(logs.map((log) => log.amount_ml)).toEqual([750]);
  await undo750.click();
  await expect(undo750).toHaveCount(0);
  expect(logs).toHaveLength(0);
});

test("permite cancelar o confirmar la eliminación de una favorita desde la web", async ({ page }) => {
  const favorite = {
    id: "fav-1", title: "Mi desayuno", meal_type: "desayuno", usage_count: 1,
    total_calories: 90, total_protein: 1, total_carbs: 21, total_fat: 0.3,
    favorite_meal_items: [{
      id: "fruta", food_name: "Plátano", grams: 100.5, unit: "g",
      calories: 90, protein: 1, carbs: 21, fat: 0.3,
    }],
  };
  let deleted = false;
  await page.route("**/rest/v1/favorite_meals*", (route) => {
    if (route.request().method() === "DELETE") {
      const query = new URL(route.request().url()).searchParams;
      expect(query.get("id")).toBe("eq.fav-1");
      expect(query.get("user_id")).toBe("eq." + user.id);
      deleted = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: deleted ? [] : [favorite] });
  });
  await page.reload();
  await page.getByRole("button", { name: "Registrar comida frecuente" }).click();
  await page.getByLabel("Buscar por alimento").fill("platano");
  const remove = page.getByRole("button", { name: "Eliminar favorita Mi desayuno" });
  await expect(page.getByText("Plátano (100,5 g)")).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await remove.click();
  await expect(remove).toBeVisible();
  expect(deleted).toBe(false);
  page.once("dialog", (dialog) => dialog.accept());
  await remove.click();
  await expect(page.getByText("Aún no tienes comidas favoritas")).toBeVisible();
  expect(deleted).toBe(true);
});
