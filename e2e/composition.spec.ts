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

test("cámara y galería leen un informe genérico localmente y permiten corregirlo", async ({ page }) => {
  test.setTimeout(60000);
  await openComposition(page);
  const chooser = async (name: string) => {
    const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name }).click()]);
    return picker;
  };
  const camera = await chooser("Tomar foto del informe");
  expect(await camera.element().getAttribute("capture")).toBe("environment");
  await camera.setFiles([]);
  const img = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1100;
    canvas.height = 440;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "48px sans-serif";
    ctx.fillStyle = "black";
    ["Fecha 15/08/2026", "Peso 82,5 kg", "Cintura 86 cm", "Grasa corporal 22 %"].forEach((s, i) => ctx.fillText(s, 65, 90 + i * 85));
    return canvas.toDataURL().split(",")[1];
  });
  const uploads: string[] = [];
  page.on("request", req => { if (req.method() === "POST" || req.method() === "PUT") uploads.push(req.url()); });
  const picker = await chooser("Elegir foto o captura");
  expect(await picker.element().getAttribute("capture")).toBeNull();
  await picker.setFiles({ name: "prueba.png", mimeType: "image/png", buffer: Buffer.from(img, "base64") });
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
