import { remainingNutrition, splitRemaining, sumNutrition } from "../nutritionMath";

const target = { calories: 2000, protein: 140, carbs: 220, fat: 65 };

test("el saldo se calcula con las comidas registradas sin sumar de nuevo la actividad", () => {
  const meals = [{ calories: 1200, protein: 90.5, carbs: 122, fat: 70 }];
  const balance = remainingNutrition(target, sumNutrition(meals));
  expect(balance).toEqual({ calories: 800, protein: 49.5, carbs: 98, fat: -5 });
  expect(splitRemaining(balance, 3)).toEqual({ calories: 267, protein: 16.5 });
  expect(splitRemaining({ ...balance, protein: -5 }, 1).protein).toBe(0);
  expect(() => splitRemaining(balance, 0)).toThrow();
});

test("no redondea la suma después de cada registro", () => {
  const small = { calories: 1.04, protein: 0.04, carbs: 0, fat: 0 };
  expect(sumNutrition([small, small, small]).protein).toBe(0.12);
});
