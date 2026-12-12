import { expect, test } from "@playwright/test";

const userId = "8ae1505f-57b6-4d3d-b705-bfd3a2d12093";

const catalogRecipes = [
  {
    id: "rec-desayuno",
    title: "Avena Proteica con Fruta",
    description: "Desayuno equilibrado",
    meal_type: "desayuno",
    prep_time_minutes: 10,
    servings: 1,
    calories_per_serving: 380,
    protein_per_serving: 24,
    carbs_per_serving: 48,
    fat_per_serving: 9,
    instructions: ["Cocinar avena", "Servir con fruta"],
    image_url: null,
    recipe_ingredients: [
      { id: "i1", food_name: "Avena tradicional", grams: 60, calories: 220, protein: 8, carbs: 38, fat: 4 },
      { id: "i2", food_name: "Plátano", grams: 100, calories: 89, protein: 1.1, carbs: 23, fat: 0.3 },
    ],
  },
  {
    id: "rec-almuerzo",
    title: "Pollo a la Plancha con Arroz",
    description: "Almuerzo alto en proteína",
    meal_type: "almuerzo",
    prep_time_minutes: 25,
    servings: 1,
    calories_per_serving: 540,
    protein_per_serving: 45,
    carbs_per_serving: 56,
    fat_per_serving: 12,
    instructions: ["Asar pollo", "Servir con arroz"],
    image_url: null,
    recipe_ingredients: [
      { id: "i3", food_name: "Pechuga de pollo", grams: 160, calories: 264, protein: 49, carbs: 0, fat: 5.8 },
      { id: "i4", food_name: "Arroz blanco", grams: 80, calories: 276, protein: 5, carbs: 62, fat: 0.6 },
    ],
  },
  {
    id: "rec-cena",
    title: "Reineta con Ensalada Chilena",
    description: "Cena liviana",
    meal_type: "cena",
    prep_time_minutes: 20,
    servings: 1,
    calories_per_serving: 410,
    protein_per_serving: 38,
    carbs_per_serving: 20,
    fat_per_serving: 18,
    instructions: ["Cocinar reineta", "Preparar ensalada"],
    image_url: null,
    recipe_ingredients: [
      { id: "i5", food_name: "Reineta fresca", grams: 180, calories: 210, protein: 36, carbs: 0, fat: 6 },
      { id: "i6", food_name: "Tomate", grams: 150, calories: 27, protein: 1.3, carbs: 5.8, fat: 0.3 },
    ],
  },
  {
    id: "rec-snack",
    title: "Yogur Natural con Almendras",
    description: "Colación rápida",
    meal_type: "snack",
    prep_time_minutes: 3,
    servings: 1,
    calories_per_serving: 220,
    protein_per_serving: 14,
    carbs_per_serving: 15,
    fat_per_serving: 11,
    instructions: ["Mezclar y disfrutar"],
    image_url: null,
    recipe_ingredients: [
      { id: "i7", food_name: "Yogur natural", grams: 150, calories: 100, protein: 10, carbs: 10, fat: 2 },
      { id: "i8", food_name: "Almendras", grams: 20, calories: 120, protein: 4, carbs: 4, fat: 10 },
    ],
  },
];

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Estas pruebas simulan el backend de la compilación local.");
test.use({ serviceWorkers: "block" });

for (const offline of [false, true]) {
test(offline ? "reintenta una semana pendiente al recuperar la conexión" :
  "arma la semana automáticamente, sincroniza en Supabase y envía ingredientes a Compras", async ({ page, context }) => {
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "pruebas@example.com" };
  let disconnected = false;
  let persistedCloudPlan: Record<string, any> | null = offline ? {} : null;
  let upsertedShoppingPayload: { p_items: unknown[] } | undefined;
  let savedShoppingRows: Record<string, any>[] = [];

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
      return respond({ id: userId, full_name: "Usuario de prueba", dietary_restrictions: [], custom_allergies: [] });
    }
    if (pathname === "/rest/v1/goals") {
      return respond({ calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 });
    }
    if (pathname === "/rest/v1/recipes") {
      return respond(catalogRecipes);
    }
    if (pathname === "/rest/v1/user_recipes") {
      return respond([]);
    }
    if (pathname === "/rest/v1/weekly_meal_plans") {
      if (request.method() === "POST" || request.method() === "PATCH") {
        if (disconnected) return route.abort("internetdisconnected");
        const body = request.postDataJSON();
        const row = Array.isArray(body) ? body[0] : body;
        persistedCloudPlan = row?.plan ?? null;
        return respond(row);
      }
      return respond(persistedCloudPlan ? { plan: persistedCloudPlan } : null);
    }
    if (pathname === "/rest/v1/rpc/upsert_shopping_list_items") {
      upsertedShoppingPayload = request.postDataJSON() as { p_items: unknown[] };
      savedShoppingRows = (upsertedShoppingPayload.p_items || []).map((item: any, idx: number) => ({
        id: `shop-${idx}`,
        user_id: userId,
        name: item.name,
        normalized_key: item.normalized_key,
        quantity: item.quantity,
        unit: item.unit,
        category: item.category,
        checked: false,
        source_recipes: item.source_recipe ? [item.source_recipe] : [],
        created_at: "2026-12-11T12:00:00Z",
        updated_at: "2026-12-11T12:00:00Z",
      }));
      return respond(savedShoppingRows);
    }
    if (pathname === "/rest/v1/shopping_list_items") {
      return respond(savedShoppingRows);
    }
    return respond([]);
  });

  await page.goto("/");
  await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
  await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();

  await page.goto("/recipes/planner");
  await expect(page.getByText("Armar semana automática")).toBeVisible();

  if (offline) {
    await expect(page.getByText("Armar semana automática")).toBeEnabled();
    disconnected = true;
    await context.setOffline(true);
  }
  await page.getByText("Armar semana automática").click();
  await expect(page.getByText("Pollo a la Plancha con Arroz")).toBeVisible();
  if (offline) {
    await expect(page.getByText("Sincronización pendiente · Reintentar")).toBeVisible();
    expect(persistedCloudPlan).toEqual({});
    disconnected = false;
    await context.setOffline(false);
    await expect(page.getByText("Sincronización pendiente · Reintentar")).toBeHidden();
    await page.reload();
    await expect(page.getByText("28 comidas planificadas")).toBeVisible();
  }
  await expect.poll(() => persistedCloudPlan?.lun?.almuerzo?.title).toBe("Pollo a la Plancha con Arroz");
  expect(persistedCloudPlan?.lun?.almuerzo?.title).toBe("Pollo a la Plancha con Arroz");

  const sendBtn = page.getByText(/Enviar semana a Compras \(\d+ ingredientes\)/);
  await expect(sendBtn).toBeVisible();
  await sendBtn.click();

  await expect.poll(() => upsertedShoppingPayload?.p_items?.length ?? 0).toBeGreaterThan(0);
  await expect(page.getByRole("heading", { name: "Lista de Compras" })).toBeVisible();

  // Volver al planificador y confirmar hidratación desde weekly_meal_plans en la nube
  await page.goto("/recipes/planner");
  await expect(page.getByText("Pollo a la Plancha con Arroz")).toBeVisible();
});
}
