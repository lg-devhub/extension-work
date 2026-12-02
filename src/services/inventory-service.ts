/**
 * Serviço de estoque (funções puras e imutáveis).
 *
 * Regra obrigatória: quantidade `0` ⇒ status `out_of_stock` (garantido por
 * `getProductStatus` em `src/lib/formatters.ts`); quantidades são sempre
 * normalizadas (>= 0, duas casas decimais).
 */
import { generateId } from "@/lib/id";
import {
  getDaysUntilExpiration,
  getTodayISO,
  normalizeQuantity,
} from "@/lib/formatters";
import { productFormSchema, getFirstZodMessage } from "@/lib/validators";
import type { Product, ProductFormValues } from "@/types/product";
import { fail, ok, type ServiceResult } from "./service-result";

export interface ProductChange {
  products: Product[];
  previous: Product;
  updated: Product;
}

function sanitizeValues(values: ProductFormValues): ProductFormValues {
  const notes = values.notes?.trim();
  return {
    ...values,
    name: values.name.trim(),
    quantity: normalizeQuantity(values.quantity),
    minQuantity: normalizeQuantity(values.minQuantity),
    estimatedPrice: Math.max(0, Number(values.estimatedPrice.toFixed(2))),
    notes: notes ? notes : undefined,
  };
}

export function validateProductValues(
  values: ProductFormValues
): ServiceResult<ProductFormValues> {
  const parsed = productFormSchema.safeParse(values);
  if (!parsed.success) return fail(getFirstZodMessage(parsed.error));
  return ok(sanitizeValues(parsed.data));
}

export function createProduct(values: ProductFormValues): ServiceResult<Product> {
  const validated = validateProductValues(values);
  if (!validated.success) return validated;
  const today = getTodayISO();
  return ok({
    ...validated.data,
    id: generateId("prod"),
    addedAt: today,
    updatedAt: today,
  });
}

export function updateProduct(
  products: Product[],
  id: string,
  values: ProductFormValues
): ServiceResult<ProductChange> {
  const previous = products.find((p) => p.id === id);
  if (!previous) return fail("Produto não encontrado.");
  const validated = validateProductValues(values);
  if (!validated.success) return validated;

  const updated: Product = {
    ...previous,
    ...validated.data,
    updatedAt: getTodayISO(),
  };
  return ok({
    products: products.map((p) => (p.id === id ? updated : p)),
    previous,
    updated,
  });
}

export function removeProduct(
  products: Product[],
  id: string
): ServiceResult<{ products: Product[]; removed: Product }> {
  const removed = products.find((p) => p.id === id);
  if (!removed) return fail("Produto não encontrado.");
  return ok({ products: products.filter((p) => p.id !== id), removed });
}

/** Define a quantidade absoluta de um produto (nunca abaixo de zero). */
export function setProductQuantity(
  products: Product[],
  id: string,
  quantity: number
): ServiceResult<ProductChange> {
  const previous = products.find((p) => p.id === id);
  if (!previous) return fail("Produto não encontrado.");
  const updated: Product = {
    ...previous,
    quantity: normalizeQuantity(quantity),
    updatedAt: getTodayISO(),
  };
  return ok({
    products: products.map((p) => (p.id === id ? updated : p)),
    previous,
    updated,
  });
}

export function adjustProductQuantity(
  products: Product[],
  id: string,
  delta: number
): ServiceResult<ProductChange> {
  const target = products.find((p) => p.id === id);
  if (!target) return fail("Produto não encontrado.");
  return setProductQuantity(products, id, target.quantity + delta);
}

export function markProductDepleted(
  products: Product[],
  id: string
): ServiceResult<ProductChange> {
  return setProductQuantity(products, id, 0);
}

/** Indica se a alteração levou o produto de "com saldo" para "sem estoque". */
export function becameOutOfStock(change: Pick<ProductChange, "previous" | "updated">): boolean {
  return change.previous.quantity > 0 && change.updated.quantity <= 0;
}

export interface InventoryMetrics {
  totalProducts: number;
  expiringSoonCount: number;
  expiredCount: number;
  outOfStockCount: number;
  lowStockCount: number;
  totalInventoryValueBRL: number;
}

export function computeInventoryMetrics(
  products: Product[],
  alertDays: number
): InventoryMetrics {
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let totalInventoryValueBRL = 0;

  for (const product of products) {
    if (product.quantity <= 0) {
      outOfStockCount += 1;
      continue;
    }
    totalInventoryValueBRL += product.quantity * product.estimatedPrice;
    const daysUntil = getDaysUntilExpiration(product.expirationDate);
    if (daysUntil < 0) expiredCount += 1;
    else if (daysUntil <= alertDays) expiringSoonCount += 1;
    if (product.quantity <= product.minQuantity) lowStockCount += 1;
  }

  return {
    totalProducts: products.length,
    // Mantém a semântica histórica do painel: "vencendo" inclui os vencidos.
    expiringSoonCount: expiringSoonCount + expiredCount,
    expiredCount,
    outOfStockCount,
    lowStockCount,
    totalInventoryValueBRL,
  };
}
