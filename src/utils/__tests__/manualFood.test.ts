jest.mock("expo-crypto", () => ({ randomUUID: () => "test-request-id" }));
import { useMealReviewStore } from "@/stores/useMealReviewStore";
import { EMPTY_MANUAL_FOOD_DRAFT, readManualFood, type ManualFoodDraft } from "../manualFood";

const label: ManualFoodDraft = {
  ...EMPTY_MANUAL_FOOD_DRAFT, name: "Leche", unit: "ml", basis: "hundred",
  grams: "0,25 L", protein: "4", carbs: "5", fat: "2",
};

test("scales millilitres and estimates calories only when absent", () => {
  expect(readManualFood(label)).toMatchObject({
    estimated: true, item: { grams: 250, unit: "ml", protein: 10, carbs: 12.5, fat: 5, calories: 135 },
  });
  expect(readManualFood({ ...label, calories: "56" })).toMatchObject({ estimated: false, item: { calories: 140 } });
});

test("accepts label portions, decimal commas, kg and nutrients for the actual serving", () => {
  const draft = { ...label, name: "Pan", unit: "g" as const, grams: "0.125kg", protein: "3,4", calories: "120" };
  expect(readManualFood({ ...draft, basis: "label", reference: "50 g" })).toMatchObject({
    item: { grams: 125, calories: 300, protein: 8.5 },
  });
  expect(readManualFood({ ...draft, basis: "portion" })).toMatchObject({ item: { calories: 120, protein: 3.4 } });
});

test.each([{ grams: "90 g" }, { grams: "0" }, { protein: "" }, { fat: "-1" }, { carbs: "2g" },
  { calories: "12," }, { calories: "9".repeat(309) }, { basis: "label" as const, reference: "0" },
  { basis: "label" as const, reference: "2 kg" }])("rejects invalid labels %p", patch => {
  expect(readManualFood({ ...label, ...patch })).toHaveProperty("error");
});

test("retains label precision for a later quantity adjustment", () => {
  const parsed = readManualFood({ ...label, grams: "1", protein: "3,4" });
  if ("error" in parsed) throw new Error(parsed.error);
  const store = useMealReviewStore.getState();
  store.reset();
  store.addItem(parsed.item);
  store.updateItemGrams(0, 100);
  expect(store.getTotals().protein).toBe(3.4);
});
