/**
 * Serviço de descartes (funções puras): registro, dedução opcional do estoque
 * e métricas reais de desperdício (sem séries fictícias).
 */
import { generateId } from "@/lib/id";
import { getFirstZodMessage, wasteRecordInputSchema } from "@/lib/validators";
import type { Product } from "@/types/product";
import type { WasteRecord } from "@/types/waste-record";
import { setProductQuantity, type ProductChange } from "./inventory-service";
import { fail, ok, type ServiceResult } from "./service-result";

export function createWasteRecord(
  payload: Omit<WasteRecord, "id">
): ServiceResult<WasteRecord> {
  const candidate = { ...payload, id: generateId("waste") };
  const parsed = wasteRecordInputSchema.safeParse(candidate);
  if (!parsed.success) return fail(getFirstZodMessage(parsed.error));
  const notes = parsed.data.notes?.trim();
  return ok({ ...parsed.data, notes: notes ? notes : undefined });
}

/** Deduz a quantidade descartada do produto (saldo mínimo 0). */
export function deductWasteFromInventory(
  products: Product[],
  productId: string,
  quantity: number
): ServiceResult<ProductChange> {
  const target = products.find((p) => p.id === productId);
  if (!target) return fail("Produto vinculado ao descarte não foi encontrado.");
  return setProductQuantity(products, productId, target.quantity - quantity);
}

export function removeWasteRecord(
  records: WasteRecord[],
  id: string
): ServiceResult<{ records: WasteRecord[]; removed: WasteRecord }> {
  const removed = records.find((r) => r.id === id);
  if (!removed) return fail("Registro de descarte não encontrado.");
  return ok({ records: records.filter((r) => r.id !== id), removed });
}

export interface WasteMetrics {
  totalWasteLossBRL: number;
  wasteReductionPct: number;
}

/**
 * Redução real comparando o primeiro e o último mês com descartes
 * registrados (0% quando ainda não há dois meses de histórico).
 */
export function computeWasteMetrics(records: WasteRecord[]): WasteMetrics {
  const totalWasteLossBRL = records.reduce((sum, r) => sum + r.estimatedLoss, 0);

  const lossByMonth = new Map<string, number>();
  for (const record of records) {
    const monthKey = record.disposalDate.slice(0, 7);
    if (monthKey.length === 7) {
      lossByMonth.set(monthKey, (lossByMonth.get(monthKey) ?? 0) + record.estimatedLoss);
    }
  }

  const months = Array.from(lossByMonth.keys()).sort();
  let wasteReductionPct = 0;
  if (months.length >= 2) {
    const first = lossByMonth.get(months[0]) ?? 0;
    const latest = lossByMonth.get(months[months.length - 1]) ?? 0;
    if (first > 0) {
      const raw = Math.round(((first - latest) / first) * 100);
      wasteReductionPct = Math.max(0, Math.min(100, raw));
    }
  }

  return { totalWasteLossBRL, wasteReductionPct };
}

/**
 * Taxa de aproveitamento: valor em estoque ÷ (valor em estoque + perdas).
 */
export function computeUtilizationRate(
  inventoryValueBRL: number,
  wasteLossBRL: number,
  productCount: number,
  wasteCount: number
): number {
  const total = inventoryValueBRL + wasteLossBRL;
  if (total > 0) return Math.round((inventoryValueBRL / total) * 100);
  return productCount > 0 && wasteCount === 0 ? 100 : 0;
}
