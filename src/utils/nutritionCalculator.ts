import { Goals, OnboardingProfile } from "@/types/profile";

/**
 * Calcula la Tasa Metabólica Basal (BMR) usando la ecuación validada de Mifflin-St Jeor.
 * Hombres: BMR = (10 × peso_kg) + (6.25 × altura_cm) - (5 × edad) + 5
 * Mujeres: BMR = (10 × peso_kg) + (6.25 × altura_cm) - (5 × edad) - 161
 */
export function calculateBMR(
  weightKg: number,
  heightCm: number,
  age: number,
  gender: "male" | "female" | "other"
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (gender === "male") {
    return Math.round(base + 5);
  } else if (gender === "female") {
    return Math.round(base - 161);
  }
  // En caso de "other", usamos el promedio entre ambas fórmulas
  return Math.round(base - 78);
}

/**
 * Multiplicador de actividad física diaria
 */
export const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2, // Poco o ningún ejercicio (trabajo de escritorio)
  light: 1.375, // Ejercicio ligero 1-3 días a la semana
  moderate: 1.55, // Ejercicio moderado 3-5 días a la semana
  active: 1.725, // Ejercicio fuerte 6-7 días a la semana
  very_active: 1.9, // Trabajo físico duro o entrenamiento atlético intenso
} as const;

/**
 * Calcula el Gasto Energético Total Diario (TDEE)
 */
export function calculateTDEE(
  bmr: number,
  activityLevel: keyof typeof ACTIVITY_MULTIPLIERS
): number {
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel] || 1.2;
  return Math.round(bmr * multiplier);
}

/**
 * Calcula las metas de calorías y macronutrientes basadas en el perfil y objetivo.
 * - Bajar de peso: déficit moderado del 20% (máx 500 kcal).
 * - Mantener: 100% de TDEE.
 * - Subir masa muscular: superávit del 10% (~250-300 kcal).
 *
 * Reparto de macronutrientes:
 * - Proteína: 2.0 g/kg (alta saciedad y preservación de masa magra).
 * - Grasas: 28% de las calorías totales (1 g grasa = 9 kcal).
 * - Carbohidratos: el resto de las calorías (1 g carb = 4 kcal).
 */
export function calculateNutritionGoals(profile: OnboardingProfile): Goals {
  const bmr = calculateBMR(profile.weightKg, profile.heightCm, profile.age, profile.gender);
  const tdee = calculateTDEE(bmr, profile.activityLevel);

  let targetCalories = tdee;
  if (profile.objective === "lose_weight") {
    targetCalories = Math.max(1200, tdee - Math.min(500, Math.round(tdee * 0.2)));
  } else if (profile.objective === "gain_muscle") {
    targetCalories = Math.round(tdee * 1.1); // Superávit del 10%
  }

  targetCalories = Math.max(1200, Math.min(8000, targetCalories));

  return distributeMacros(targetCalories, profile.weightKg * 2.0);
}

export function distributeMacros(targetCalories: number, proteinG: number): Goals {
  const targetProteinG = Math.min(400, Math.round(proteinG), Math.floor(targetCalories * 0.5 / 4));
  const proteinCalories = targetProteinG * 4;

  // Grasas: 28% de calorías totales
  const fatCalories = targetCalories * 0.28;
  const targetFatG = Math.round(fatCalories / 9);

  // Carbohidratos: calorías restantes
  const remainingCalories = Math.max(0, targetCalories - (proteinCalories + targetFatG * 9));
  const targetCarbsG = Math.round(remainingCalories / 4);

  return {
    calories: targetCalories,
    proteinG: targetProteinG,
    carbsG: targetCarbsG,
    fatG: targetFatG,
  };
}

/**
 * Ajusta dinámicamente las metas nutricionales diarias sumando el gasto por actividad física.
 * Las calorías de actividad se añaden al presupuesto calórico diario.
 * Se prioriza la reposición de glucógeno aumentando principalmente los carbohidratos
 * (75% de las calorías activas a 4 kcal/g) y una porción moderada para recuperación muscular
 * en proteínas (15% a 4 kcal/g) y grasas (10% a 9 kcal/g).
 */
