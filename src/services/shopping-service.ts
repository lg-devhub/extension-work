/**
 * Serviço de listas de compras (funções puras e imutáveis): criação de listas,
 * gestão de itens, cálculo de status e conversão de itens comprados para o
 * estoque.
 */
import { generateId } from "@/lib/id";
import {
  getDateOffsetISO,
  getDaysUntilExpiration,
  getTodayISO,
  normalizeQuantity,
} from "@/lib/formatters";
import { getFirstZodMessage, shoppingListItemInputSchema } from "@/lib/validators";
import type { Product, StorageLocation } from "@/types/product";
import type {
  ShoppingList,
  ShoppingListItem,
  ShoppingListStatus,
} from "@/types/shopping-list";
import { fail, ok, type ServiceResult } from "./service-result";

export type ShoppingListItemInput = Omit<
  ShoppingListItem,
  "id" | "purchased" | "addedToInventory"
>;

export const DEFAULT_SHELF_LIFE_DAYS = 14;

export function computeListStatus(items: ShoppingListItem[]): ShoppingListStatus {
  if (items.length === 0) return "planejada";
  const purchasedCount = items.filter((item) => item.purchased).length;
  if (purchasedCount === 0) return "planejada";
  if (purchasedCount === items.length) return "concluida";
  return "em_andamento";
}

/** Itens marcados como comprados que ainda não foram enviados ao estoque. */
export function getPendingConversionItems(list: ShoppingList): ShoppingListItem[] {
  return list.items.filter((item) => item.purchased && !item.addedToInventory);
}

function buildItem(input: ShoppingListItemInput): ServiceResult<ShoppingListItem> {
  const parsed = shoppingListItemInputSchema.safeParse(input);
  if (!parsed.success) return fail(getFirstZodMessage(parsed.error));
  return ok({
    ...parsed.data,
    quantity: normalizeQuantity(parsed.data.quantity),
    id: generateId("item"),
    purchased: false,
    addedToInventory: false,
  });
}

function withItems(list: ShoppingList, items: ShoppingListItem[]): ShoppingList {
  return { ...list, items, status: computeListStatus(items) };
}

function mapList(
  lists: ShoppingList[],
  listId: string,
  updater: (list: ShoppingList) => ShoppingList
): ShoppingList[] {
  return lists.map((list) => (list.id === listId ? updater(list) : list));
}

export function buildShoppingList(payload: {
  name: string;
  description?: string;
  items?: ShoppingListItemInput[];
}): ServiceResult<ShoppingList> {
  const name = payload.name.trim();
  if (name.length < 2) {
    return fail("Informe um nome com pelo menos 2 caracteres para a lista.");
  }
  const items: ShoppingListItem[] = [];
  for (const input of payload.items ?? []) {
    const built = buildItem(input);
    if (built.success) items.push(built.data);
  }
  return ok({
    id: generateId("list"),
    name,
    description: payload.description?.trim() || undefined,
    createdAt: getTodayISO(),
    status: computeListStatus(items),
    items,
  });
}

export function removeShoppingList(
  lists: ShoppingList[],
  listId: string
): ServiceResult<{ lists: ShoppingList[]; removed: ShoppingList }> {
  const removed = lists.find((l) => l.id === listId);
  if (!removed) return fail("Lista não encontrada.");
  return ok({ lists: lists.filter((l) => l.id !== listId), removed });
}

export function addItemToList(
  lists: ShoppingList[],
  listId: string,
  input: ShoppingListItemInput
): ServiceResult<{ lists: ShoppingList[]; item: ShoppingListItem }> {
  if (!lists.some((l) => l.id === listId)) return fail("Lista não encontrada.");
  const built = buildItem(input);
  if (!built.success) return built;
  return ok({
    lists: mapList(lists, listId, (list) => withItems(list, [...list.items, built.data])),
    item: built.data,
  });
}

export function updateListItem(
  lists: ShoppingList[],
  listId: string,
  itemId: string,
  updates: Partial<ShoppingListItem>
): ShoppingList[] {
  // `id` nunca é sobrescrito; quantidade é sempre normalizada e positiva.
  const { id: _ignoredId, ...safeUpdates } = updates;
  void _ignoredId;
  return mapList(lists, listId, (list) =>
    withItems(
      list,
      list.items.map((item) => {
        if (item.id !== itemId) return item;
        const next = { ...item, ...safeUpdates };
        if (safeUpdates.quantity !== undefined) {
          const qty = normalizeQuantity(safeUpdates.quantity);
          next.quantity = qty > 0 ? qty : item.quantity;
        }
        return next;
      })
    )
  );
}

