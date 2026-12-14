import { changeEntry, Draft, Measurement, series, toDraft, validateDraft } from "../bodyComposition";
import { readReport } from "../compositionReader";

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
  expect(read).toEqual({ source: "", date: "", values: {} });
  expect(readReport("InBody\nPeso 659\nMasa grasa corporal 94 kg").values).toEqual({});
});
