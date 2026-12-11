import { expect, test } from "@playwright/test";

const userId = "8ae1505f-57b6-4d3d-b705-bfd3a2d12093";
const barcode = "7802900001012";

interface SavedMealPayload {
  p_meal_type: string;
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

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Estas pruebas simulan el backend de la compilación local.");
test.use({ serviceWorkers: "block" });

test("escanea código manual, muestra sellos Ley 20.606 y guarda directo en Colación", async ({ page }) => {
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "pruebas@example.com" };
  let savedMeal: SavedMealPayload | undefined;

  await page.route(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`, async (route) => {
    await route.fulfill({
      json: {
        status: 1,
        product: {
          product_name_es: "Galletas Chocolate Demo",
          brands: "Costa",
          quantity: "40 g",
          nova_group: 4,
          ingredients_text: "Harina de trigo, azúcar, aceite vegetal, cacao",
          nutriments: {
            "energy-kcal_100g": 490,
            proteins_100g: 6,
            carbohydrates_100g: 65,
            fat_100g: 23,
            sugars_100g: 32,
            "saturated-fat_100g": 11,
            sodium_100g: 0.45,
          },
        },
      },
    });
  });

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
      return respond({ id: userId, full_name: "Usuario de prueba", objective: "lose_weight", ai_consent_at: "2026-01-01T00:00:00Z" });
    }
    if (pathname === "/rest/v1/goals") {
      return respond({ calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 });
    }
    if (pathname === "/rest/v1/barcode_products") {
      return respond(request.method() === "GET" ? null : {});
    }
    if (pathname === "/rest/v1/rpc/save_meal") {
      savedMeal = request.postDataJSON() as SavedMealPayload;
      return respond({ id: "meal-barcode-1" });
    }
    if (pathname === "/rest/v1/meals" && savedMeal) {
      const [item] = savedMeal.p_items;
      const outsideRange = url.searchParams.getAll("logged_at").some((range) =>
        range.startsWith("gte.") ? savedMeal!.p_logged_at < range.slice(4) :
        range.startsWith("lt.") && savedMeal!.p_logged_at >= range.slice(3),
      );
      return respond(outsideRange ? [] : [{
        id: "meal-barcode-1",
        user_id: userId,
        meal_type: savedMeal.p_meal_type,
        logged_at: savedMeal.p_logged_at,
        image_path: null,
        total_calories: item.calories,
        total_protein: item.protein,
        total_carbs: item.carbs,
        total_fat: item.fat,
        meal_items: [{ ...item, id: "item-barcode-1", food_name: item.food }],
      }]);
    }
    return respond([]);
  });

  await page.goto("/");
  await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
  await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();

  await page.goto("/meal/barcode");
  await page.getByRole("button", { name: "Modo ingreso manual" }).click();
  await page.getByLabel("Código de barras manual").fill(barcode);
  await page.getByRole("button", { name: "Buscar código de barras" }).click();

  await expect(page.getByText("Galletas Chocolate Demo")).toBeVisible();
  await expect(page.getByText("Mejor evitarlo para tu dieta")).toBeVisible();
  await expect(page.getByText(/AZÚCARES/i).first()).toBeVisible();

  await page.getByRole("button", { name: "Registrar que consumiste este producto" }).click();
  await page.getByRole("button", { name: "Registrar en Colación" }).click();
  await page.getByRole("button", { name: "Guardar en Colación" }).click();

  const snackCard = page.getByTestId("meal-card-snack");
  await expect(snackCard.getByText(/Galletas Chocolate Demo/)).toBeVisible();
  expect(savedMeal).toMatchObject({
    p_meal_type: "snack",
    p_items: [
      expect.objectContaining({
        food: expect.stringContaining("Galletas Chocolate Demo"),
        grams: 40,
      }),
    ],
  });
});
