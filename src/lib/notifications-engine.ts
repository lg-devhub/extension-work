/**
 * Motor de notificações do Despensa+ (função pura, sem React).
 *
 * Gera notificações 100% derivadas do estado real (`products`,
 * `shoppingLists`, `preferences`). Cada condição produz um ID determinístico,
 * de modo que:
 * - a leitura/dispensa persiste enquanto a situação do item não mudar;
 * - resolver o item (consumir, excluir, repor, converter) remove o alerta;
 * - uma mudança de situação (ex.: nova validade) gera um ID novo ⇒ não lida.
 *
 * Severidades:
 * - `danger`  → vencidos (com saldo) e vencendo hoje (sempre ativos);
 * - `warning` → vencendo na janela de alerta (se `enableExpirationNotifications`)
 *               e estoque baixo (se `enableLowStockAlerts`);
 * - `info`    → produtos sem estoque (quantidade 0);
 * - `success` → itens comprados em listas aguardando envio ao estoque.
 */
import {
  formatExpirationRelativeLabel,
  formatQuantity,
  getDaysUntilExpiration,
} from "@/lib/formatters";
import type { Product } from "@/types/product";
import type { ShoppingList } from "@/types/shopping-list";
import type {
  AppNotification,
  NotificationKind,
  NotificationSeverity,
  NotificationState,
  UserPreferences,
} from "@/types/waste-record";

type RawNotification = Omit<AppNotification, "read"> & { priority: number };

const SEVERITY_ORDER: Record<NotificationSeverity, number> = {
  danger: 0,
  warning: 1,
  info: 2,
  success: 3,
};

export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  expired: "Vencido",
  expiring_today: "Vence hoje",
  expiring_soon: "Vencendo em breve",
  low_stock: "Estoque baixo",
  out_of_stock: "Sem estoque",
  purchased_pending: "Pronto para o estoque",
};

export function buildNotificationId(
  kind: NotificationKind,
  sourceId: string,
  discriminator?: string | number
): string {
  return discriminator === undefined
    ? `${kind}:${sourceId}`
    : `${kind}:${sourceId}:${discriminator}`;
}

export interface NotificationEngineInput {
  products: Product[];
  shoppingLists: ShoppingList[];
  preferences: Pick<
    UserPreferences,
    "alertDaysBeforeExpiration" | "enableExpirationNotifications" | "enableLowStockAlerts"
  >;
}

function productNotifications(
  product: Product,
  preferences: NotificationEngineInput["preferences"]
): RawNotification[] {
  const result: RawNotification[] = [];
  const alertDays = Math.max(1, preferences.alertDaysBeforeExpiration || 7);

  if (product.quantity <= 0) {
    result.push({
      id: buildNotificationId("out_of_stock", product.id),
      kind: "out_of_stock",
      severity: "info",
      title: `${product.name} está sem estoque`,
      message: `O saldo chegou a 0 ${product.unit} em ${product.location}. Adicione à lista de compras para repor.`,
      contextLabel: NOTIFICATION_KIND_LABELS.out_of_stock,
      href: "/inventory",
      sourceId: product.id,
      priority: 0,
    });
    // Sem saldo não há risco de vencimento nem "estoque baixo".
    return result;
  }

  const days = getDaysUntilExpiration(product.expirationDate);
  const relative = formatExpirationRelativeLabel(product.expirationDate);
  const qty = formatQuantity(product.quantity, product.unit);

  if (days < 0) {
    result.push({
      id: buildNotificationId("expired", product.id, product.expirationDate),
      kind: "expired",
      severity: "danger",
      title: `${product.name} venceu`,
      message: `${qty} em ${product.location} com validade ultrapassada. Verifique e registre o descarte se necessário.`,
      contextLabel: relative,
      href: "/expiration-alerts",
      sourceId: product.id,
      priority: days,
    });
  } else if (days === 0) {
    result.push({
      id: buildNotificationId("expiring_today", product.id, product.expirationDate),
      kind: "expiring_today",
      severity: "danger",
      title: `${product.name} vence hoje`,
      message: `Priorize o consumo de ${qty} em ${product.location} ainda hoje.`,
      contextLabel: relative,
      href: "/expiration-alerts",
      sourceId: product.id,
      priority: 0,
    });
  } else if (preferences.enableExpirationNotifications && days <= alertDays) {
    result.push({
      id: buildNotificationId("expiring_soon", product.id, product.expirationDate),
      kind: "expiring_soon",
      severity: "warning",
      title: `${product.name} vence em breve`,
      message: `${qty} em ${product.location}. Planeje o consumo para evitar desperdício.`,
      contextLabel: relative,
      href: "/expiration-alerts",
      sourceId: product.id,
      priority: days,
    });
  }

  if (preferences.enableLowStockAlerts && product.quantity <= product.minQuantity) {
    result.push({
      id: buildNotificationId("low_stock", product.id),
      kind: "low_stock",
      severity: "warning",
      title: `Estoque baixo: ${product.name}`,
      message: `Restam ${qty} (mínimo: ${formatQuantity(product.minQuantity, product.unit)}).`,
      contextLabel: NOTIFICATION_KIND_LABELS.low_stock,
      href: "/inventory",
      sourceId: product.id,
      priority: 100 + product.quantity,
    });
  }

  return result;
}

