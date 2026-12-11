import { buildDailyClosingSummary } from "../dailyClosingUtils";

describe("Daily Closing Audio Summary (Coach IA)", () => {
  it("generates an encouraging script when the day has balanced calories and high protein", () => {
    const summary = buildDailyClosingSummary({
      userName: "Álvaro Pérez",
      consumedCalories: 1950,
      goalCalories: 2000,
      consumedProtein: 135,
      goalProtein: 140,
      waterMl: 2000,
      targetWaterMl: 2000,
      mealCount: 4,
    });

    expect(summary.headline).toContain("sobresaliente");
    expect(summary.spokenText).toContain("Hola Álvaro");
    expect(summary.spokenText).toContain("1950");
    expect(summary.spokenText).toContain("135 gramos de proteína");
  });

  it("handles days with zero logged meals kindly", () => {
    const summary = buildDailyClosingSummary({
      userName: "Paula",
      consumedCalories: 0,
      goalCalories: 1800,
      consumedProtein: 0,
      goalProtein: 110,
      waterMl: 0,
      targetWaterMl: 2000,
      mealCount: 0,
    });

    expect(summary.badgeText).toBe("Sin registros hoy");
    expect(summary.spokenText).toContain("Hola Paula");
  });
});
