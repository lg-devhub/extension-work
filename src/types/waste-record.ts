import type { MeasurementUnit, ProductCategory } from "./product";

export type DisposalReason =
  | "expired"
  | "spoiled"
  | "excess_purchase"
  | "other";

export interface WasteRecord {
  id: string;
  productId?: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  unit: MeasurementUnit;
  disposalDate: string;
  reason: DisposalReason;
  estimatedLoss: number;
  notes?: string;
}

export type ActivityType =
  | "product_added"
  | "quantity_updated"
  | "product_depleted"
  | "waste_recorded"
  | "list_created"
  | "list_imported";

export interface ActivityEvent {
  id: string;
  type: ActivityType;
  title: string;
  description: string;
  timestamp: string;
}

export type NotificationSeverity = "danger" | "warning" | "info" | "success";

export type NotificationKind =
  | "expired"
  | "expiring_today"
  | "expiring_soon"
  | "low_stock"
  | "out_of_stock"
  | "purchased_pending";

/**
 * Notificação derivada do estado real (`src/lib/notifications-engine.ts`).
 * O `id` é determinístico por condição (ex.: `expired:<productId>:<data>`),
 * então a leitura persiste até a situação do item mudar.
 */
export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  severity: NotificationSeverity;
  /** Rótulo contextual curto (ex.: "Venceu há 2 dias", "3 itens"). */
  contextLabel: string;
  read: boolean;
  href: string;
  /** Entidade de origem (produto ou lista). */
  sourceId: string;
}

/** Estado persistido de leitura/dispensa das notificações. */
export interface NotificationState {
  readIds: string[];
  dismissedIds: string[];
}

export interface UserPreferences {
  householdName: string;
  userName: string;
  userEmail: string;
  userRole: string;
  residentsCount: number;
  alertDaysBeforeExpiration: number;
  enableLowStockAlerts: boolean;
  enableExpirationNotifications: boolean;
  enableWeeklySummary: boolean;
  monthlyWasteReductionGoalPct: number;
}
