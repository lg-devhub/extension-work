"use client";

/**
 * DespensaProvider — orquestrador de estado da aplicação.
 *
 * As regras de negócio vivem em funções puras de `src/services/`; este hook
 * apenas: (1) mantém o estado React, (2) chama os serviços, (3) registra
 * atividades/toasts e (4) persiste via `persistence-service`.
 *
 * O estado de dados é mantido em um único objeto espelhado em `dataRef`,
 * garantindo que ações disparadas em sequência (no mesmo tick) sempre operem
 * sobre o estado mais recente, sem closures desatualizadas.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { INITIAL_USER_PREFERENCES } from "@/data/initial-data";
import { formatQuantity, getTodayISO } from "@/lib/formatters";
import { generateId } from "@/lib/id";
import {
  applyNotificationState,
  dismiss,
  generateNotifications,
  markAsRead,
  markAsUnread,
  pruneNotificationState,
  summarizeNotifications,
  type NotificationSummary,
} from "@/lib/notifications-engine";
import { userPreferencesUpdateSchema, getFirstZodMessage } from "@/lib/validators";
import * as authService from "@/services/auth-service";
import * as excelClient from "@/services/excel-client-service";
import * as inventoryService from "@/services/inventory-service";
import {
  createEmptyState,
  EMPTY_NOTIFICATION_STATE,
  loadPersistedState,
  loadSession,
  MAX_ACTIVITIES,
  savePersistedState,
  saveSession,
  type PersistedState,
} from "@/services/persistence-service";
import * as shoppingService from "@/services/shopping-service";
import * as wasteService from "@/services/waste-service";
import type {
  ExcelDataSnapshot,
  ExcelStorageMode,
  ExcelSyncStatus,
} from "@/types/api";
import type { AuthenticatedSession, SystemUserAccount } from "@/types/auth";
import type { Product, ProductFormValues, StorageLocation } from "@/types/product";
import type { ShoppingList, ShoppingListItem } from "@/types/shopping-list";
import type {
  ActivityEvent,
  AppNotification,
  UserPreferences,
  WasteRecord,
} from "@/types/waste-record";

export interface ToastFeedback {
  id: string;
  title: string;
  description?: string;
  variant?: "success" | "warning" | "danger" | "info";
}

export interface ActionResult {
  success: boolean;
  error?: string;
}

type ShoppingItemInput = shoppingService.ShoppingListItemInput;

export interface DespensaMetrics {
  totalProducts: number;
  expiringSoonCount: number;
  expiredCount: number;
  outOfStockCount: number;
  lowStockCount: number;
  wasteReductionPct: number;
  utilizationRatePct: number;
  totalInventoryValueBRL: number;
  totalWasteLossBRL: number;
}

interface DespensaContextValue {
  products: Product[];
  shoppingLists: ShoppingList[];
  wasteRecords: WasteRecord[];
  activities: ActivityEvent[];
  notifications: AppNotification[];
  notificationSummary: NotificationSummary;
  unreadNotificationCount: number;
  preferences: UserPreferences;
  userAccounts: SystemUserAccount[];
  currentSession: AuthenticatedSession | null;
  toasts: ToastFeedback[];
  isHydrated: boolean;
  syncStatus: ExcelSyncStatus;
  lastSyncedAt: string | null;
  storageMode: ExcelStorageMode;
  syncError: string | null;
  globalSearchQuery: string;
  setGlobalSearchQuery: (query: string) => void;
  metrics: DespensaMetrics;
  login: (email: string, password: string) => ActionResult;
  logout: () => void;
  createUserAccount: (payload: {
    name: string;
    email: string;
    password: string;
  }) => ActionResult;
  deleteUserAccount: (userId: string) => void;
  addProduct: (values: ProductFormValues) => Product | null;
  updateProduct: (id: string, values: ProductFormValues) => void;
  deleteProduct: (id: string) => void;
  adjustProductQuantity: (id: string, delta: number) => void;
  markProductDepleted: (id: string) => void;
  createShoppingList: (payload: {
    name: string;
    description?: string;
    items?: ShoppingItemInput[];
  }) => ShoppingList | null;
  deleteShoppingList: (listId: string) => void;
  addItemToShoppingList: (listId: string, item: ShoppingItemInput) => void;
  updateShoppingListItem: (
    listId: string,
    itemId: string,
    updates: Partial<ShoppingListItem>
  ) => void;
  removeShoppingListItem: (listId: string, itemId: string) => void;
  toggleShoppingListItemPurchased: (listId: string, itemId: string) => void;
  convertPurchasedItemsToInventory: (
    listId: string,
    options?: { location?: StorageLocation; shelfLifeDays?: number }
  ) => number;
  addProductToShoppingListQuick: (product: Product) => void;
  recordWaste: (payload: Omit<WasteRecord, "id">, deductFromProductId?: string) => void;
  deleteWasteRecord: (id: string) => void;
  markNotificationAsRead: (id: string) => void;
  markNotificationAsUnread: (id: string) => void;
  markAllNotificationsAsRead: () => void;
  dismissNotification: (id: string) => void;
  clearReadNotifications: () => void;
  updatePreferences: (updates: Partial<UserPreferences>) => ActionResult;
  clearAllData: () => void;
  exportDataExcel: () => Promise<ActionResult>;
  exportAccountsExcel: () => Promise<ActionResult>;
  importDataExcel: (file: File) => Promise<ActionResult>;
  importAccountsExcel: (file: File) => Promise<ActionResult>;
  refreshFromDatabase: () => Promise<ActionResult>;
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastFeedback, "id">) => void;
}

const DespensaContext = createContext<DespensaContextValue | null>(null);

function extractDataSnapshot(state: PersistedState): ExcelDataSnapshot {
  return {
    products: state.products,
    shoppingLists: state.shoppingLists,
    wasteRecords: state.wasteRecords,
    activities: state.activities,
    preferences: state.preferences,
    notificationState: state.notificationState,
  };
}

function serializeDataSnapshot(state: PersistedState): string {
  return JSON.stringify(extractDataSnapshot(state));
}

function serializeAccounts(accounts: SystemUserAccount[]): string {
  return JSON.stringify(accounts);
}

function withSessionProfile(
  preferences: UserPreferences,
  session: AuthenticatedSession | null
): UserPreferences {
  if (!session) return preferences;
  return {
    ...preferences,
    userName: session.name,
    userEmail: session.email,
    userRole: authService.ROLE_LABELS[session.role],
  };
}

export function DespensaProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedState>(createEmptyState);
  const dataRef = useRef<PersistedState>(data);
  const [currentSession, setCurrentSession] = useState<AuthenticatedSession | null>(null);
  const sessionRef = useRef<AuthenticatedSession | null>(null);
  const [toasts, setToasts] = useState<ToastFeedback[]>([]);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [isHydrated, setIsHydrated] = useState(false);
  const [syncStatus, setSyncStatus] = useState<ExcelSyncStatus>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<ExcelStorageMode>("browser-vercel");
  const [syncError, setSyncError] = useState<string | null>(null);

  // Relógio de data: recalcula validades/notificações na virada do dia.
  const [today, setToday] = useState(getTodayISO);
  const toastTimers = useRef<Map<string, number>>(new Map());
  const isRemoteReadyRef = useRef(false);
  const localMutationCountRef = useRef(0);
  const lastSyncedDataJsonRef = useRef("");
  const lastSyncedAccountsJsonRef = useRef("");

  const commit = useCallback((updater: (prev: PersistedState) => PersistedState) => {
    const next = updater(dataRef.current);
    if (next === dataRef.current) return;
    localMutationCountRef.current += 1;
    dataRef.current = next;
    setData(next);
  }, []);

  const commitSession = useCallback((session: AuthenticatedSession | null) => {
    sessionRef.current = session;
    setCurrentSession(session);
    saveSession(session);
  }, []);

  // ---------------------------------------------------------------- Hydration
  useEffect(() => {
    const loaded = loadPersistedState();
    const accounts = authService.ensureAdminAccount(loaded.userAccounts);
    const session = authService.resolveSession(loadSession(), accounts);
    const hydrated: PersistedState = {
      ...loaded,
      userAccounts: accounts,
      preferences: withSessionProfile(loaded.preferences, session),
    };
    dataRef.current = hydrated;
    setData(hydrated);
    sessionRef.current = session;
    setCurrentSession(session);
    saveSession(session);
    setIsHydrated(true);

    let cancelled = false;
    const mutationCountAtStart = localMutationCountRef.current;

    const bootstrapExcelSync = async () => {
      setSyncStatus("syncing");
      const [dataRes, accountsRes] = await Promise.all([
        excelClient.fetchLocalDataDatabase(),
        excelClient.fetchLocalAccountsDatabase(),
      ]);

      if (cancelled) return;

      const serverMode =
        (dataRes.success ? dataRes.data.mode : null) ??
        (accountsRes.success ? accountsRes.data.mode : null) ??
        "vercel-serverless";

      const hasServerPersistence =
        serverMode === "local-disk" || serverMode === "vercel-blob";

      if (!hasServerPersistence) {
        setStorageMode("browser-vercel");
        lastSyncedDataJsonRef.current = serializeDataSnapshot(dataRef.current);
        lastSyncedAccountsJsonRef.current = serializeAccounts(dataRef.current.userAccounts);
        isRemoteReadyRef.current = true;
        setSyncStatus("synced");
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
        return;
      }

      setStorageMode(serverMode === "vercel-blob" ? "vercel-blob" : "local-excel");

      const hadConcurrentEdit = localMutationCountRef.current !== mutationCountAtStart;
      let nextState = dataRef.current;
      let stateChanged = false;
      let latestUpdatedAt: string | null = null;
      let needBootstrapDataWrite = false;
      let needBootstrapAccountsWrite = false;

      if (!hadConcurrentEdit && accountsRes.success && accountsRes.data.exists && accountsRes.data.userAccounts) {
        const syncedAccounts = authService.ensureAdminAccount(accountsRes.data.userAccounts);
        nextState = { ...nextState, userAccounts: syncedAccounts };
        stateChanged = true;
        latestUpdatedAt = accountsRes.data.updatedAt ?? latestUpdatedAt;
      } else {
        needBootstrapAccountsWrite = true;
      }

      if (!hadConcurrentEdit && dataRes.success && dataRes.data.exists && dataRes.data.snapshot) {
        const snap = dataRes.data.snapshot;
        nextState = {
          ...nextState,
          products: snap.products,
          shoppingLists: snap.shoppingLists,
          wasteRecords: snap.wasteRecords,
          activities: snap.activities,
          preferences: snap.preferences,
          notificationState: snap.notificationState ?? EMPTY_NOTIFICATION_STATE,
        };
        stateChanged = true;
        latestUpdatedAt = dataRes.data.updatedAt ?? latestUpdatedAt;
      } else {
        needBootstrapDataWrite = true;
      }

      if (stateChanged) {
        const resolvedSession = authService.resolveSession(
          sessionRef.current,
          nextState.userAccounts
        );
        nextState = {
          ...nextState,
          preferences: withSessionProfile(nextState.preferences, resolvedSession),
        };
        dataRef.current = nextState;
        setData(nextState);
        sessionRef.current = resolvedSession;
        setCurrentSession(resolvedSession);
        saveSession(resolvedSession);
        savePersistedState(nextState);
      }

      let syncFailedMessage: string | null = null;

      if (needBootstrapAccountsWrite) {
        const writeAcc = await excelClient.syncAccountsDatabase(
          dataRef.current.userAccounts,
          sessionRef.current?.role
        );
        if (cancelled) return;
        if (writeAcc.success) {
          latestUpdatedAt = writeAcc.data.updatedAt;
        } else {
          syncFailedMessage = writeAcc.error;
        }
      }

      if (needBootstrapDataWrite) {
        const writeData = await excelClient.syncDataDatabase(
          extractDataSnapshot(dataRef.current)
        );
        if (cancelled) return;
        if (writeData.success) {
          latestUpdatedAt = writeData.data.updatedAt;
        } else {
          syncFailedMessage = syncFailedMessage ?? writeData.error;
        }
      }

      if (cancelled) return;

      lastSyncedDataJsonRef.current = serializeDataSnapshot(dataRef.current);
      lastSyncedAccountsJsonRef.current = serializeAccounts(dataRef.current.userAccounts);
      isRemoteReadyRef.current = true;

      if (syncFailedMessage) {
        setSyncStatus("error");
        setSyncError(syncFailedMessage);
      } else {
        setSyncStatus("synced");
        setLastSyncedAt(latestUpdatedAt ?? new Date().toISOString());
        setSyncError(null);
      }
    };

    void bootstrapExcelSync();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    savePersistedState(data);
  }, [isHydrated, data]);

  // --------------------------------------------------- Auto-Sync Excel (Dados)
  useEffect(() => {
    if (!isHydrated || !isRemoteReadyRef.current) return;

    const serialized = serializeDataSnapshot(data);
    if (serialized === lastSyncedDataJsonRef.current) return;

    if (storageMode !== "local-excel" && storageMode !== "vercel-blob") {
      lastSyncedDataJsonRef.current = serialized;
      setSyncStatus("synced");
      setLastSyncedAt(new Date().toISOString());
      setSyncError(null);
      return;
    }

    let cancelled = false;
    setSyncStatus("syncing");
    const timer = window.setTimeout(() => {
      const snapshot = extractDataSnapshot(dataRef.current);
      const snapshotJson = JSON.stringify(snapshot);
      void excelClient.syncDataDatabase(snapshot).then((res) => {
        if (cancelled) return;
        if (res.success) {
          lastSyncedDataJsonRef.current = snapshotJson;
          setSyncStatus("synced");
          setLastSyncedAt(res.data.updatedAt);
          setSyncError(null);
        } else {
          setSyncStatus("error");
          setSyncError(res.error);
        }
      });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isHydrated,
    storageMode,
    data.products,
    data.shoppingLists,
    data.wasteRecords,
    data.activities,
    data.preferences,
    data.notificationState,
    data,
  ]);

  // -------------------------------------------------- Auto-Sync Excel (Contas)
  useEffect(() => {
    if (!isHydrated || !isRemoteReadyRef.current) return;

    const serialized = serializeAccounts(data.userAccounts);
    if (serialized === lastSyncedAccountsJsonRef.current) return;

    if (storageMode !== "local-excel" && storageMode !== "vercel-blob") {
      lastSyncedAccountsJsonRef.current = serialized;
      setSyncStatus("synced");
      setLastSyncedAt(new Date().toISOString());
      setSyncError(null);
      return;
    }

    let cancelled = false;
    setSyncStatus("syncing");
    const timer = window.setTimeout(() => {
      const accountsSnapshot = dataRef.current.userAccounts;
      const accountsJson = serializeAccounts(accountsSnapshot);
      void excelClient
        .syncAccountsDatabase(accountsSnapshot, sessionRef.current?.role)
        .then((res) => {
          if (cancelled) return;
          if (res.success) {
            lastSyncedAccountsJsonRef.current = accountsJson;
            setSyncStatus("synced");
            setLastSyncedAt(res.data.updatedAt);
            setSyncError(null);
          } else {
            setSyncStatus("error");
            setSyncError(res.error);
          }
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isHydrated, storageMode, data.userAccounts]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowISO = getTodayISO();
      setToday((prev) => (prev === nowISO ? prev : nowISO));
    }, 60_000);
    const timers = toastTimers.current;
    return () => {
      window.clearInterval(timer);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  // ------------------------------------------------------------------- Toasts
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    const timer = toastTimers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastFeedback, "id">) => {
      const id = generateId("toast");
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      toastTimers.current.set(
        id,
        window.setTimeout(() => dismissToast(id), 4200)
      );
    },
    [dismissToast]
  );

  const prependActivity = useCallback(
    (event: Omit<ActivityEvent, "id" | "timestamp">) => {
      const newEvent: ActivityEvent = {
        ...event,
        id: generateId("act"),
        timestamp: new Date().toISOString(),
      };
      commit((prev) => ({
        ...prev,
        activities: [newEvent, ...prev.activities].slice(0, MAX_ACTIVITIES),
      }));
    },
    [commit]
  );

  const reportError = useCallback(
    (error: string) => {
      pushToast({ title: "Não foi possível concluir", description: error, variant: "danger" });
    },
    [pushToast]
  );

  // --------------------------------------------------------------------- Auth
  const login = useCallback(
    (emailInput: string, passwordInput: string): ActionResult => {
      const result = authService.authenticate(
        dataRef.current.userAccounts,
        emailInput,
        passwordInput
      );
      if (!result.success) return { success: false, error: result.error };

      const session = authService.createSession(result.data);
      commitSession(session);
      commit((prev) => ({
        ...prev,
        preferences: withSessionProfile(prev.preferences, session),
      }));

      pushToast({
        title: `Bem-vindo(a), ${result.data.name.split(" ")[0]}!`,
        description:
          result.data.role === "admin"
            ? "Acesso administrativo autenticado com sucesso."
            : "Sessão iniciada no painel Despensa+.",
        variant: "success",
      });
      return { success: true };
    },
    [commit, commitSession, pushToast]
  );

  const logout = useCallback(() => {
    commitSession(null);
    pushToast({
      title: "Sessão encerrada",
      description: "Você saiu da sua conta com segurança.",
      variant: "info",
    });
  }, [commitSession, pushToast]);

  const createUserAccount = useCallback(
    (payload: { name: string; email: string; password: string }): ActionResult => {
      const result = authService.createUserAccount(
        dataRef.current.userAccounts,
        sessionRef.current,
        payload
      );
      if (!result.success) return { success: false, error: result.error };

      commit((prev) => ({ ...prev, userAccounts: result.data.accounts }));
      pushToast({
        title: "Conta de usuário criada",
        description: `O acesso para ${result.data.account.name} (${result.data.account.email}) já está ativo.`,
        variant: "success",
      });
      return { success: true };
    },
    [commit, pushToast]
  );

  const deleteUserAccount = useCallback(
    (userId: string) => {
      const result = authService.revokeUserAccount(
        dataRef.current.userAccounts,
        sessionRef.current,
        userId
      );
      if (!result.success) {
        reportError(result.error);
        return;
      }
      commit((prev) => ({ ...prev, userAccounts: result.data.accounts }));
      pushToast({
        title: "Acesso removido",
        description: `A conta de ${result.data.removed.name} foi revogada.`,
        variant: "info",
      });
    },
    [commit, pushToast, reportError]
  );

  // ---------------------------------------------------------------- Inventory
  const addProduct = useCallback(
    (values: ProductFormValues): Product | null => {
      const result = inventoryService.createProduct(values);
      if (!result.success) {
        reportError(result.error);
        return null;
      }
      const product = result.data;
      commit((prev) => ({ ...prev, products: [product, ...prev.products] }));
      prependActivity({
        type: "product_added",
        title: `${product.name} adicionado ao estoque`,
        description: `${formatQuantity(product.quantity, product.unit)} em ${product.location}.`,
      });
      pushToast({
        title: "Produto cadastrado",
        description: `${product.name} foi adicionado à sua despensa.`,
        variant: "success",
      });
      return product;
    },
    [commit, prependActivity, pushToast, reportError]
  );

  const updateProduct = useCallback(
    (id: string, values: ProductFormValues) => {
      const result = inventoryService.updateProduct(dataRef.current.products, id, values);
      if (!result.success) {
        reportError(result.error);
        return;
      }
      const { updated } = result.data;
      commit((prev) => ({ ...prev, products: result.data.products }));
      const depleted = inventoryService.becameOutOfStock(result.data);
      prependActivity({
        type: depleted ? "product_depleted" : "quantity_updated",
        title: depleted
          ? `${updated.name} ficou sem estoque`
          : `Dados de ${updated.name} atualizados`,
        description: `Quantidade atual: ${formatQuantity(updated.quantity, updated.unit)}.`,
      });
      pushToast({
        title: "Produto atualizado",
        description: `As informações de ${updated.name} foram salvas.`,
        variant: "info",
      });
    },
    [commit, prependActivity, pushToast, reportError]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      const result = inventoryService.removeProduct(dataRef.current.products, id);
      if (!result.success) return;
      commit((prev) => ({ ...prev, products: result.data.products }));
      pushToast({
        title: "Produto removido",
        description: `${result.data.removed.name} foi removido do inventário.`,
        variant: "warning",
      });
    },
    [commit, pushToast]
  );

  const applyQuantityChange = useCallback(
    (
      result: ReturnType<typeof inventoryService.setProductQuantity>,
      variant: "adjust" | "deplete"
    ) => {
      if (!result.success) return;
      const { previous, updated } = result.data;
      if (previous.quantity === updated.quantity && variant === "adjust") return;
      commit((prev) => ({ ...prev, products: result.data.products }));

      if (inventoryService.becameOutOfStock(result.data) || variant === "deplete") {
        prependActivity({
          type: "product_depleted",
          title: `${updated.name} marcado como esgotado`,
          description:
            variant === "deplete"
              ? `Saldo zerado em ${updated.location}.`
              : `O estoque chegou a 0 ${updated.unit}.`,
        });
        pushToast({
          title: variant === "deplete" ? "Marcado como sem estoque" : "Produto sem estoque",
          description:
            variant === "deplete"
              ? `${updated.name} agora está com status Sem Estoque.`
              : `${updated.name} atingiu quantidade zero.`,
          variant: "warning",
        });
      } else {
        prependActivity({
          type: "quantity_updated",
          title: `Quantidade de ${updated.name} ajustada`,
          description: `Novo saldo: ${formatQuantity(updated.quantity, updated.unit)}.`,
        });
      }
    },
    [commit, prependActivity, pushToast]
  );

  const adjustProductQuantity = useCallback(
    (id: string, delta: number) => {
      applyQuantityChange(
        inventoryService.adjustProductQuantity(dataRef.current.products, id, delta),
        "adjust"
      );
    },
    [applyQuantityChange]
  );

  const markProductDepleted = useCallback(
    (id: string) => {
      applyQuantityChange(
        inventoryService.markProductDepleted(dataRef.current.products, id),
        "deplete"
      );
    },
    [applyQuantityChange]
  );

  // ----------------------------------------------------------- Shopping lists
  const createShoppingList = useCallback(
    (payload: {
      name: string;
      description?: string;
      items?: ShoppingItemInput[];
    }): ShoppingList | null => {
      const result = shoppingService.buildShoppingList(payload);
      if (!result.success) {
        reportError(result.error);
        return null;
      }
      const list = result.data;
      commit((prev) => ({ ...prev, shoppingLists: [list, ...prev.shoppingLists] }));
      prependActivity({
        type: "list_created",
        title: `Lista '${list.name}' criada`,
        description: `${list.items.length} itens adicionados inicialmente.`,
      });
      pushToast({
        title: "Lista de compras criada",
        description: `A lista "${list.name}" já está pronta para uso.`,
        variant: "success",
      });
      return list;
    },
    [commit, prependActivity, pushToast, reportError]
  );

  const deleteShoppingList = useCallback(
    (listId: string) => {
      const result = shoppingService.removeShoppingList(dataRef.current.shoppingLists, listId);
      if (!result.success) return;
      commit((prev) => ({ ...prev, shoppingLists: result.data.lists }));
      pushToast({
        title: "Lista excluída",
        description: `A lista "${result.data.removed.name}" foi removida.`,
        variant: "info",
      });
    },
    [commit, pushToast]
  );

  const addItemToShoppingList = useCallback(
    (listId: string, item: ShoppingItemInput) => {
      const result = shoppingService.addItemToList(dataRef.current.shoppingLists, listId, item);
      if (!result.success) {
        reportError(result.error);
        return;
      }
      commit((prev) => ({ ...prev, shoppingLists: result.data.lists }));
      pushToast({
        title: "Item adicionado à lista",
        description: `${result.data.item.name} (${formatQuantity(
          result.data.item.quantity,
          result.data.item.unit
        )}) incluído.`,
        variant: "success",
      });
    },
    [commit, pushToast, reportError]
  );

  const updateShoppingListItem = useCallback(
    (listId: string, itemId: string, updates: Partial<ShoppingListItem>) => {
      commit((prev) => ({
        ...prev,
        shoppingLists: shoppingService.updateListItem(prev.shoppingLists, listId, itemId, updates),
      }));
    },
    [commit]
  );

  const removeShoppingListItem = useCallback(
    (listId: string, itemId: string) => {
      commit((prev) => ({
        ...prev,
        shoppingLists: shoppingService.removeListItem(prev.shoppingLists, listId, itemId),
      }));
    },
    [commit]
  );

  const toggleShoppingListItemPurchased = useCallback(
    (listId: string, itemId: string) => {
      commit((prev) => ({
        ...prev,
        shoppingLists: shoppingService.toggleItemPurchased(prev.shoppingLists, listId, itemId),
      }));
    },
    [commit]
  );

  const convertPurchasedItemsToInventory = useCallback(
    (
      listId: string,
      options?: { location?: StorageLocation; shelfLifeDays?: number }
    ): number => {
      const current = dataRef.current;
      const result = shoppingService.convertPurchasedItems(
        current.shoppingLists,
        current.products,
        listId,
        options
      );
      if (!result.success) return 0;
      const { convertedCount, listName } = result.data;

      commit((prev) => ({
        ...prev,
        shoppingLists: result.data.lists,
        products: result.data.products,
      }));
      prependActivity({
        type: "list_imported",
        title: `${convertedCount} itens enviados para o estoque`,
        description: `Importados a partir da lista "${listName}".`,
      });
      pushToast({
        title: "Estoque abastecido com sucesso",
        description: `${convertedCount} ${
          convertedCount === 1 ? "item foi adicionado" : "itens foram adicionados"
        } ao seu inventário doméstico.`,
        variant: "success",
      });
      return convertedCount;
    },
    [commit, prependActivity, pushToast]
  );

  const addProductToShoppingListQuick = useCallback(
    (product: Product) => {
      const item = shoppingService.buildRestockItem(product);
      const activeList = shoppingService.pickActiveList(dataRef.current.shoppingLists);
      if (activeList) {
        addItemToShoppingList(activeList.id, item);
      } else {
        createShoppingList({
          name: "Lista de Reposição Rápida",
          description: "Criada automaticamente a partir de alertas de estoque.",
          items: [item],
        });
      }
    },
    [addItemToShoppingList, createShoppingList]
  );

  // -------------------------------------------------------------------- Waste
  const recordWaste = useCallback(
    (payload: Omit<WasteRecord, "id">, deductFromProductId?: string) => {
      const created = wasteService.createWasteRecord(payload);
      if (!created.success) {
        reportError(created.error);
        return;
      }
      const record = created.data;
      const deduction = deductFromProductId
        ? wasteService.deductWasteFromInventory(
            dataRef.current.products,
            deductFromProductId,
            record.quantity
          )
        : null;

      commit((prev) => ({
        ...prev,
        wasteRecords: [record, ...prev.wasteRecords],
        products: deduction?.success ? deduction.data.products : prev.products,
      }));

      prependActivity({
        type: "waste_recorded",
        title: `Descarte registrado: ${record.productName}`,
        description: `${formatQuantity(record.quantity, record.unit)} descartado.`,
      });
      if (deduction?.success && inventoryService.becameOutOfStock(deduction.data)) {
        prependActivity({
          type: "product_depleted",
          title: `${deduction.data.updated.name} ficou sem estoque`,
          description: "Saldo zerado após o registro de descarte.",
        });
      }
      pushToast({
        title: "Descarte registrado",
        description: `O registro de ${record.productName} foi salvo no histórico.`,
        variant: "warning",
      });
    },
    [commit, prependActivity, pushToast, reportError]
  );

  const deleteWasteRecord = useCallback(
    (id: string) => {
      const result = wasteService.removeWasteRecord(dataRef.current.wasteRecords, id);
      if (!result.success) return;
      commit((prev) => ({ ...prev, wasteRecords: result.data.records }));
      pushToast({
        title: "Registro removido",
        description: "O item foi excluído do histórico de desperdício.",
        variant: "info",
      });
    },
    [commit, pushToast]
  );

  // ------------------------------------------------------------ Notifications
  const generatedNotifications = useMemo(
    () =>
      generateNotifications({
        products: data.products,
        shoppingLists: data.shoppingLists,
        preferences: data.preferences,
      }),
    // `today` força o recálculo na virada do dia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.products, data.shoppingLists, data.preferences, today]
  );

  const notifications = useMemo(
    () => applyNotificationState(generatedNotifications, data.notificationState),
    [generatedNotifications, data.notificationState]
  );

  const notificationSummary = useMemo(
    () => summarizeNotifications(notifications),
    [notifications]
  );

  // Esquece leituras de condições resolvidas (para que reapareçam se voltarem).
  useEffect(() => {
    if (!isHydrated) return;
    const activeIds = new Set(generatedNotifications.map((n) => n.id));
    commit((prev) => {
      const pruned = pruneNotificationState(prev.notificationState, activeIds);
      return pruned === prev.notificationState ? prev : { ...prev, notificationState: pruned };
    });
  }, [isHydrated, generatedNotifications, commit]);

  const markNotificationAsRead = useCallback(
    (id: string) => {
      commit((prev) => {
        const next = markAsRead(prev.notificationState, [id]);
        return next === prev.notificationState ? prev : { ...prev, notificationState: next };
      });
    },
    [commit]
  );

  const markNotificationAsUnread = useCallback(
    (id: string) => {
      commit((prev) => {
        const next = markAsUnread(prev.notificationState, id);
        return next === prev.notificationState ? prev : { ...prev, notificationState: next };
      });
    },
    [commit]
  );

  const markAllNotificationsAsRead = useCallback(() => {
    const ids = notifications.map((n) => n.id);
    commit((prev) => {
      const next = markAsRead(prev.notificationState, ids);
      return next === prev.notificationState ? prev : { ...prev, notificationState: next };
    });
  }, [commit, notifications]);

  const dismissNotification = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, notificationState: dismiss(prev.notificationState, [id]) }));
    },
    [commit]
  );

  const clearReadNotifications = useCallback(() => {
    const readIds = notifications.filter((n) => n.read).map((n) => n.id);
    if (readIds.length === 0) return;
    commit((prev) => ({ ...prev, notificationState: dismiss(prev.notificationState, readIds) }));
    pushToast({
      title: "Notificações limpas",
      description: `${readIds.length} ${
        readIds.length === 1 ? "notificação lida foi removida" : "notificações lidas foram removidas"
      } do painel.`,
      variant: "info",
    });
  }, [commit, notifications, pushToast]);

  // -------------------------------------------------------------- Preferences
  const updatePreferences = useCallback(
    (updates: Partial<UserPreferences>): ActionResult => {
      const parsed = userPreferencesUpdateSchema.safeParse(updates);
      if (!parsed.success) {
        const error = getFirstZodMessage(parsed.error);
        reportError(error);
        return { success: false, error };
      }
      const { userName, userEmail, userRole: _ignoredRole, ...rest } = parsed.data;
      void _ignoredRole;

      let session = sessionRef.current;
      let accounts = dataRef.current.userAccounts;
      const wantsProfileChange =
        session &&
        ((userName !== undefined && userName.trim() !== session.name) ||
          (userEmail !== undefined && userEmail.trim().toLowerCase() !== session.email));

      if (session && wantsProfileChange) {
        const profile = authService.updateOwnProfile(accounts, session, {
          name: userName ?? session.name,
          email: userEmail ?? session.email,
        });
        if (!profile.success) {
          reportError(profile.error);
          return { success: false, error: profile.error };
        }
        accounts = profile.data.accounts;
        session = profile.data.session;
        commitSession(session);
      }

      commit((prev) => ({
        ...prev,
        userAccounts: accounts,
        preferences: withSessionProfile({ ...prev.preferences, ...rest }, session),
      }));
      pushToast({
        title: "Preferências atualizadas",
        description: "Suas configurações da despensa foram salvas.",
        variant: "success",
      });
      return { success: true };
    },
    [commit, commitSession, pushToast, reportError]
  );

  const clearAllData = useCallback(() => {
    commit((prev) => ({
      ...prev,
      products: [],
      shoppingLists: [],
      wasteRecords: [],
      activities: [],
      notificationState: EMPTY_NOTIFICATION_STATE,
      preferences: withSessionProfile(INITIAL_USER_PREFERENCES, sessionRef.current),
    }));
    pushToast({
      title: "Dados limpos com sucesso",
      description:
        "Produtos, listas de compras, descartes e atividades foram zerados. Suas contas de acesso foram preservadas.",
      variant: "info",
    });
  }, [commit, pushToast]);

  // ----------------------------------------------------------- Excel Actions
  const exportDataExcel = useCallback(async (): Promise<ActionResult> => {
    const res = await excelClient.downloadDataExcel(
      extractDataSnapshot(dataRef.current)
    );
    if (!res.success) {
      reportError(res.error);
      return { success: false, error: res.error };
    }
    pushToast({
      title: "Planilha geral baixada",
      description: `Arquivo ${res.data.fileName} gerado com todos os itens, setores, listas e descartes.`,
      variant: "success",
    });
    return { success: true };
  }, [pushToast, reportError]);

  const exportAccountsExcel = useCallback(async (): Promise<ActionResult> => {
    const session = sessionRef.current;
    if (!session || session.role !== "admin") {
      const errMsg =
        "Apenas o administrador pode baixar a planilha isolada de contas e acessos.";
      reportError(errMsg);
      return { success: false, error: errMsg };
    }

    const res = await excelClient.downloadAccountsExcel(
      dataRef.current.userAccounts,
      session.role
    );
    if (!res.success) {
      reportError(res.error);
      return { success: false, error: res.error };
    }
    pushToast({
      title: "Planilha de contas baixada",
      description: `Arquivo isolado ${res.data.fileName} gerado com o Administrador e contas cadastradas.`,
      variant: "success",
    });
    return { success: true };
  }, [pushToast, reportError]);

  const importDataExcel = useCallback(
    async (file: File): Promise<ActionResult> => {
      setSyncStatus("syncing");
      const res = await excelClient.uploadDataExcel(file);
      if (!res.success) {
        setSyncStatus("error");
        setSyncError(res.error);
        reportError(res.error);
        return { success: false, error: res.error };
      }

      const { snapshot, summary, warnings } = res.data;
      const nextState: PersistedState = {
        ...dataRef.current,
        products: snapshot.products,
        shoppingLists: snapshot.shoppingLists,
        wasteRecords: snapshot.wasteRecords,
        activities: snapshot.activities,
        preferences: withSessionProfile(snapshot.preferences, sessionRef.current),
        notificationState: snapshot.notificationState ?? EMPTY_NOTIFICATION_STATE,
      };

      // Atualiza refs antes do setState para evitar disparo duplicado do auto-sync
      lastSyncedDataJsonRef.current = serializeDataSnapshot(nextState);
      dataRef.current = nextState;
      setData(nextState);
      savePersistedState(nextState);

      setSyncStatus("synced");
      setLastSyncedAt(new Date().toISOString());
      setSyncError(null);

      const warningSuffix =
        warnings.length > 0
          ? ` (${warnings.length} linha(s) inválida(s) ignorada(s)).`
          : ".";

      pushToast({
        title: "Planilha geral importada",
        description: `${summary.productsCount} produto(s), ${summary.shoppingListsCount} lista(s) e ${summary.wasteRecordsCount} descarte(s) restaurados${warningSuffix}`,
        variant: "success",
      });
      return { success: true };
    },
    [pushToast, reportError]
  );

  const importAccountsExcel = useCallback(
    async (file: File): Promise<ActionResult> => {
      const session = sessionRef.current;
      if (!session || session.role !== "admin") {
        const errMsg =
          "Apenas o administrador pode importar a planilha isolada de contas.";
        reportError(errMsg);
        return { success: false, error: errMsg };
      }

      setSyncStatus("syncing");
      const res = await excelClient.uploadAccountsExcel(file, session.role);
      if (!res.success) {
        setSyncStatus("error");
        setSyncError(res.error);
        reportError(res.error);
        return { success: false, error: res.error };
      }

      const safeAccounts = authService.ensureAdminAccount(res.data.userAccounts);
      const resolvedSession = authService.resolveSession(
        sessionRef.current,
        safeAccounts
      );
      const nextState: PersistedState = {
        ...dataRef.current,
        userAccounts: safeAccounts,
        preferences: withSessionProfile(dataRef.current.preferences, resolvedSession),
      };

      lastSyncedAccountsJsonRef.current = serializeAccounts(safeAccounts);
      dataRef.current = nextState;
      setData(nextState);
      savePersistedState(nextState);
      commitSession(resolvedSession);

      setSyncStatus("synced");
      setLastSyncedAt(new Date().toISOString());
      setSyncError(null);

      pushToast({
        title: "Planilha de contas importada",
        description: `${res.data.summary.totalAccounts} conta(s) ativa(s) restaurada(s) (${res.data.summary.standardUsersCount} usuário(s) padrão + Administrador).`,
        variant: "success",
      });
      return { success: true };
    },
    [commitSession, pushToast, reportError]
  );

  const refreshFromDatabase = useCallback(async (): Promise<ActionResult> => {
    setSyncStatus("syncing");
    const [dataRes, accountsRes] = await Promise.all([
      excelClient.fetchLocalDataDatabase(),
      excelClient.fetchLocalAccountsDatabase(),
    ]);

    if (!dataRes.success && !accountsRes.success) {
      const errMsg = dataRes.error || "Não foi possível atualizar as planilhas do servidor.";
      setSyncStatus("error");
      setSyncError(errMsg);
      return { success: false, error: errMsg };
    }

    const serverMode =
      (dataRes.success ? dataRes.data.mode : null) ??
      (accountsRes.success ? accountsRes.data.mode : null) ??
      "vercel-serverless";

    if (serverMode === "vercel-blob") {
      setStorageMode("vercel-blob");
    } else if (serverMode === "local-disk") {
      setStorageMode("local-excel");
    } else {
      setStorageMode("browser-vercel");
      setSyncStatus("synced");
      setSyncError(null);
      return { success: true };
    }

    let nextState = dataRef.current;
    let changed = false;
    let latestUpdatedAt: string | null = null;

    if (accountsRes.success && accountsRes.data.exists && accountsRes.data.userAccounts) {
      nextState = {
        ...nextState,
        userAccounts: authService.ensureAdminAccount(accountsRes.data.userAccounts),
      };
      changed = true;
      latestUpdatedAt = accountsRes.data.updatedAt ?? latestUpdatedAt;
    }

    if (dataRes.success && dataRes.data.exists && dataRes.data.snapshot) {
      const snap = dataRes.data.snapshot;
      nextState = {
        ...nextState,
        products: snap.products,
        shoppingLists: snap.shoppingLists,
        wasteRecords: snap.wasteRecords,
        activities: snap.activities,
        preferences: snap.preferences,
        notificationState: snap.notificationState ?? EMPTY_NOTIFICATION_STATE,
      };
      changed = true;
      latestUpdatedAt = dataRes.data.updatedAt ?? latestUpdatedAt;
    }

    if (changed) {
      const resolvedSession = authService.resolveSession(
        sessionRef.current,
        nextState.userAccounts
      );
      nextState = {
        ...nextState,
        preferences: withSessionProfile(nextState.preferences, resolvedSession),
      };
      lastSyncedDataJsonRef.current = serializeDataSnapshot(nextState);
      lastSyncedAccountsJsonRef.current = serializeAccounts(nextState.userAccounts);
      dataRef.current = nextState;
      setData(nextState);
      savePersistedState(nextState);
      commitSession(resolvedSession);
    }

    setSyncStatus("synced");
    setLastSyncedAt(latestUpdatedAt ?? new Date().toISOString());
    setSyncError(null);
    return { success: true };
  }, [commitSession]);

  // ------------------------------------------------------------------ Metrics
  const metrics = useMemo<DespensaMetrics>(() => {
    const alertDays = data.preferences.alertDaysBeforeExpiration || 7;
    const inventory = inventoryService.computeInventoryMetrics(data.products, alertDays);
    const waste = wasteService.computeWasteMetrics(data.wasteRecords);
    return {
      ...inventory,
      ...waste,
      utilizationRatePct: wasteService.computeUtilizationRate(
        inventory.totalInventoryValueBRL,
        waste.totalWasteLossBRL,
        data.products.length,
        data.wasteRecords.length
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.products, data.wasteRecords, data.preferences.alertDaysBeforeExpiration, today]);

  const value = useMemo<DespensaContextValue>(
    () => ({
      products: data.products,
      shoppingLists: data.shoppingLists,
      wasteRecords: data.wasteRecords,
      activities: data.activities,
      notifications,
      notificationSummary,
      unreadNotificationCount: notificationSummary.unread,
      preferences: data.preferences,
      userAccounts: data.userAccounts,
      currentSession,
      toasts,
      isHydrated,
      syncStatus,
      lastSyncedAt,
      storageMode,
      syncError,
      globalSearchQuery,
      setGlobalSearchQuery,
      metrics,
      login,
      logout,
      createUserAccount,
      deleteUserAccount,
      addProduct,
      updateProduct,
      deleteProduct,
      adjustProductQuantity,
      markProductDepleted,
      createShoppingList,
      deleteShoppingList,
      addItemToShoppingList,
      updateShoppingListItem,
      removeShoppingListItem,
      toggleShoppingListItemPurchased,
      convertPurchasedItemsToInventory,
      addProductToShoppingListQuick,
      recordWaste,
      deleteWasteRecord,
      markNotificationAsRead,
      markNotificationAsUnread,
      markAllNotificationsAsRead,
      dismissNotification,
      clearReadNotifications,
      updatePreferences,
      clearAllData,
      exportDataExcel,
      exportAccountsExcel,
      importDataExcel,
      importAccountsExcel,
      refreshFromDatabase,
      dismissToast,
      pushToast,
    }),
    [
      data,
      notifications,
      notificationSummary,
      currentSession,
      toasts,
      isHydrated,
      syncStatus,
      lastSyncedAt,
      storageMode,
      syncError,
      globalSearchQuery,
      metrics,
      login,
      logout,
      createUserAccount,
      deleteUserAccount,
      addProduct,
      updateProduct,
      deleteProduct,
      adjustProductQuantity,
      markProductDepleted,
      createShoppingList,
      deleteShoppingList,
      addItemToShoppingList,
      updateShoppingListItem,
      removeShoppingListItem,
      toggleShoppingListItemPurchased,
      convertPurchasedItemsToInventory,
      addProductToShoppingListQuick,
      recordWaste,
      deleteWasteRecord,
      markNotificationAsRead,
      markNotificationAsUnread,
      markAllNotificationsAsRead,
      dismissNotification,
      clearReadNotifications,
      updatePreferences,
      clearAllData,
      exportDataExcel,
      exportAccountsExcel,
      importDataExcel,
      importAccountsExcel,
      refreshFromDatabase,
      dismissToast,
      pushToast,
    ]
  );

  return <DespensaContext.Provider value={value}>{children}</DespensaContext.Provider>;
}

export function useDespensa(): DespensaContextValue {
  const context = useContext(DespensaContext);
  if (!context) {
    throw new Error("useDespensa deve ser utilizado dentro de DespensaProvider");
  }
  return context;
}
