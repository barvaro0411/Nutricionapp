import { changeEntry, Draft, Measurement, series, toDraft, validateDraft } from "../bodyComposition";
import { combinePages, readReport } from "../compositionReader";

const draft: Draft = { date: "19/04/2026", source: "Balanza", fields: { weight: "65,25", muscle: "39.1" } };
const validate = (changes: Partial<Draft>) => validateDraft({ ...draft, ...changes }, "2026-05-01");

test("las fechas y decimales locales se conservan sin llenar campos vacíos", () => {
  const entry = validate({});
  expect(entry).toEqual({ date: "2026-04-19", source: "Balanza", values: { weight: 65.25, muscle: 39.1 } });
  expect(validate(toDraft(entry))).toEqual(entry);
  expect(validate({ fields: { waist: "90" } }).values).toEqual({ waist: 90 });
});

test.each<Partial<Draft>>([
  { date: "29/02/2026" }, { date: "02/05/2026" }, { date: "" }, { source: " " },
  { fields: {} }, { fields: { weight: "1e2" } }, { fields: { fatPercent: "100" } },
  { fields: { skeletal: "-23" } }, { fields: { weight: "75", muscle: "70", fatMass: "14" } },
  { fields: { weight: "75", fatPercent: "20", fatMass: "40" } },
])("rechaza datos inválidos %p", change => expect(() => validate(change)).toThrow());

test("ordena históricos sin duplicar ni mezclar fuentes, omite huecos y permite corregir fechas", () => {
  const a = validate({});
  const b = validate({ date: "20/04/2026", fields: { waist: "90" } });
  const c = validate({ date: "21/04/2026", fields: { weight: "64" } });
  const d = validate({ source: "InBody" });
  let history: Measurement[] = [];
  for (const entry of [d, b, c, a]) history = changeEntry(history, null, entry);
  expect(series(history, c, "weight")).toEqual([{ date: a.date, value: 65.25 }, { date: c.date, value: 64 }]);
  expect(series(history, a, "weight")).toHaveLength(1);
  expect(() => changeEntry(history, c, { ...a, source: "balanza" })).toThrow();
  expect(changeEntry(history, b, null)).not.toContain(b);
  expect(changeEntry(history, c, { ...c, date: "2026-04-24" })[0].date).toBe("2026-04-24");
});

test("extrae un informe en español con etiquetas, decimales y unidades independientes", () => {
  const read = readReport("InBody\nFecha 02.04.2026\nPeso (kg) 75,2 (60-85)\nMasa musculoesquelética 33,1 kg\nMasa grasa corporal 15,0 kg\nPGC 19,9 %\nTasa metabólica basal 1.660 kcal\nNivel de grasa visceral 6");
  expect(read).toEqual({ date: "2026-04-02", source: "InBody",
    values: { weight: 75.2, skeletal: 33.1, fatMass: 15, fatPercent: 19.9, bmr: 1660, visceral: 6 } });
});

test("acepta balanzas y otros equipos sin convertir masa muscular en músculo esquelético", () => {
  expect(readReport("2026-04-02\nWeight\n82.5 kg\nBody fat 23%\nMuscle mass 54 kg\nCintura 86 cm\nBody fat mass 18.9 kg"))
    .toEqual({ source: "", date: "2026-04-02", values: { weight: 82.5, fatPercent: 23, muscle: 54, waist: 86, fatMass: 18.9 } });
});

test("no inventa fechas ni medidas con unidades ambiguas, rangos, objetivos o lecturas contradictorias", () => {
  const read = readReport("Peso objetivo 72 kg\nPeso 140 lbs\nÁrea de grasa visceral 80 cm²\nCintura/cadera 0,87\nGrasa corporal 16\nMúsculo esquelético 40%\nPeso 61 kg\nPeso 65 kg\n02/04/2026\n15/04/2026");
  expect(read).toEqual({ kind: "multipleDates", source: "", date: "", values: {} });
  expect(readReport("InBody\nPeso 659\nMasa grasa corporal 94 kg").values).toEqual({});
});

test("combina las tres páginas en cualquier orden y excluye medidas históricas o de ejemplo", () => {
  const measurements = readReport("InBody\n12.04.2026\nPeso 72,5 kg\nPGC 18,5 %");
  const guide = readReport("InBody Lectura de resultados\n12.04.2026\nPeso 81,0 kg");
  const history = readReport("InBody Historial de Composición Corporal\n02.01.2025 ~ 12.04.2026\nPGC 22,5 %");
  expect(history.kind).toBe("history");
  expect(history.date).toBe(measurements.date);
  expect(guide.kind).toBe("guide");
  for (const pages of [[measurements, guide, history], [history, guide, measurements]]) {
    expect(combinePages(pages)).toMatchObject({ entry: measurements, notice: expect.stringContaining("3 páginas · 2 medidas") });
  }
});

test("combina datos complementarios de otros formatos y no suma duplicados", () => {
  const page = readReport("03/01/2026\nPeso 90 kg");
  const waist = readReport("Cintura 89 cm");
  expect(combinePages([page, waist, page])).toMatchObject({
    entry: { date: "2026-01-03", values: { weight: 90, waist: 89 } },
    notice: expect.stringContaining("sin fecha"),
  });
});

test("detiene la combinación entre evaluaciones con fechas distintas", () => {
  const a = readReport("05/01/2026\nPeso 62 kg");
  const b = readReport("04/01/2026\nCintura 81 cm");
  expect(combinePages([a, b])).toEqual({ error: expect.stringContaining("fechas distintas") });
});

test("una discrepancia queda en blanco aunque se repita un valor en otra página", () => {
  const a = readReport("Peso 62 kg\nCintura 81 cm");
  const b = readReport("Peso 65 kg");
  const result = combinePages([a, b, a]);
  if ("error" in result) throw new Error(result.error);
  expect(result.entry.values).toEqual({ waist: 81 });
  expect(result.notice).toContain("Peso (62 o 65 kg)");
});

test("identifica páginas ilegibles y conserva las lecturas válidas", () => {
  const a = readReport("Peso 62 kg");
  expect(combinePages([a, null])).toMatchObject({ entry: a, notice: expect.stringContaining("página 2") });
  expect(combinePages([null])).toHaveProperty("error");
});
