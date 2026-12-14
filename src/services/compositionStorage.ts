import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { Measurement, toDraft, validateDraft } from "@/utils/bodyComposition";

export const compositionKey = (userId: string) => "composition_v1_" + userId;

export async function readMeasurements(userId: string): Promise<Measurement[]> {
  const key = compositionKey(userId);
  const raw = Platform.OS === "web" ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
  if (!raw) return [];
  const entries: Measurement[] = JSON.parse(raw);
  // A failed read must never look like an empty history that can be overwritten.
  return entries.map(entry => {
    const parsed = validateDraft(toDraft(entry), "9999-12-31");
    if (entry.applied === true) parsed.applied = true;
    return parsed;
  });
}

export async function writeMeasurements(userId: string, entries: Measurement[]) {
  const key = compositionKey(userId);
  const raw = JSON.stringify(entries);
  if (Platform.OS === "web") {
    if (entries.length) localStorage.setItem(key, raw);
    else localStorage.removeItem(key);
  } else if (entries.length) {
    await SecureStore.setItemAsync(key, raw);
  } else {
    await SecureStore.deleteItemAsync(key);
  }
}
