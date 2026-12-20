import React, { createContext, useContext, useState } from "react";
import type { DietaryRestriction, Goals, OnboardingProfile } from "@/types/profile";

type Draft = {
  profile: Omit<OnboardingProfile, "fullName">;
  goals?: Goals;
  dietaryRestrictions: DietaryRestriction[];
  customAllergies: string[];
  fromSettings: boolean;
};

type DraftState = { draft: Draft | null; setDraft: (value: Draft) => void };
const Context = createContext<DraftState | null>(null);

// Datos de salud solo en memoria mientras se revisan. Nunca en la URL o el historial web.
export function OnboardingDraftProvider({ children }: React.PropsWithChildren) {
  const [draft, setDraft] = useState<Draft | null>(null);
  return <Context.Provider value={{ draft, setDraft }}>{children}</Context.Provider>;
}

export function useOnboardingDraft() {
  const state = useContext(Context);
  if (!state) throw new Error("Falta el contexto de configuración de perfil.");
  return state;
}
