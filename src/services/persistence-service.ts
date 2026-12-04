/**
 * Persistência no navegador (`localStorage`) com validação Zod na leitura.
 * Registros corrompidos são descartados individualmente em vez de derrubar
 * todo o estado. Será o ponto de integração com as planilhas Excel (Passo 9).
 */
import {
  createInitialUserAccounts,
  INITIAL_USER_PREFERENCES,
} from "@/data/initial-data";
import {
  activityEventSchema,
  authenticatedSessionSchema,
  notificationStateSchema,
  parseArrayLenient,
  productSchema,
  shoppingListSchema,
  systemUserAccountSchema,
  userPreferencesSchema,
  wasteRecordSchema,
} from "@/lib/validators";
import type { AuthenticatedSession, SystemUserAccount } from "@/types/auth";
import type { Product } from "@/types/product";
import type { ShoppingList } from "@/types/shopping-list";
import type {
  ActivityEvent,
  NotificationState,
  UserPreferences,
  WasteRecord,
} from "@/types/waste-record";
import { computeListStatus } from "./shopping-service";

export const STORAGE_KEY = "despensa_mais_state_v2";
export const LEGACY_STORAGE_KEY = "despensa_mais_state_v1";
export const AUTH_SESSION_KEY = "despensa_mais_auth_session_v1";

export const MAX_ACTIVITIES = 20;

export interface PersistedState {
  products: Product[];
  shoppingLists: ShoppingList[];
  wasteRecords: WasteRecord[];
  activities: ActivityEvent[];
  preferences: UserPreferences;
  userAccounts: SystemUserAccount[];
  notificationState: NotificationState;
}

export const EMPTY_NOTIFICATION_STATE: NotificationState = {
  readIds: [],
  dismissedIds: [],
};

export function createEmptyState(): PersistedState {
  return {
    products: [],
    shoppingLists: [],
    wasteRecords: [],
    activities: [],
    preferences: INITIAL_USER_PREFERENCES,
    userAccounts: createInitialUserAccounts(),
    notificationState: EMPTY_NOTIFICATION_STATE,
  };
}

function safeParseJSON(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Lê e valida o estado salvo. Campos ausentes/corrompidos voltam ao padrão. */
export function loadPersistedState(): PersistedState {
  const base = createEmptyState();
  if (typeof window === "undefined") return base;

  try {
    const parsed = asRecord(safeParseJSON(window.localStorage.getItem(STORAGE_KEY)));

    if (!parsed) {
      // Migração limpa: descarta itens fictícios da v1 preservando contas.
      const legacy = asRecord(
        safeParseJSON(window.localStorage.getItem(LEGACY_STORAGE_KEY))
      );
      if (legacy) {
        const accounts = parseArrayLenient(systemUserAccountSchema, legacy.userAccounts);
        if (accounts) base.userAccounts = accounts;
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
      return base;
    }

    const products = parseArrayLenient(productSchema, parsed.products);
    const lists = parseArrayLenient(shoppingListSchema, parsed.shoppingLists);
    const waste = parseArrayLenient(wasteRecordSchema, parsed.wasteRecords);
    const activities = parseArrayLenient(activityEventSchema, parsed.activities);
    const accounts = parseArrayLenient(systemUserAccountSchema, parsed.userAccounts);
    const prefs = userPreferencesSchema
      .partial()
      .safeParse(asRecord(parsed.preferences) ?? {});
    const notif = notificationStateSchema.safeParse(parsed.notificationState);

    return {
      products: products ?? base.products,
      // Recalcula o status para corrigir listas salvas com status divergente.
      shoppingLists: (lists ?? base.shoppingLists).map((list) => ({
        ...list,
        status: computeListStatus(list.items),
      })),
      wasteRecords: waste ?? base.wasteRecords,
      activities: (activities ?? base.activities).slice(0, MAX_ACTIVITIES),
      preferences: prefs.success ? { ...base.preferences, ...prefs.data } : base.preferences,
      userAccounts: accounts ?? base.userAccounts,
      notificationState: notif.success ? notif.data : base.notificationState,
    };
  } catch {
    return base;
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora erros de escrita (modo privado, cota excedida etc.)
  }
}

function getSessionStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  if (window.sessionStorage) return window.sessionStorage;
  return window.localStorage ?? null;
}

export function loadSession(): AuthenticatedSession | null {
  if (typeof window === "undefined") return null;
  try {
    if (window.sessionStorage) {
      // Remove sessões antigas salvas permanentemente em localStorage.
      window.localStorage?.removeItem(AUTH_SESSION_KEY);
    }
    const storage = getSessionStorage();
    if (!storage) return null;
    const parsed = authenticatedSessionSchema.safeParse(
      safeParseJSON(storage.getItem(AUTH_SESSION_KEY))
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthenticatedSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage) {
      window.localStorage?.removeItem(AUTH_SESSION_KEY);
    }
    const storage = getSessionStorage();
    if (!storage) return;
    if (session) {
      storage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    } else {
      storage.removeItem(AUTH_SESSION_KEY);
    }
  } catch {
    // Ignora erros de armazenamento
  }
}
