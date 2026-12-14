import { expect, test, type Page } from "@playwright/test";
import { openTestDiary, user } from "./diarySession";

test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Las pruebas usan un perfil ficticio local.");
test.use({ serviceWorkers: "block", timezoneId: "America/Santiago" });

async function openComposition(page: Page) {
  await page.clock.setFixedTime(new Date("2026-09-10T12:00:00Z"));
  await openTestDiary(page);
  await page.getByRole("tab", { name: "Ver progreso" }).click();
  await page.getByRole("button", { name: "Composición corporal" }).click();
  await expect(page.getByText("Tu primera medición")).toBeVisible();
}

test("admite medidas parciales, edita, compara por fuente y persiste sin cambiar el diario", async ({ page }) => {
  await openComposition(page);
  const writes: string[] = [];
  page.on("request", r => { if (r.method() !== "GET" && r.url().includes("/rest/v1/")) writes.push(r.url()); });
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Ingresar a mano");
  await click("Balanza");
  await page.getByLabel("Fecha de medición").fill("31022026");
  await page.getByLabel("Grasa corporal (%)").fill("21,5");
  await click("Guardar medición");
  await expect(page.getByText(/Revisa la fecha/)).toBeVisible();
  await page.getByLabel("Fecha de medición").fill("01082026");
  await click("Guardar medición");
  await expect(page.getByText("21,5 %")).toBeVisible();
  await click("Ingresar a mano");
  await click("Balanza");
  await page.getByLabel("Grasa corporal (%)").fill("20.1");
  await click("Guardar medición");
  await expect(page.getByText(/-1,4 puntos porcentuales/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/-1,4 puntos porcentuales/)).toBeVisible();
  await click("Editar medición");
  await page.getByLabel("Grasa corporal (%)").fill("20");
  await click("Guardar medición");
  await expect(page.getByText(/-1,5 puntos porcentuales/)).toBeVisible();
  await click("Ingresar a mano");
  await click("Otra");
  await page.getByLabel("Nombre de la fuente").fill("Centro deportivo");
  await page.getByLabel("Grasa corporal (%)").fill("20,3");
  await click("Guardar medición");
  await expect(page.getByText(/El gráfico aparecerá/)).toBeVisible();
  page.once("dialog", d => d.accept());
  await click("Eliminar medición");
  await expect(page.getByText(/-1,5 puntos porcentuales/)).toBeVisible();
  await click("Volver");
  await expect(page.getByTestId("progress-logged-days")).toHaveText("0 / 7");
  expect(writes).toEqual([]);
});

async function choose(page: Page, name: string) {
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name }).click()]);
  return picker;
}

async function photo(page: Page, name: string, lines: string[]) {
  const img = await page.evaluate((lines) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1100;
    canvas.height = 440;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "48px sans-serif";
    ctx.fillStyle = "black";
    lines.forEach((s, i) => ctx.fillText(s, 65, 90 + i * 85));
    return canvas.toDataURL().split(",")[1];
  }, lines);
  return { name, mimeType: "image/png", buffer: Buffer.from(img, "base64") };
}

test("cámara y galería leen un informe genérico localmente y permiten corregirlo", async ({ page }) => {
  test.setTimeout(60000);
  await openComposition(page);
  const camera = await choose(page, "Tomar foto del informe");
  expect(await camera.element().getAttribute("capture")).toBe("environment");
  expect(camera.isMultiple()).toBe(false);
  await camera.setFiles([]);
  const uploads: string[] = [];
  page.on("request", req => { if (req.method() === "POST" || req.method() === "PUT") uploads.push(req.url()); });
  const picker = await choose(page, "Elegir fotos o capturas");
  expect(await picker.element().getAttribute("capture")).toBeNull();
  expect(picker.isMultiple()).toBe(true);
  await picker.setFiles(await photo(page, "prueba.png", ["Fecha 15/08/2026", "Peso 82,5 kg", "Cintura 86 cm", "Grasa corporal 22 %"]));
  await page.getByRole("button", { name: "Leer 1 página" }).click();
  await expect(page.getByText("Revisar medición")).toBeVisible({ timeout: 35000 });
  await expect(page.getByLabel("Fecha de medición")).toHaveValue("15/08/2026");
  await expect(page.getByLabel("Peso (kg)")).toHaveValue("82,5");
  await page.getByRole("button", { name: "Nutricionista" }).click();
  await page.getByLabel("Peso (kg)").fill("82,7");
  await page.getByRole("button", { name: "Guardar medición" }).click();
  await expect(page.getByText("82,7 kg")).toBeVisible();
  expect(uploads).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("data:image");
});

