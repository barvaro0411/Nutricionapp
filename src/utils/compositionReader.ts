import { decimal, displayDate, Measurement, MetricKey, metrics, parseDate, Values } from "./bodyComposition";

const labels: [MetricKey, RegExp][] = [
  ["skeletal", /\b(?:masa (?:de )?)?(?:muscul(?:o|ar) ?esqueletic[ao]|skeletal muscle(?: mass)?|mme|smm)\b/],
  ["muscle", /\b(?:masa muscular(?: total)?|muscle mass)\b/],
  ["visceral", /\b(?:(?:nivel de )?grasa visceral|visceral fat(?: level)?)\b/],
  ["bmr", /\b(?:(?:tasa )?metabo(?:lismo|lica) basal|gasto energetico basal|basal metabolic rate|tmb|bmr)\b/],
  ["waist", /\b(?:perimetro (?:de )?cintura|cintura|waist(?: circumference)?)\b/],
  ["weight", /\b(?:peso(?: corporal| actual)?|(?:body )?weight)\b/],
  ["fatPercent", /\b(?:(?:porcentaje de |% (?:de )?)?grasa corporal|porcentaje de grasa|pgc|body fat(?! mass)(?: percentage)?|pbf)\b/],
  ["fatMass", /\b(?:masa (?:de )?grasa(?: corporal)?|masa adiposa|(?:body )?fat mass)\b/],
];

function parseRow(row: string): [MetricKey, number] | undefined {
  // Never interpret reference ranges, segmental values, goals or different units as measurements.
  if (/\b(?:ideal|objetivo|control|meta|target|brazo|pierna|tronco|derech[ao]|izquierd[ao]|relacion|cadera|area|cm2|lbs?|libras?|kj|inches|pulgadas)\b|cm²/.test(row)) return;
  const label = labels.find(([, re]) => re.test(row));
  if (!label) return;
  const [metric, re] = label;
  let key = metric;
  const suffix = row.split(re)[1];
  const mass = /\bkg\b/.test(row);
  const percent = row.includes("%") || /\b(?:porcentaje|percentage|pgc|pbf)\b/.test(row);
  if (key === "fatPercent" || key === "fatMass") {
    if (mass && percent) return;
    if (percent && /\b(?:fat mass|masa (?:de )?grasa)\b/.test(row)) return;
    if (mass || /\b(?:fat mass|masa (?:de )?grasa)\b/.test(row)) key = "fatMass";
    else if (percent) key = "fatPercent";
    else if (key !== "fatMass") return;
  } else if (percent || (mass && ["visceral", "waist", "bmr"].includes(key))) return;
  if ((/\bcm\b/.test(row) && key !== "waist") || (/\bkcal\b/.test(row) && key !== "bmr")) return;
  const cleaned = suffix.replace(/\(\s*\d.*$/, "").trim();
  const match = cleaned.match(/^[\s:;=|()%]*(?:kg|kcal(?:\/dia)?|cm|nivel|level|%)?[\s:;=|()%]*(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:kg|%|cm|kcal(?:\/dia)?|nivel|level)?[.)\s]*$/);
  if (!match) return;
  const raw = match[1];
  if (/[.,]\d{3}$/.test(raw) && key !== "bmr") return;
  const value = Number(key === "bmr" && /^\d[.,]\d{3}$/.test(raw) ? raw.replace(/[.,]/, "") : raw.replace(",", "."));
  return [key, value];
}

export type ScannedPage = Measurement & { kind?: "history" | "guide" | "multipleDates" };