export function adjustGoalsForActivity(
  baseGoals: Goals,
  burnedCalories: number = 0
): Goals {
  const burned = Number.isFinite(burnedCalories) ? Math.max(0, Math.round(burnedCalories)) : 0;
  if (burned === 0) {
    return { ...baseGoals };
  }

  const adjustedCalories = Math.round(baseGoals.calories + burned);
  const extraCarbsG = Math.round((burned * 0.75) / 4);
  const extraProteinG = Math.round((burned * 0.15) / 4);
  const extraFatG = Math.round((burned * 0.10) / 9);

  return {
    calories: adjustedCalories,
    proteinG: baseGoals.proteinG + extraProteinG,
    carbsG: baseGoals.carbsG + extraCarbsG,
    fatG: baseGoals.fatG + extraFatG,
  };
}

/**
 * Recalcula metas nutricionales completas a partir del perfil y posibles actualizaciones
 * de peso o nivel de actividad.
 */
export function recalculateGoalsFromProfile(
  profile: OnboardingProfile,
  updates?: Partial<Pick<OnboardingProfile, "weightKg" | "activityLevel" | "objective">>
): Goals {
  return calculateNutritionGoals({
    ...profile,
    weightKg: updates?.weightKg ?? profile.weightKg,
    activityLevel: updates?.activityLevel ?? profile.activityLevel,
    objective: updates?.objective ?? profile.objective,
  });
}

export interface MacroCalorieCoherence {
  coherent: boolean;
  expectedCalories: number;
  declaredCalories: number;
  absoluteError: number;
  relativeError: number;
}

/**
 * Calcula las calorías teóricas según los factores de Atwater:
 * 4 kcal/g proteína + 4 kcal/g carbohidratos + 9 kcal/g grasas
 */
export function calculateAtwaterCalories(macros: {
  protein: number;
  carbs: number;
  fat: number;
}): number {
  const p = Number.isFinite(macros.protein) ? Math.max(0, macros.protein) : 0;
  const c = Number.isFinite(macros.carbs) ? Math.max(0, macros.carbs) : 0;
  const f = Number.isFinite(macros.fat) ? Math.max(0, macros.fat) : 0;
  return Math.round((4 * p + 4 * c + 9 * f) * 10) / 10;
}

/**
 * Valida que las calorías declaradas sean coherentes con 4×P + 4×C + 9×G dentro de una tolerancia.
 * Usa un margen mínimo absoluto (por defecto 25 kcal) para porciones pequeñas o alimentos con fibra.
 */
export function validateMacroCalorieCoherence(
  item: { calories: number; protein: number; carbs: number; fat: number },
  toleranceRatio = 0.15,
  minAbsToleranceKcal = 25
): MacroCalorieCoherence {
  const expectedCalories = calculateAtwaterCalories(item);
  const declaredCalories = Number.isFinite(item.calories) ? Math.max(0, Math.round(item.calories * 10) / 10) : 0;
  const absoluteError = Math.round(Math.abs(declaredCalories - expectedCalories) * 10) / 10;
  const denominator = Math.max(expectedCalories, declaredCalories, 1);
  const relativeError = Math.round((absoluteError / denominator) * 10000) / 10000;
  const allowedDelta = Math.max(minAbsToleranceKcal, expectedCalories * toleranceRatio);
  const coherent =
    (expectedCalories === 0 && declaredCalories <= minAbsToleranceKcal) ||
    absoluteError <= allowedDelta;

  return {
    coherent,
    expectedCalories,
    declaredCalories,
    absoluteError,
    relativeError,
  };
}

/**
 * Si las calorías declaradas se desvían de 4×P + 4×C + 9×G fuera de la tolerancia,
 * reconcilia las calorías al valor Atwater.
 */
export function reconcileMacroCalories<
  T extends { calories: number; protein: number; carbs: number; fat: number }
>(item: T, toleranceRatio = 0.15, minAbsToleranceKcal = 25): T & { atwaterAdjusted?: boolean } {
  const check = validateMacroCalorieCoherence(item, toleranceRatio, minAbsToleranceKcal);
  if (check.coherent || check.expectedCalories <= 0) {
    return { ...item };
  }
  return {
    ...item,
    calories: check.expectedCalories,
    atwaterAdjusted: true,
  };
}