async function openPlan(page: Page, options: { scan?: boolean; prepare?: () => Promise<void> } = {}) {
  await openComposition(page);
  let profile = {
    id: user.id, full_name: "Prueba", current_weight_kg: 80, height_cm: 180,
    gender: "male", age: 31, activity_level: "moderate", objective: "maintain",
  };
  let goals = { calories: 2000, protein_g: 140, carbs_g: 220, fat_g: 65 };
  const writes: string[] = [];
  page.on("request", r => { if (r.method() !== "GET" && r.url().includes("/rest/v1/")) writes.push(r.url()); });
  await page.route("**/rest/v1/profiles?**", route => route.fulfill({ json: profile }));
  await page.route("**/rest/v1/goals?**", route => route.fulfill({ json: goals }));
  await page.route("**/rest/v1/rpc/complete_onboarding", route => {
    const body = route.request().postDataJSON();
    profile = { ...profile, ...body.p_profile };
    goals = body.p_goals;
    return route.fulfill({ json: profile });
  });
  await options.prepare?.();
  await page.reload();
  if (options.scan) {
    const picker = await choose(page, "Elegir fotos o capturas");
    await picker.setFiles([
      await photo(page, "01.png", ["Fecha 07/09/2026", "Peso 83,5 kg"]),
      await photo(page, "02.png", ["Skeletal muscle 37 kg", "Grasa corporal 18 %"]),
      await photo(page, "03.png", ["Metabolismo basal 1800 kcal"]),
    ]);
    await page.getByRole("button", { name: "Leer 3 páginas" }).click();
    await expect(page.getByText("Revisar medición")).toBeVisible({ timeout: 45000 });
    await expect(page.getByLabel("Peso (kg)")).toHaveValue("83,5");
    await expect(page.getByLabel("Metabolismo basal (kcal)")).toHaveValue("1800");
    await expect(page.getByLabel("Músculo esquelético (kg)")).toHaveValue("37");
  } else {
    await page.getByRole("button", { name: "Ingresar a mano" }).click();
    await page.getByLabel("Fecha de medición").fill("07092026");
    await page.getByLabel("Metabolismo basal (kcal)").fill("1800");
  }
  await page.getByRole("button", { name: "InBody", exact: true }).click();
  await page.getByLabel("Peso (kg)").fill("83,4");
  await page.getByRole("button", { name: "Guardar medición" }).click();
  await expect(page.getByText("¿Qué quieres lograr?")).toBeVisible();
  await page.getByRole("button", { name: "Ganar músculo" }).click();
  await expect(page.getByText("2930 kcal", { exact: true })).toBeVisible();
  return writes;
}

