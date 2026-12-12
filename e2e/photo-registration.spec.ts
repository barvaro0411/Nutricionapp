import { getDateKey } from "../src/utils/dates";
import { expect, test } from "@playwright/test";

const userId = "8ae1505f-57b6-4d3d-b705-bfd3a2d12093";
const food = { food: "Arroz cocido", grams: 100, unit: "g", calories: 130, protein: 2.7, carbs: 28, fat: 0.3 };
const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR9sAAAAASUVORK5CYII=",
  "base64",
);

interface SavedMeal {
  p_meal_type: string;
  p_image_path: string;
  p_logged_at: string;
  p_items: (typeof food)[];
}

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Estas pruebas simulan el backend de la compilación local.");
test.use({ serviceWorkers: "block" });

for (const { button, capture, previousDay } of [
  { button: "Tomar Foto Ahora", capture: "environment", previousDay: false },
  { button: "Tomar Foto Ahora", capture: "environment", previousDay: true },
  { button: "Elegir de mi Galería", capture: null, previousDay: false },
  { button: "Elegir de mi Galería", capture: null, previousDay: true },
]) {
  test(`${button} (${previousDay ? "ayer" : "hoy"}): analiza, corrige la porción y muestra la comida guardada en el diario`, async ({ page }) => {
    let uploadedPath: string | undefined;
    let uploadedPhoto: Buffer | null = null;
    let savedMeal: SavedMeal | undefined;
    const mealId = "6ffe49a9-eb3f-442a-8b02-f2a89d3ff6a7";
    const user = { id: userId, aud: "authenticated", role: "authenticated", email: "pruebas@example.com" };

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
      if (pathname.startsWith("/storage/v1/object/meal_photos/")) {
        uploadedPath = pathname.slice("/storage/v1/object/meal_photos/".length);
        expect(uploadedPath).toMatch(new RegExp(`^${userId}/.+\\.jpg$`));
        expect(request.headers()["content-type"]).toBe("image/jpeg");
        uploadedPhoto = request.postDataBuffer();
        expect(uploadedPhoto?.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
        return respond({ Key: `meal_photos/${uploadedPath}` });
      }
      const signedPath = `/object/sign/meal_photos/${uploadedPath}`;
      if (uploadedPhoto && pathname === `/storage/v1${signedPath}`) {
        if (request.method() === "POST") return respond({ signedURL: `${signedPath}?token=prueba` });
        return route.fulfill({ body: uploadedPhoto, contentType: "image/jpeg" });
      }
      if (pathname === "/functions/v1/analyze-meal") {
        expect(request.postDataJSON()).toMatchObject({ image_path: uploadedPath, mode: "meal" });
        return respond({ success: true, data: { items: [food], meal_type_guess: "almuerzo" } });
      }
      if (pathname === "/rest/v1/rpc/save_meal") {
        savedMeal = request.postDataJSON() as SavedMeal;
        return respond({ id: mealId });
      }
      if (pathname === "/rest/v1/meals" && savedMeal) {
        const { p_items: [item], p_logged_at, p_image_path, p_meal_type } = savedMeal;
        const outsideRange = url.searchParams.getAll("logged_at").some((range) =>
          range.startsWith("gte.") ? p_logged_at < range.slice(4) :
          range.startsWith("lt.") && p_logged_at >= range.slice(3),
        );
        return respond(outsideRange ? [] : [{
          id: mealId, user_id: userId, logged_at: p_logged_at, image_path: p_image_path, meal_type: p_meal_type,
          total_calories: item.calories, total_protein: item.protein, total_carbs: item.carbs, total_fat: item.fat,
          meal_items: [{ ...item, id: "item-de-prueba", food_name: item.food }],
        }]);
      }
      return respond([]);
    });

    await page.goto("/");
    await page.getByPlaceholder("ejemplo@correo.cl").fill(user.email);
    await page.getByPlaceholder("Tu contraseña").fill("contraseña-de-prueba");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();
    const selected = new Date(`${getDateKey()}T12:00:00Z`);
    if (previousDay) {
      selected.setUTCDate(selected.getUTCDate() - 1);
      await page.getByRole("button", { name: "Día anterior" }).click();
      if (capture) await page.getByRole("tab", { name: "Registrar comida" }).click();
      else await page.getByRole("button", { name: "Añadir comida a este día" }).click();
      await expect(page.getByText(/Registrando para/)).toBeVisible();
    } else {
      await page.goto("/record");
    }
    await page.getByRole("button", { name: "Elegir Almuerzo" }).click();
    await page.getByRole("button", { name: "Registrar con foto de comida" }).click();

    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.getByText(button, { exact: true }).click(),
    ]);
    const actualCapture = await chooser.element().getAttribute("capture");
    expect(actualCapture).toBe(capture);
    await chooser.setFiles({ name: "plato.png", mimeType: "image/png", buffer: photo });

    const quantity = page.getByRole("textbox", { name: `Cantidad de ${food.food}` });
    await expect(quantity).toHaveValue("100");
    await quantity.fill("abc");
    await quantity.blur();
    await expect(quantity).toHaveValue("abc");
    await expect(page.getByText("Ingresa una cantidad válida", { exact: true })).toBeVisible();
    const save = page.getByRole("button", { name: "Guardar comida", exact: true });
    await save.click();
    await expect(page.getByText("Revisa las porciones", { exact: true })).toBeVisible();
    expect(savedMeal).toBeUndefined();
    await quantity.fill("150,5");
    await quantity.blur();
    await expect(quantity).toHaveValue("150,5");
    await save.click();

    const card = page.getByTestId("meal-card-almuerzo").filter({ visible: true });
    const lunch = card.getByRole("button", { name: "Editar registro de Almuerzo" });
    await expect(lunch.getByText(food.food, { exact: true })).toBeVisible();
    await expect(lunch.getByText("150,5 g", { exact: true })).toBeVisible();
    await expect(lunch.getByText("196 kcal", { exact: true })).toBeVisible();
    await expect(card.getByLabel("Foto de esta comida")).toBeVisible();
    expect(savedMeal).toMatchObject({
      p_meal_type: "almuerzo",
      p_image_path: uploadedPath,
      p_items: [{ food: food.food, grams: 150.5, calories: 195.7 }],
    });
    expect(getDateKey(new Date(savedMeal!.p_logged_at))).toBe(getDateKey(selected));
    await page.reload();
    await expect(lunch.getByText("150,5 g", { exact: true })).toBeVisible();
    await expect(card.getByLabel("Foto de esta comida")).toBeVisible();
  });
}
