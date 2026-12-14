import React, { useState } from "react";
import { Text, View } from "react-native";
import { AppButton } from "@/components/common/AppUI";
import { CustomGoalsModal } from "@/components/profile/CustomGoalsModal";
import { colors } from "@/constants/colors";
import { useDailyNutrition } from "@/hooks/useDailyNutrition";
import { useAuthStore } from "@/stores/useAuthStore";
import { OnboardingProfileSchema } from "@/types/profile";
import { decimal } from "@/utils/bodyComposition";
import { calculateNutritionGoals } from "@/utils/nutritionCalculator";

export function GoalReview({ weight }: { weight: number }) {
  const profile = useAuthStore(state => state.profile);
  const { data } = useDailyNutrition();
  const [open, setOpen] = useState(false);
  const input = OnboardingProfileSchema.safeParse({
    fullName: profile?.full_name || "Usuario", age: profile?.age, gender: profile?.gender,
    heightCm: profile?.height_cm, activityLevel: profile?.activity_level,
    objective: profile?.objective, weightKg: weight,
  });
  if (!input.success || input.data.age < 18 || !data?.goal) return null;
  const suggested = calculateNutritionGoals(input.data);
  const goal = data.goal;
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 13, lineHeight: 19, color: colors.textSecondary }}>
        Puedes revisar tus metas con {decimal(weight)} kg y los datos de tu perfil. La propuesta usa el peso, sin ajustar por grasa o músculo.
      </Text>
      <AppButton title="Revisar metas con este peso" secondary onPress={() => setOpen(true)} />
      <CustomGoalsModal visible={open} onClose={() => setOpen(false)}
        initialCalories={goal.calories} initialProtein={goal.protein_g}
        initialCarbs={goal.carbs_g} initialFat={goal.fat_g} autoSuggested={suggested}
        calculationWeight={weight} />
    </View>
  );
}