function shoppingListNotification(list: ShoppingList): RawNotification | null {
  const pending = list.items.filter((item) => item.purchased && !item.addedToInventory);
  if (pending.length === 0) return null;

  const count = pending.length;
  const preview = pending
    .slice(0, 3)
    .map((item) => item.name)
    .join(", ");
  const extra = count > 3 ? ` e mais ${count - 3}` : "";

  return {
    // A contagem faz parte do ID: comprar mais itens gera um novo aviso.
    id: buildNotificationId("purchased_pending", list.id, count),
    kind: "purchased_pending",
    severity: "success",
    title: `${count} ${count === 1 ? "item comprado aguarda" : "itens comprados aguardam"} envio ao estoque`,
    message: `Lista "${list.name}": ${preview}${extra}.`,
    contextLabel: `${count} ${count === 1 ? "item" : "itens"}`,
    href: "/shopping-lists",
    sourceId: list.id,
    priority: -count,
  };
}

/** Gera todas as notificações ativas (sem estado de leitura). */
export function generateNotifications(
  input: NotificationEngineInput
): Omit<AppNotification, "read">[] {
  const raw: RawNotification[] = [];

  for (const product of input.products) {
    raw.push(...productNotifications(product, input.preferences));
  }
  for (const list of input.shoppingLists) {
    const notification = shoppingListNotification(list);
    if (notification) raw.push(notification);
  }

  raw.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.priority - b.priority ||
      a.title.localeCompare(b.title, "pt-BR")
  );

  return raw.map(({ priority: _priority, ...notification }) => {
    void _priority;
    return notification;
  });
}

/** Aplica o estado de leitura/dispensa às notificações geradas. */
export function applyNotificationState(
  generated: Omit<AppNotification, "read">[],
  state: NotificationState
): AppNotification[] {
  const read = new Set(state.readIds);
  const dismissed = new Set(state.dismissedIds);
  return generated
    .filter((n) => !dismissed.has(n.id))
    .map((n) => ({ ...n, read: read.has(n.id) }));
}

/**
 * Remove do estado IDs de condições que não existem mais. Assim, se a mesma
 * situação voltar a ocorrer no futuro, o alerta reaparece como não lido.
 * Retorna o mesmo objeto quando nada muda (evita renders/gravações extras).
 */
export function pruneNotificationState(
  state: NotificationState,
  activeIds: Set<string>
): NotificationState {
  const readIds = state.readIds.filter((id) => activeIds.has(id));
  const dismissedIds = state.dismissedIds.filter((id) => activeIds.has(id));
  if (
    readIds.length === state.readIds.length &&
    dismissedIds.length === state.dismissedIds.length
  ) {
    return state;
  }
  return { readIds, dismissedIds };
}

export function markAsRead(state: NotificationState, ids: string[]): NotificationState {
  const next = new Set(state.readIds);
  ids.forEach((id) => next.add(id));
  if (next.size === state.readIds.length) return state;
  return { ...state, readIds: Array.from(next) };
}

export function markAsUnread(state: NotificationState, id: string): NotificationState {
  if (!state.readIds.includes(id)) return state;
  return { ...state, readIds: state.readIds.filter((r) => r !== id) };
}

export function dismiss(state: NotificationState, ids: string[]): NotificationState {
  const dismissed = new Set(state.dismissedIds);
  const read = new Set(state.readIds);
  ids.forEach((id) => {
    dismissed.add(id);
    read.add(id);
  });
  return { readIds: Array.from(read), dismissedIds: Array.from(dismissed) };
}

export interface NotificationSummary {
  total: number;
  unread: number;
  bySeverity: Record<NotificationSeverity, number>;
}

export function summarizeNotifications(notifications: AppNotification[]): NotificationSummary {
  const bySeverity: Record<NotificationSeverity, number> = {
    danger: 0,
    warning: 0,
    info: 0,
    success: 0,
  };
  let unread = 0;
  for (const n of notifications) {
    bySeverity[n.severity] += 1;
    if (!n.read) unread += 1;
  }
  return { total: notifications.length, unread, bySeverity };
}
