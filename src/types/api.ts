/**
 * Contratos de resposta das rotas de API (`src/app/api/`). Compartilhados
 * entre servidor (`src/lib/server/api-response.ts`) e cliente.
 */
import type { SystemUserAccount } from "./auth";
import type { Product } from "./product";
import type { ShoppingList } from "./shopping-list";
import type {
  ActivityEvent,
  NotificationState,
  UserPreferences,
  WasteRecord,
} from "./waste-record";

export type StorageMode = "local-disk" | "vercel-blob" | "vercel-serverless";

export type ExcelStorageMode = "local-excel" | "vercel-blob" | "browser-vercel";

export type ExcelSyncStatus = "idle" | "syncing" | "synced" | "error";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "CONFLICT"
  | "DISK_WRITE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ApiFieldIssue {
  path: string;
  message: string;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  timestamp: string;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    issues?: ApiFieldIssue[];
  };
  timestamp: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface HealthCheckData {
  status: "ok";
  service: string;
  version: string;
  mode: StorageMode;
  persistence: {
    diskWritable: boolean;
    cloudBlobConfigured: boolean;
    databaseDirectory: string | null;
    databaseDirectoryExists: boolean;
  };
  environment: string;
  region: string | null;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ExcelDataSnapshot {
  products: Product[];
  shoppingLists: ShoppingList[];
  wasteRecords: WasteRecord[];
  activities: ActivityEvent[];
  preferences: UserPreferences;
  notificationState?: NotificationState;
}

export interface DataImportSummary {
  productsCount: number;
  shoppingListsCount: number;
  shoppingItemsCount: number;
  wasteRecordsCount: number;
  activitiesCount: number;
}

export interface AccountsImportSummary {
  totalAccounts: number;
  standardUsersCount: number;
}

export interface DatabaseReadDataResult {
  mode: StorageMode;
  exists: boolean;
  fileName: string;
  snapshot: ExcelDataSnapshot | null;
  updatedAt: string | null;
  warnings: string[];
}

export interface DatabaseWriteResult {
  mode: StorageMode;
  persistedToDisk: boolean;
  persistedToCloud: boolean;
  fileName: string;
  updatedAt: string;
}

export interface DatabaseReadAccountsResult {
  mode: StorageMode;
  exists: boolean;
  fileName: string;
  userAccounts: SystemUserAccount[] | null;
  updatedAt: string | null;
  warnings: string[];
}

export interface ExcelImportDataResult {
  mode: StorageMode;
  persistedToDisk: boolean;
  persistedToCloud: boolean;
  snapshot: ExcelDataSnapshot;
  summary: DataImportSummary;
  warnings: string[];
}

export interface ExcelImportAccountsResult {
  mode: StorageMode;
  persistedToDisk: boolean;
  persistedToCloud: boolean;
  userAccounts: SystemUserAccount[];
  summary: AccountsImportSummary;
  warnings: string[];
}