test("revisar y descartar la propuesta no escribe metas ni modifica el perfil", async ({ page }) => {
  const writes = await openPlan(page);
  await page.getByRole("button", { name: "Reducir grasa" }).click();
  await expect(page.getByText("2511 kcal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mantener peso" }).click();
  await expect(page.getByText("2790 kcal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Actividad habitual/ }).click();
  await page.getByRole("button", { name: "Activa", exact: true }).click();
  await expect(page.getByText("3105 kcal", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Solo conservar la medición" }).click();
  await expect(page.getByRole("button", { name: "Ajustar plan con esta medición" })).toBeVisible();
  expect(writes).toEqual([]);
});

test("tras leer tres páginas y corregir el peso, al confirmar actualiza el perfil y el diario", async ({ page }) => {
  test.setTimeout(75000);
  const writes = await openPlan(page, { scan: true });
  expect(writes).toEqual([]);
  const saved = page.waitForRequest(r => r.url().endsWith("rpc/complete_onboarding"));
  const logged = page.waitForRequest(r => r.url().includes("/weight_logs") && r.method() === "POST");
  await page.getByRole("button", { name: "Aplicar a mi perfil y diario" }).click();
  const payload = (await saved).postDataJSON();
  expect(payload.p_profile).toEqual({ age: 31, height_cm: 180, gender: "male", current_weight_kg: 83.4, objective: "gain_muscle", activity_level: "moderate" });
  expect(payload.p_goals).toMatchObject({ calories: 2930, protein_g: 150 });
  expect((await logged).postDataJSON()).toMatchObject({ logged_date: "2026-09-07", weight_kg: 83.4 });
  await page.getByRole("button", { name: "Ver mi diario" }).click();
  await expect(page.getByRole("button", { name: "Añadir comida a este día" })).toBeVisible();
  await page.getByRole("tab", { name: "Abrir perfil" }).click();
  await expect(page.getByText("2930", { exact: true })).toBeVisible();
  await expect(page.getByText(/37 kg de músculo esquelético/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("2930", { exact: true })).toBeVisible();
  expect(writes.filter(url => url.endsWith("rpc/complete_onboarding"))).toHaveLength(1);
});

test("conserva el día de carga y compara proteína solo de días registrados", async ({ page }) => {
  const base = { calories: 2000, proteinG: 140, carbsG: 220, fatG: 65, caloriesRange: "2000", carbsRange: "220", fatRange: "65" };
  const matchDay = { ...base, days: "Jueves", weekdays: [4], calories: 3200, caloriesRange: "3200", focus: "Carga" };
  let plan = {
    user: { fullName: "Prueba", heightCm: 180, currentWeightKg: 80, targetWeightKg: 85,
      objectiveTitle: "Mantener", objectiveDesc: "Mi plan" },
    dailyGoals: { standard: { ...base, days: "Resto", proteinRange: "140" }, matchDay, waterMl: 2500, waterRangeL: "2,5" },
    mealSchedule: [], weeklyRoutine: [], supplements: [], dailyChecklist: [],
  };
  await openPlan(page, { prepare: async () => {
    await page.route("**/rest/v1/personal_plans?**", route => route.fulfill({ json: { plan } }));
    await page.route("**/rest/v1/v_daily_totals?**", route => route.fulfill({ json: [
      { log_date: "2026-09-09", meal_count: 3, total_protein: 125 },
      { log_date: "2026-09-08", meal_count: 0, total_protein: 0 },
    ] }));
    await page.route("**/rest/v1/rpc/save_personal_plan", route => {
      const body = route.request().postDataJSON();
      expect(body.p_sync_goals).toBe(false);
      plan = body.p_plan;
      return route.fulfill({ json: { plan } });
    });
  } });
  await expect(page.getByText(/Hoy es día de carga.*3200 kcal/)).toBeVisible();
  await expect(page.getByText(/Son 25 g menos que la propuesta/)).toBeVisible();
  await page.getByRole("button", { name: "Aplicar a mi perfil y diario" }).click();
  await expect(page.getByText("Perfil y metas actualizados")).toBeVisible();
  expect(plan.dailyGoals.matchDay).toEqual(matchDay);
  expect(plan.dailyGoals.standard.calories).toBe(2930);
  expect(plan.user.currentWeightKg).toBe(83.4);
});

test("si falla el guardado de metas conserva el informe y permite reintentar", async ({ page }) => {
  const writes = await openPlan(page);
  await page.route("**/rest/v1/rpc/complete_onboarding", route =>
    route.fulfill({ status: 400, json: { message: "Error de prueba" } }), { times: 1 });
  const apply = page.getByRole("button", { name: "Aplicar a mi perfil y diario" });
  await apply.click();
  await expect(page.getByText(/No pudimos confirmar los cambios/)).toBeVisible();
  expect(writes).toHaveLength(1);
  await apply.click();
  await expect(page.getByText("Perfil y metas actualizados")).toBeVisible();
  await page.getByRole("button", { name: "Ver mis mediciones" }).click();
  await page.reload();
  await expect(page.getByText("83,4 kg", { exact: true })).toBeVisible();
});

test("bloquea una medición histórica si ya hay un pesaje posterior", async ({ page }) => {
  const writes = await openPlan(page);
  await page.route("**/rest/v1/weight_logs?**", route => route.fulfill({ json: [{ logged_date: "2026-09-09" }] }));
  await page.getByRole("button", { name: "Aplicar a mi perfil y diario" }).click();
  await expect(page.getByText(/Hay un pesaje más reciente/)).toBeVisible();
  expect(writes).toEqual([]);
});

test("selecciona tres fotos de una vez y guarda una sola medición tras la revisión", async ({ page }) => {
  test.setTimeout(75000);
  await openComposition(page);
  const files = [
    await photo(page, "01.png", ["Fecha 15/08/2026", "Peso 82,5 kg"]),
    await photo(page, "02.png", ["Cintura 86 cm", "Grasa corporal 22 %"]),
    await photo(page, "03.png", ["Fecha 15/08/2026", "Peso 82,5 kg"]),
  ];
  const picker = await choose(page, "Elegir fotos o capturas");
  await picker.setFiles(files);
  await expect(page.getByRole("button", { name: /Quitar página/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Leer 3 páginas" }).click();
  await expect(page.getByText("Revisar medición")).toBeVisible({ timeout: 45000 });
  await expect(page.getByLabel("Peso (kg)")).toHaveValue("82,5");
  await expect(page.getByLabel("Cintura (cm)")).toHaveValue("86");
  await page.getByRole("button", { name: "Nutricionista" }).click();
  await page.getByRole("button", { name: "Guardar medición" }).click();
  await expect(page.getByText("82,5 kg")).toBeVisible();
  await page.reload();
  await expect(page.getByText("86 cm")).toBeVisible();
  await expect(page.getByRole("button", { name: /15\/08\/2026/ })).toHaveCount(1);
});

test("agrega fotos de cámara una a una, cancela la lectura y separa fechas distintas", async ({ page }) => {
  test.setTimeout(75000);
  await openComposition(page);
  const a = await photo(page, "foto.png", ["Fecha 15/08/2026", "Peso 82,5 kg"]);
  const b = await photo(page, "foto.png", ["Fecha 12/07/2026", "Peso 78,5 kg"]);
  const c = await photo(page, "foto.png", ["Fecha 15/08/2026", "Cintura 86 cm"]);
  await (await choose(page, "Tomar foto del informe")).setFiles(a);
  for (const file of [b, c]) {
    const camera = await choose(page, "Tomar otra foto");
    expect(await camera.element().getAttribute("capture")).toBe("environment");
    await camera.setFiles(file);
  }
  const read = page.getByRole("button", { name: "Leer 3 páginas" });
  await read.click();
  await page.getByRole("button", { name: "Cancelar lectura" }).click();
  await read.click();
  await expect(page.getByText(/Hay fechas distintas/)).toBeVisible({ timeout: 45000 });
  await expect(page.getByRole("button", { name: "Guardar medición" })).toHaveCount(0);
  await page.getByRole("button", { name: "Quitar página 2" }).click();
  await page.getByRole("button", { name: "Leer 2 páginas" }).click();
  await expect(page.getByLabel("Fecha de medición")).toHaveValue("15/08/2026");
  await expect(page.getByLabel("Peso (kg)")).toHaveValue("82,5");
  await expect(page.getByLabel("Cintura (cm)")).toHaveValue("86");
  await page.getByRole("button", { name: "Cambiar o agregar fotos" }).click();
  await expect(page.getByRole("button", { name: /Quitar página/ })).toHaveCount(2);
});
