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

test("revisar y descartar la propuesta no escribe metas ni modifica el perfil", async ({ page }) => {
  await openComposition(page);
  await page.route("**/rest/v1/profiles?**", route => route.fulfill({ json: {
    id: user.id, full_name: "Prueba", current_weight_kg: 80, height_cm: 180,
    gender: "male", age: 31, activity_level: "moderate", objective: "maintain",
  } }));
  await page.reload();
  const writes: string[] = [];
  page.on("request", r => { if (r.method() !== "GET" && r.url().includes("/rest/v1/")) writes.push(r.url()); });
  await page.getByRole("button", { name: "Ingresar a mano" }).click();
  await page.getByLabel("Peso (kg)").fill("83,4");
  await page.getByRole("button", { name: "Guardar medición" }).click();
  await page.getByRole("button", { name: "Revisar metas con este peso" }).click();
  await expect(page.getByText(/Propuesta con 83,4 kg/)).toBeVisible();
  const calories = page.getByLabel("Calorías diarias (kcal)");
  const original = await calories.inputValue();
  await page.getByText(/Cargar cálculo automático/).click();
  await expect(calories).not.toHaveValue(original);
  await page.getByRole("button", { name: "Cerrar editor de metas" }).click();
  await expect(page.getByText(/Propuesta con/)).toHaveCount(0);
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