export function readReport(text: string): ScannedPage {
  const normal = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[ \t]+/g, " ").replace(/(\d)[ ]*([.,]) +(?=\d)/g, "$1$2");
  const inBody = /\bin\s?body\b|analisis musculo[- ]grasa/.test(normal);
  const dates = normal.split("\n").filter(line => !/nacimiento|birth/.test(line))
    .flatMap(line => line.match(/\b(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/g) ?? [])
    .map(parseDate).filter(Boolean);
  // These sheets contain examples or prior results. Only use their headers
  // to verify the exam date. History headers list a start and end date.
  const title = normal.slice(0, 190);
  if (/historial de (?:la )?composicion corporal|body composition history/.test(title)) {
    return { kind: "history", source: inBody ? "InBody" : "", date: dates.length === 2 ? dates[1] : "", values: {} };
  }
  if (inBody && /lectura de resultados|results? interpretation/.test(title)) {
    return { kind: "guide", source: "InBody", date: dates.length === 1 ? dates[0] : "", values: {} };
  }
  if (new Set(dates).size > 1) return { kind: "multipleDates", source: inBody ? "InBody" : "", date: "", values: {} };
  const rows = normal.split("\n").map(s => s.trim()).filter(Boolean);
  const results: Values = {};
  const ambiguous = new Set<MetricKey>();
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i];
    const pair = parseRow(line) || (!/\d/.test(line) && rows[i + 1] && /^\d/.test(rows[i + 1])
      ? parseRow(line + " " + rows[i + 1]) : undefined);
    if (!pair) continue;
    const [key, value] = pair;
    const { min, max } = metrics.find(m => m.key === key)!;
    if (value < min || value > max) continue;
    // In printed InBody charts a missing decimal separator can turn 9,4 into 94.
    if (inBody && !["visceral", "bmr"].includes(key) && !/\d[.,]\d/.test(line)) continue;
    if (results[key] !== undefined && results[key] !== value) ambiguous.add(key);
    results[key] = value;
  }
  for (const key of ambiguous) delete results[key];
  return {
    date: dates[0] ?? "",
    source: inBody ? "InBody" : "",
    values: results,
  };
}

type ReportResult = { entry: Measurement; notice: string } | { error: string };

export function combinePages(pages: (ScannedPage | null)[]): ReportResult {
  const readable = pages.filter((page): page is ScannedPage => page !== null);
  if (!readable.length) return { error: "No se pudo leer el informe. Prueba con fotos nítidas o ingresa las medidas a mano." };
  const dates = new Set(readable.map(p => p.date).filter(Boolean));
  if (dates.size > 1) {
    return { error: "Hay fechas distintas (" + [...dates].map(displayDate).join(" y ") +
      "). Quita las páginas que correspondan a otra evaluación." };
  }

  const values: Values = {};
  const notes: string[] = [];
  const conflicts: string[] = [];
  for (const { key, label, unit } of metrics) {
    const options = new Set(readable.map(p => p.values[key]).filter((v): v is number => v !== undefined));
    if (options.size === 1) values[key] = [...options][0];
    if (options.size > 1) conflicts.push(label + " (" + [...options].map(decimal).join(" o ") + " " + unit + ")");
  }
  const count = Object.keys(values).length;
  const source = readable.find(p => p.source)?.source ?? "";
  const date = [...dates][0] ?? "";
  if (pages.length > 1) {
    notes.push(pages.length + " páginas · " + count + (count === 1 ? " medida." : " medidas."));
    if (readable.some(p => p.kind === "history" || p.kind === "guide")) {
      notes.push("El historial y las explicaciones no añaden medidas.");
    }
    if (date && readable.some(p => !p.date && Object.keys(p.values).length)) {
      notes.push("Confirma que las páginas sin fecha sean de esta evaluación.");
    }
  }
  pages.forEach((p, i) => {
    if (!p) notes.push("No se pudo leer la página " + (i + 1) + ".");
    if (p?.kind === "multipleDates") notes.push("Omitimos la página " + (i + 1) + " porque contiene varias fechas.");
  });
  if (conflicts.length) notes.push("Revisa los datos que difieren entre páginas. Dejamos en blanco " + conflicts.join(", ") + ".");
  if (count) notes.push("Revisa cada valor antes de guardar.");
  else if (!conflicts.length) notes.push("Faltan las medidas. Agrega la página de resultados o completa los datos a mano.");
  if (!date) notes.push("Indica la fecha del informe.");
  if (!source) notes.push("Elige la fuente.");
  return { entry: { date, source, values }, notice: notes.join(" ") };
}
