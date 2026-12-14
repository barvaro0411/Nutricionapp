import { getDateKey } from "../src/utils/dates";
import { expect, test } from "@playwright/test";

const userId = "8ae1505f-57b6-4d3d-b705-bfd3a2d12093";
const mealId = "6ffe49a9-eb3f-442a-8b02-f2a89d3ff6a7";
const initialUpdatedAt = "2026-12-11T15:00:00.000Z";

interface UpdateMealPayload {
  p_id: string;
  p_meal_type: string;
  p_expected_updated_at: string | null;
  p_logged_at: string;
  p_items: {
    food: string;
    grams: number;
    unit: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }[];
}

interface DeleteMealPayload {
  p_id: string;
  p_expected_updated_at: string | null;
}

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Estas pruebas simulan el backend de la compilación local.");
test.use({ serviceWorkers: "block" });

test("edita porción y elimina una comida guardada usando las RPCs atómicas", async ({ page }) => {
  const nowIso = new Date().toISOString();
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "pruebas@example.com" };

  let currentMeal: Record<string, any> | null = {
    id: mealId,
    user_id: userId,
    meal_type: "almuerzo",
    logged_at: nowIso,
    updated_at: initialUpdatedAt,
    image_path: null,
    total_calories: 130,
    total_protein: 2.7,
    total_carbs: 28,
    total_fat: 0.3,
    notes: null,
    meal_items: [
      {
        id: "item-1",
        food_name: "Arroz cocido",
        grams: 100,
        unit: "g",
        calories: 130,
        protein: 2.7,
        carbs: 28,
        fat: 0.3,
        confidence: 0.95,
        ai_detected: true,
      },
    ],
  };

  let lastUpdatePayload: UpdateMealPayload | undefined;
  let lastDeletePayload: DeleteMealPayload | undefined;

  await page.route((url) => /^\/(auth|rest|storage|functions)\/v1\//.test(url.pathname), async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname } = url;
    const respond = (json: unknown) => route.fulfill({ json });

    if (pathname === "/auth/v1/token") {
      return respond({
        access_token: "token-de-prueba",
        token_type: "bearer",
        refresh_token: "renovacion-de-prueba",
        expires_in: 3600,
        user,
      });
    }
    if (pathname === "/rest/v1/profiles") {
      return respond({ id: userId, full_name: "Usuario de prueba", ai_consent_at: "2026-01-01T00:00:00Z" });
    }
    if (pathname === "/rest/v1/goals") {
      return respond({ calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 });
    }
    if (pathname === "/rest/v1/rpc/update_meal") {
      lastUpdatePayload = request.postDataJSON() as UpdateMealPayload;
      const item = lastUpdatePayload.p_items[0];
      currentMeal = {
        ...currentMeal,
        meal_type: lastUpdatePayload.p_meal_type,
        logged_at: lastUpdatePayload.p_logged_at,
        updated_at: "2026-12-11T15:05:00.000Z",
        total_calories: item.calories,
        total_protein: item.protein,
        total_carbs: item.carbs,
        total_fat: item.fat,
        meal_items: [
          {
            id: "item-1",
            food_name: item.food,
            grams: item.grams,
            unit: item.unit,
            calories: item.calories,
            protein: item.protein,
            carbs: item.carbs,
            fat: item.fat,
            confidence: 0.95,
            ai_detected: true,
          },
        ],
      };
      return respond(currentMeal);
    }
    if (pathname === "/rest/v1/rpc/delete_meal") {
      lastDeletePayload = request.postDataJSON() as DeleteMealPayload;
      currentMeal = null;
      return respond(null);
    }
    if (pathname === "/rest/v1/meals") {
      if (!currentMeal) return respond([]);
      const outsideRange = url.searchParams.getAll("logged_at").some((range) =>
        range.startsWith("gte.") ? currentMeal!.logged_at < range.slice(4) :
        range.startsWith("lt.") && currentMeal!.logged_at >= range.slice(3),
      );
      return respond(outsideRange ? [] : [currentMeal]);
    }
    return respond([]);
  });

  await page.goto("/");
  await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
  await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
  await page.getByRole("button", { name: "Entrar" }).click();

  const lunch = page.getByTestId("meal-card-almuerzo");
  await expect(lunch.getByText("Arroz cocido", { exact: true })).toBeVisible();
  await expect(lunch.getByText("130 kcal", { exact: true })).toBeVisible();

  // Abrir editor de comida guardada
  await lunch.getByText("Arroz cocido", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeVisible();

  // Aumentar +25 g dos veces (100 g -> 150 g)
  const addStepBtn = page.getByLabel("Sumar 25 g");
  await addStepBtn.click();
  await addStepBtn.click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();

  await expect(lunch.getByText("150 g", { exact: true })).toBeVisible();
  await expect(lunch.getByText("195 kcal", { exact: true })).toBeVisible();
  expect(lastUpdatePayload).toMatchObject({
    p_id: mealId,
    p_meal_type: "almuerzo",
    p_expected_updated_at: initialUpdatedAt,
    p_items: [{ food: "Arroz cocido", grams: 150, calories: 195 }],
  });

  await lunch.getByText("Arroz cocido", { exact: true }).click();
  const portion = page.getByLabel("Cantidad guardada de Arroz cocido");
  const save = page.getByRole("button", { name: "Guardar cambios" });
  await expect(page.getByRole("button", { name: "Mover un día adelante" })).toBeDisabled();
  for (const value of ["", "0", "20001", "150,55"]) {
    await portion.fill(value);
    await expect(save).toBeDisabled();
    await expect(page.getByText(/Ingresa de 0,1/)).toBeVisible();
  }
  // Simular el redondeo de los pasos intermedios al teclear.
  for (const text of ["1", "15", "150", "150,", "150,5"]) await portion.fill(text);
  await page.getByRole("button", { name: "Mover un día atrás" }).click();
  const target = new Date(getDateKey(new Date(nowIso)) + "T12:00:00Z");
  target.setUTCDate(target.getUTCDate() - 1);
  await expect(page.getByRole("button", { name: "Mover un día adelante" })).toBeEnabled();
  await save.click();
  await expect(lunch.getByText("150,5 g", { exact: true })).toBeVisible();
  expect(getDateKey(new Date(lastUpdatePayload!.p_logged_at))).toBe(getDateKey(target));
  await page.reload();
  await expect(lunch.getByText("150,5 g", { exact: true })).toBeVisible();
  expect(lastUpdatePayload?.p_items[0]).toMatchObject({ grams: 150.5, calories: 195.7, protein: 4.1, fat: 0.5 });

  // Volver a abrir y eliminar comida completa
  await lunch.getByText("Arroz cocido", { exact: true }).click();
  await expect(portion).toHaveValue("150,5");
  await expect(page.getByRole("button", { name: "Eliminar comida completa" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eliminar comida completa" }).click();

  await expect(lunch.getByText("Arroz cocido", { exact: true })).toHaveCount(0);
  expect(lastDeletePayload).toEqual({
    p_id: mealId,
    p_expected_updated_at: "2026-12-11T15:05:00.000Z",
  });
});
