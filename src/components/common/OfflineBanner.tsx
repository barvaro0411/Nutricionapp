import { invalidateMealQueries } from "@/utils/invalidateMealQueries";
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Platform, TouchableOpacity } from "react-native";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react-native";
import { useQueryClient } from "@tanstack/react-query";
import {
  useOfflineStore,
  checkConnectivity,
  listenToServiceWorkerSync,
  syncOfflineQueueNow,
  refreshPendingSyncCount,
} from "@/services/offlineService";
import { useAuthStore } from "@/stores/useAuthStore";
import { colors } from "@/constants/colors";

export function OfflineBanner() {
  const { isOffline, setIsOffline, pendingSyncCount } = useOfflineStore();
  const { session } = useAuthStore();
  const queryClient = useQueryClient();
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const refresh = React.useCallback((count: number) => {
    if (count < 1) return;
    setSyncNotice(`${count} ${count === 1 ? "registro sincronizado" : "registros sincronizados"}`);
    void invalidateMealQueries(queryClient);
    void queryClient.invalidateQueries({ queryKey: ["waterLogs"] });
  }, [queryClient]);

  const synchronize = React.useCallback(async () => {
    if (!session) return;
    const result = await syncOfflineQueueNow(session);
    if (useAuthStore.getState().user?.id === session.user.id) refresh(result.syncedCount);
  }, [refresh, session]);

  useEffect(() => {
    if (!syncNotice) return;
    const timer = setTimeout(() => setSyncNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [syncNotice]);

  useEffect(() => {
    setSyncNotice(null);
    useOfflineStore.getState().resetPendingSync(session?.user.id);
    if (!session) return;
    const unsubscribe = listenToServiceWorkerSync(session, refresh);
    const online = () => { setIsOffline(false); void synchronize(); };
    const offline = () => { setIsOffline(true); void refreshPendingSyncCount(session); };
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.addEventListener("online", online);
      window.addEventListener("offline", offline);
      if (navigator.onLine === false) offline();
      else online();
      return () => {
        unsubscribe();
        window.removeEventListener("online", online);
        window.removeEventListener("offline", offline);
      };
    }
    let mounted = true;
    const check = async () => {
      const connected = await checkConnectivity();
      if (!mounted) return;
      if (connected) online();
      else offline();
    };
    void check();
    const interval = setInterval(check, 15000);
    return () => { mounted = false; unsubscribe(); clearInterval(interval); };
  }, [session, refresh, synchronize, setIsOffline]);

  // Aviso de sincronización completada en segundo plano
  if (syncNotice) {
    return (
      <View style={styles.syncBanner}>
        <CheckCircle2 size={16} color="#15803D" />
        <Text style={styles.syncText}>{syncNotice}</Text>
      </View>
    );
  }

  // Si no está offline y no hay pendientes, ocultar
  if (!isOffline && pendingSyncCount === 0) return null;

  return (
    <View style={styles.banner}>
      {isOffline ? (
        <WifiOff size={18} color="#92400E" />
      ) : (
        <RefreshCw size={18} color="#92400E" />
      )}
      <View style={styles.textContainer}>
        <Text style={styles.title}>
          {isOffline ? "Modo Sin Conexión" : "Registros pendientes"}
        </Text>
        <Text style={styles.subtitle}>
          {isOffline
            ? pendingSyncCount > 0
              ? `${pendingSyncCount} registro${pendingSyncCount > 1 ? "s" : ""} guardado${pendingSyncCount > 1 ? "s" : ""} localmente. Se sincronizarán al volver la conexión.`
              : "Las comidas y el agua pendientes se sincronizan al volver a conectarte."
            : `${pendingSyncCount} sin confirmar. Reintenta con tu sesión activa.`}
        </Text>
      </View>
      {!isOffline && pendingSyncCount > 0 && (
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => void synchronize()}
          accessibilityRole="button"
          accessibilityLabel="Sincronizar ahora"
        >
          <Text style={styles.retryBtnText}>Sincronizar</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.warningLight,
    borderBottomWidth: 1,
    borderColor: colors.warning,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  syncBanner: {
    backgroundColor: colors.successLight,
    borderBottomWidth: 1,
    borderColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  syncText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.primaryDark,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
  },
  subtitle: {
    fontSize: 11,
    color: colors.warning,
    marginTop: 1,
  },
  retryBtn: {
    backgroundColor: colors.warning,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
});