export function removeListItem(
  lists: ShoppingList[],
  listId: string,
  itemId: string
): ShoppingList[] {
  return mapList(lists, listId, (list) =>
    withItems(list, list.items.filter((item) => item.id !== itemId))
  );
}

export function toggleItemPurchased(
  lists: ShoppingList[],
  listId: string,
  itemId: string
): ShoppingList[] {
  return mapList(lists, listId, (list) =>
    withItems(
      list,
      list.items.map((item) =>
        // Itens já enviados ao estoque não voltam a "não comprado".
        item.id === itemId && !item.addedToInventory
          ? { ...item, purchased: !item.purchased }
          : item
      )
    )
  );
}

export interface ConversionResult {
  lists: ShoppingList[];
  products: Product[];
  convertedCount: number;
  listName: string;
}

/**
 * Envia os itens comprados (e ainda não convertidos) ao estoque.
 * Se já houver produto com mesmo nome e unidade, soma a quantidade; a
 * validade resultante é a mais próxima entre o saldo existente e o lote novo,
 * evitando "esconder" um saldo antigo que vence antes.
 */
export function convertPurchasedItems(
  lists: ShoppingList[],
  products: Product[],
  listId: string,
  options?: { location?: StorageLocation; shelfLifeDays?: number }
): ServiceResult<ConversionResult> {
  const targetList = lists.find((l) => l.id === listId);
  if (!targetList) return fail("Lista não encontrada.");

  const pending = getPendingConversionItems(targetList);
  if (pending.length === 0) {
    return fail("Nenhum item comprado aguardando envio ao estoque.");
  }

  const today = getTodayISO();
  const nextProducts = [...products];
  const convertedIds = new Set<string>();

  for (const shopItem of pending) {
    const shelfDays =
      options?.shelfLifeDays ?? shopItem.defaultShelfLifeDays ?? DEFAULT_SHELF_LIFE_DAYS;
    const location = options?.location ?? shopItem.defaultLocation ?? "Despensa";
    const newBatchExpiration = getDateOffsetISO(shelfDays);

    const existingIndex = nextProducts.findIndex(
      (p) =>
        p.name.trim().toLowerCase() === shopItem.name.trim().toLowerCase() &&
        p.unit === shopItem.unit
    );

    if (existingIndex >= 0) {
      const existing = nextProducts[existingIndex];
      const keepExistingDate =
        existing.quantity > 0 &&
        getDaysUntilExpiration(existing.expirationDate) >= 0 &&
        existing.expirationDate < newBatchExpiration;
      nextProducts[existingIndex] = {
        ...existing,
        quantity: normalizeQuantity(existing.quantity + shopItem.quantity),
        expirationDate: keepExistingDate ? existing.expirationDate : newBatchExpiration,
        location,
        updatedAt: today,
      };
    } else {
      nextProducts.unshift({
        id: generateId("prod"),
        name: shopItem.name,
        category: shopItem.category,
        quantity: normalizeQuantity(shopItem.quantity),
        minQuantity: 1,
        unit: shopItem.unit,
        expirationDate: newBatchExpiration,
        addedAt: today,
        updatedAt: today,
        location,
        estimatedPrice: shopItem.estimatedPrice,
        notes: `Importado da lista "${targetList.name}"`,
      });
    }
    convertedIds.add(shopItem.id);
  }

  const nextLists = mapList(lists, listId, (list) =>
    withItems(
      list,
      list.items.map((item) =>
        convertedIds.has(item.id) ? { ...item, addedToInventory: true } : item
      )
    )
  );

  return ok({
    lists: nextLists,
    products: nextProducts,
    convertedCount: convertedIds.size,
    listName: targetList.name,
  });
}

/** Lista ativa preferencial para reposição rápida (primeira não concluída). */
export function pickActiveList(lists: ShoppingList[]): ShoppingList | undefined {
  return lists.find((l) => l.status !== "concluida") ?? lists[0];
}

export function buildRestockItem(product: Product): ShoppingListItemInput {
  return {
    name: product.name,
    category: product.category,
    quantity: Math.max(1, product.minQuantity || 1),
    unit: product.unit,
    estimatedPrice: product.estimatedPrice,
    defaultLocation: product.location,
    defaultShelfLifeDays: DEFAULT_SHELF_LIFE_DAYS,
  };
}
