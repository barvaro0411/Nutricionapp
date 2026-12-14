import { Measurement, MetricKey, metrics, parseDate, Values } from "./bodyComposition";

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

export function readReport(text: string): Measurement {
  const normal = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[ \t]+/g, " ").replace(/(\d)[ ]*([.,]) +(?=\d)/g, "$1$2");
  const inBody = /\bin\s?body\b|analisis musculo[- ]grasa/.test(normal);
  const dates = normal.split("\n").filter(line => !/nacimiento|birth/.test(line))
    .flatMap(line => line.match(/\b(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/g) ?? [])
    .map(parseDate).filter(Boolean);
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
    date: new Set(dates).size === 1 ? dates[0] : "",
    source: inBody ? "InBody" : "",
    values: results,
  };
}
