import { getDateKey, parseDecimal } from "./dates";

export const metrics = [
  { key: "weight", label: "Peso", unit: "kg", min: 30, max: 300 },
  { key: "skeletal", label: "Músculo esquelético", unit: "kg", min: 1, max: 200 },
  { key: "fatPercent", label: "Grasa corporal", unit: "%", min: 0.1, max: 99 },
  { key: "fatMass", label: "Masa grasa", unit: "kg", min: 0.1, max: 300 },
  { key: "muscle", label: "Masa muscular total", unit: "kg", min: 1, max: 300 },
  { key: "waist", label: "Cintura", unit: "cm", min: 20, max: 300 },
  { key: "visceral", label: "Grasa visceral", unit: "nivel", min: 0.1, max: 100 },
  { key: "bmr", label: "Metabolismo basal", unit: "kcal", min: 300, max: 8000 },
] as const;

export type MetricKey = typeof metrics[number]["key"];
export type Values = Partial<Record<MetricKey, number>>;
export type Measurement = { date: string; source: string; values: Values; applied?: true };
export type Draft = { date: string; source: string; fields: Partial<Record<MetricKey, string>> };
export const sources = ["Manual", "InBody", "Balanza", "Nutricionista"];
export const displayDate = (date: string) => date.split("-").reverse().join("/");
export const decimal = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

export function toDraft(entry: Measurement): Draft {
  const fields: Draft["fields"] = {};
  for (const { key } of metrics) {
    const value = entry.values[key];
    if (value !== undefined) fields[key] = decimal(value);
  }
  return { date: displayDate(entry.date), source: entry.source, fields };
}

export function parseDate(input: string) {
  const s = input.trim();
  const iso = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  const local = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const parts = iso ? iso.slice(1) : local?.slice(1).reverse();
  if (!parts) return "";
  const key = parts.map(n => n.padStart(2, "0")).join("-");
  const date = new Date(key + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : "";
}

export function validateDraft(draft: Draft, today = getDateKey()): Measurement {
  const date = parseDate(draft.date);
  if (!date || date < "1900-01-01") throw new Error("Revisa la fecha. Usa día, mes y año (DD/MM/AAAA).");
  if (date > today) throw new Error("La medición no puede tener una fecha futura.");
  const source = draft.source.trim().replace(/\s+/g, " ");
  if (!source || source.length > 32) throw new Error("Escribe el nombre de la fuente (hasta 32 caracteres).");
  const values: Values = {};
  for (const { key, label, unit, min, max } of metrics) {
    const raw = draft.fields[key]?.trim();
    if (!raw) continue;
    const n = parseDecimal(raw);
    if (!/^\d{1,4}([.,]\d{1,2})?$/.test(raw) || n < min || n > max) {
      throw new Error("Revisa " + label.toLowerCase() + ". Ingresa entre " + decimal(min) + " y " + max + " (" + unit + ").");
    }
    values[key] = n;
  }
  if (!Object.keys(values).length) throw new Error("Ingresa al menos una medida.");
  const { weight, skeletal, muscle, fatMass, fatPercent } = values;
  if (weight && Math.max(skeletal ?? 0, muscle ?? 0) + (fatMass ?? 0) > weight) {
    throw new Error("Revisa los kilos de músculo y grasa. Superan el peso registrado.");
  }
  if (weight && fatMass && fatPercent && Math.abs(weight * fatPercent / 100 - fatMass) > 0.5) {
    throw new Error("Los kilos de grasa no coinciden con el peso y el porcentaje. Revisa las unidades.");
  }
  return { date, source, values };
}

export const sameSource = (a: Measurement, b: Measurement) =>
  a.source.toLowerCase() === b.source.toLowerCase();
export const sameEntry = (a: Measurement, b: Measurement) => a.date === b.date && sameSource(a, b);

export function changeEntry(history: Measurement[], original: Measurement | null, next: Measurement | null) {
  const rest = original ? history.filter(item => !sameEntry(item, original)) : history;
  if (!next) return rest;
  if (rest.some(item => sameEntry(item, next))) {
    throw new Error("Ya hay una medición de esa fuente y fecha. Edítala desde el historial.");
  }
  return [next, ...rest].sort((a, b) => b.date.localeCompare(a.date));
}

// Compare only the same field, unit and source. Missing measurements stay missing.
export function series(history: Measurement[], selected: Measurement, key: MetricKey) {
  return history.filter(item => sameSource(item, selected) && item.date <= selected.date && item.values[key] !== undefined)
    .map(item => ({ date: item.date, value: item.values[key]! })).reverse();
}
