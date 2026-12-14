import { normalizeMealSearch, recentMealOptions } from "../recentMeals";

const reference = { source: "Catálogo Chileno", fdc_id: 23, description: "Leche", basis: "100ml" };
const milk = {
  food_name: "Leche", grams: 120.5, unit: "ml",
  calories: 60, carbs: 7, protein: 3, fat: 2, nutrition_reference: reference,
};
const row = {
  id: "original", meal_type: "desayuno", logged_at: "2026-12-01T13:00:00.000Z",
  image_path: "foto.jpg", notes: "Nota del original", meal_items: [milk],
};

describe("Comidas recientes", () => {
  it("copia cantidades y referencias sin el identificador, foto o notas del registro anterior", () => {
    const [entry] = recentMealOptions([row]);
    expect(entry.combo).toEqual({ title: "Leche", meal_type: "desayuno", items: [milk] });
    expect(entry.calories).toBe(60);
  });

  it("omite comidas incompletas y conserva el resto de la lista", () => {
    expect(recentMealOptions([
      { ...row, meal_items: [] }, null, { ...row, logged_at: "ayer" },
      { ...row, meal_items: [milk, { ...milk, grams: -2 }] }, row,
    ])).toHaveLength(1);
  });

  it("busca incluso en ingredientes fuera del título e ignora tildes", () => {
    const [entry] = recentMealOptions([{
      ...row, meal_items: [milk, milk, milk, { ...milk, food_name: "Plátano", unit: "g" }],
    }]);
    expect(entry.searchText).toContain(normalizeMealSearch(" PLATANO "));
  });
});
