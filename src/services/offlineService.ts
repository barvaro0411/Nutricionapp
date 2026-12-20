import { create } from "zustand";
import { Platform } from "react-native";
import {
  sessionQueue,
  QueueSession,
  removeQueuedMutation,
  updateQueuedMutation,
} from "./offlineQueueStore";

interface OfflineState {
  isOffline: boolean;
  pendingSyncCount: number;
  setIsOffline: (offline: boolean) => void;
  owner: string | null;
  incrementPendingSync: () => void;
  resetPendingSync: (owner?: string) => void;
}

export const useOfflineStore = create<OfflineState>((set) => ({
  isOffline: false,
  pendingSyncCount: 0,
  setIsOffline: (isOffline) => set({ isOffline }),
  owner: null,
  incrementPendingSync: () =>
    set((state) => ({ pendingSyncCount: state.pendingSyncCount + 1 })),
  resetPendingSync: (owner) => set({ owner: owner ?? null, pendingSyncCount: 0 }),
}));

/**
 * Actualiza el contador de mutaciones pendientes desde el almacén persistente
 */
export async function refreshPendingSyncCount(session: QueueSession) {
  const count = (await sessionQueue(session)).length;
  if (useOfflineStore.getState().owner === session.user.id) {
    useOfflineStore.setState({ pendingSyncCount: count });
  }
  return count;
}

async function replay(session: QueueSession) {
  let syncedCount = 0;
  for (const mutation of await sessionQueue(session)) {
    try {
      // La credencial nueva solo se usa en memoria y para este usuario.
      const response = await fetch(mutation.url, {
        method: mutation.method,
        headers: { ...mutation.headers, Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify(mutation.body),
      });
      if (response.ok) {
        await removeQueuedMutation(mutation.id);
        syncedCount++;
      } else {
        await updateQueuedMutation({
          ...mutation, attempts: mutation.attempts + 1, lastAttemptAt: Date.now(), error: String(response.status),
        });
        if (response.status === 401 || response.status === 429) break;
      }
    } catch {
      break;
    }
  }
  const pending = await refreshPendingSyncCount(session);
  return { success: !pending, syncedCount };
}

const activeSyncs = new Map<string, ReturnType<typeof replay>>();

export function syncOfflineQueueNow(session: QueueSession) {
  const id = session.user.id;
  const active = activeSyncs.get(id);
  if (active) return active;
  const task = replay(session)
    .catch(() => ({ success: false, syncedCount: 0 }))
    .finally(() => activeSyncs.delete(id));
  activeSyncs.set(id, task);
  return task;
}

export function listenToServiceWorkerSync(session: QueueSession, onComplete: (count: number) => void) {
  if (typeof navigator === "undefined" || !navigator.serviceWorker) return () => {};
  const handler = (event: MessageEvent) => {
    if (event.data?.type !== "NUTRICION_SYNC_COMPLETE") return;
    const count = Number(event.data.counts?.[session.user.id]) || 0;
    void refreshPendingSyncCount(session);
    if (count) onComplete(count);
  };
  navigator.serviceWorker.addEventListener("message", handler);
  return () => navigator.serviceWorker.removeEventListener("message", handler);
}

/**
 * Verifica la conectividad de forma segura tanto en Web/PWA como en móvil
 */
export async function checkConnectivity(): Promise<boolean> {
  // En Web / PWA, usamos la API nativa del navegador y verificamos origen propio
  if (Platform.OS === "web" || typeof window !== "undefined") {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return false;
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch("/favicon.ico", {
        method: "HEAD",
        cache: "no-store",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return res.ok;
    } catch {
      return typeof navigator !== "undefined" ? navigator.onLine : true;
    }
  }

  // En móvil nativo
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    const res = await fetch("https://clients3.google.com/generate_204", {
      method: "HEAD",
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return res.status === 204 || res.ok;
  } catch {
    return false;
  }
}
