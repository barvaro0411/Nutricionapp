export function automaticGoalWarning(profile: {
  age: number;
  weightKg: number;
  heightCm: number;
  objective: string;
}): string | null {
  if (profile.age < 18) return "Para menores de 18 años, ingresa las metas indicadas por tu profesional de salud.";
  const bmi = profile.weightKg / ((profile.heightCm / 100) ** 2);
  if (profile.objective === "lose_weight" && (profile.age < 20 || bmi < 18.5)) {
    return "Para este perfil no sugerimos un déficit automático. Revisa tus metas con un profesional.";
  }
  return null;
}
