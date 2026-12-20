import { automaticGoalWarning } from "./goalEligibility";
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

type GoalInput = Omit<OnboardingProfile, "fullName">;

// Presets de la app, no una prescripción. El informe revisado puede aportar
// el metabolismo basal. El gasto habitual ya incluye el nivel de actividad.
export function calculateNutritionGoals(profile: GoalInput, basal?: number): Goals {
  const warning = automaticGoalWarning(profile);
  if (warning) throw new Error(warning);
  const bmr = basal ?? calculateBMR(profile.weightKg, profile.heightCm, profile.age, profile.gender);
  const maintenance = calculateTDEE(bmr, profile.activityLevel);
  const delta = profile.objective === "gain_muscle" ? maintenance * 0.05 :
    profile.objective === "lose_weight" ? -Math.min(maintenance * 0.1, 300) : 0;
  const rate = profile.activityLevel === "sedentary" ? 1.4 : profile.objective === "maintain" ? 1.6 : 1.8;
  return distributeMacros(Math.round(maintenance + delta), profile.weightKg * rate);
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

export {
  atwaterCalories as calculateAtwaterCalories,
  validateAtwaterCoherence as validateMacroCalorieCoherence,
  reconcileAtwaterNutrients as reconcileMacroCalories,
  type AtwaterValidationResult as MacroCalorieCoherence,
} from "./nutritionMath";
