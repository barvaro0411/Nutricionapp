import { Stack } from "expo-router";
import { OnboardingDraftProvider } from "@/components/profile/OnboardingDraft";
import { useAuthStore } from "@/stores/useAuthStore";

export default function OnboardingLayout() {
  const userId = useAuthStore(state => state.user?.id);
  return (
    <OnboardingDraftProvider key={userId}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="profile-setup" />
        <Stack.Screen name="goals-review" />
      </Stack>
    </OnboardingDraftProvider>
  );
}
