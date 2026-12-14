import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { getDateKey, getDayRange } from "@/utils/dates";

// Safari puede suspender temporizadores mientras la app está en segundo plano.
export function useChileToday() {
  const [today, setToday] = useState(() => getDateKey());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const key = getDateKey();
      setToday(key);
      const nextDay = Date.parse(getDayRange(key).end);
      timer = setTimeout(refresh, Math.max(1, nextDay - Date.now()));
    };
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
