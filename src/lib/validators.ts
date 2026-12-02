/**
 * Schemas Zod centralizados do Despensa+.
 *
 * Compartilhados entre formulários (react-hook-form + zodResolver), serviços
 * de domínio (`src/services/`), hidratação do `localStorage` e as rotas de API
 * (`src/app/api/`). Qualquer regra de validação nova deve nascer aqui.
 */
import { z } from "zod";
import type { MeasurementUnit, ProductCategory, StorageLocation } from "@/types/product";
import type { DisposalReason } from "@/types/waste-record";

// ---------------------------------------------------------------------------
// Enums de domínio
// ---------------------------------------------------------------------------

export const PRODUCT_CATEGORY_VALUES = [
  "Hortifruti",
  "Grãos e Cereais",
  "Laticínios e Ovos",
  "Carnes e Proteínas",
  "Padaria e Matinais",
  "Mercearia e Temperos",
  "Bebidas",
  "Congelados",
] as const satisfies readonly ProductCategory[];

export const MEASUREMENT_UNIT_VALUES = [
  "un",
  "kg",
  "g",
  "L",
  "ml",
  "dz",
  "pct",
  "cx",
  "maço",
  "pote",
] as const satisfies readonly MeasurementUnit[];

export const STORAGE_LOCATION_VALUES = [
  "Despensa",
  "Geladeira",
  "Freezer",
  "Fruteira",
] as const satisfies readonly StorageLocation[];

export const DISPOSAL_REASON_VALUES = [
  "expired",
  "spoiled",
  "excess_purchase",
  "other",
] as const satisfies readonly DisposalReason[];

export const productCategorySchema = z.enum(PRODUCT_CATEGORY_VALUES);
export const measurementUnitSchema = z.enum(MEASUREMENT_UNIT_VALUES);
export const storageLocationSchema = z.enum(STORAGE_LOCATION_VALUES);
export const disposalReasonSchema = z.enum(DISPOSAL_REASON_VALUES);
export const userRoleSchema = z.enum(["admin", "user"]);
export const shoppingListStatusSchema = z.enum([
  "planejada",
  "em_andamento",
  "concluida",
]);

// ---------------------------------------------------------------------------
// Primitivos reutilizáveis
// ---------------------------------------------------------------------------

/** Data no formato ISO local `YYYY-MM-DD` (aceita sufixo de horário). */
export const isoDateSchema = z
  .string()
  .min(1, "Informe uma data.")
  .refine((value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return false;
    const [, y, m, d] = match.map(Number);
    const date = new Date(y, m - 1, d);
    return (
      date.getFullYear() === y &&
      date.getMonth() === m - 1 &&
      date.getDate() === d
    );
  }, "Data inválida. Use o formato DD/MM/AAAA.");

const nonNegativeNumber = (message: string) =>
  z.coerce.number({ invalid_type_error: message }).finite(message).min(0, message);

// ---------------------------------------------------------------------------
// Produtos
// ---------------------------------------------------------------------------

export const productFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome do produto deve ter pelo menos 2 caracteres.")
    .max(80, "O nome do produto deve ter no máximo 80 caracteres."),
  category: productCategorySchema,
  quantity: nonNegativeNumber("A quantidade não pode ser negativa."),
  minQuantity: nonNegativeNumber("O estoque mínimo não pode ser negativo."),
  unit: measurementUnitSchema,
  expirationDate: z
    .string()
    .min(1, "Informe a data de validade do produto.")
    .pipe(isoDateSchema),
  location: storageLocationSchema,
  estimatedPrice: nonNegativeNumber("O valor estimado não pode ser negativo."),
  notes: z.string().max(500, "Observações com no máximo 500 caracteres.").optional(),
});

export type ProductFormSchemaValues = z.infer<typeof productFormSchema>;

/**
 * Produto persistido. Mais tolerante que o formulário para não descartar
 * registros antigos válidos na hidratação (ex.: nomes curtos legados).
 */
export const productSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: productCategorySchema,
  quantity: z.number().finite().transform((v) => Math.max(0, v)),
  minQuantity: z.number().finite().transform((v) => Math.max(0, v)),
  unit: measurementUnitSchema,
  expirationDate: isoDateSchema,
  addedAt: z.string().min(1),
  updatedAt: z.string().min(1),
  location: storageLocationSchema,
  estimatedPrice: z.number().finite().transform((v) => Math.max(0, v)),
  notes: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Listas de compras
// ---------------------------------------------------------------------------

export const shoppingListItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome do item com pelo menos 2 caracteres."),
  category: productCategorySchema,
  quantity: z.coerce
    .number()
    .finite()
    .positive("A quantidade deve ser maior que zero."),
  unit: measurementUnitSchema,
  estimatedPrice: nonNegativeNumber("O preço estimado não pode ser negativo."),
  defaultLocation: storageLocationSchema.optional(),
  defaultShelfLifeDays: z.coerce.number().int().min(0).max(3650).optional(),
});

export const shoppingListItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: productCategorySchema,
  quantity: z.number().finite(),
  unit: measurementUnitSchema,
  estimatedPrice: z.number().finite(),
  purchased: z.boolean(),
  addedToInventory: z.boolean().optional(),
  defaultLocation: storageLocationSchema.optional(),
  defaultShelfLifeDays: z.number().optional(),
});

export const shoppingListSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  createdAt: z.string().min(1),
  status: shoppingListStatusSchema,
  items: z.array(shoppingListItemSchema),
});

export const createShoppingListFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe um nome com pelo menos 2 caracteres para a lista."),
  description: z.string().optional(),
  includeOutOfStockItems: z.boolean().default(true),
});

export type CreateShoppingListFormValues = z.infer<
  typeof createShoppingListFormSchema
>;

// ---------------------------------------------------------------------------
// Descartes
// ---------------------------------------------------------------------------

export const wasteRecordFormSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(2, "Informe o nome do alimento descartado."),
  category: productCategorySchema,
  quantity: z.coerce
    .number()
    .finite()
    .positive("A quantidade descartada deve ser maior que zero."),
  unit: measurementUnitSchema,
  disposalDate: z
    .string()
    .min(1, "Informe a data do descarte.")
    .pipe(isoDateSchema),
  reason: disposalReasonSchema,
  estimatedLoss: nonNegativeNumber("O valor estimado não pode ser negativo."),
  notes: z.string().optional(),
  deductFromInventory: z.boolean().default(true),
});

export type WasteRecordFormValues = z.infer<typeof wasteRecordFormSchema>;

/** Novo descarte (validação estrita usada pelo serviço). */
export const wasteRecordInputSchema = wasteRecordFormSchema
  .omit({ deductFromInventory: true })
  .extend({
    id: z.string().min(1),
    productId: z.string().optional(),
  });

/** Descarte persistido (tolerante na hidratação). */
export const wasteRecordSchema = z.object({
  id: z.string().min(1),
  productId: z.string().optional(),
  productName: z.string().min(1),
  category: productCategorySchema,
  quantity: z.number().finite(),
  unit: measurementUnitSchema,
  disposalDate: z.string().min(1),
  reason: disposalReasonSchema,
  estimatedLoss: z.number().finite(),
  notes: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Autenticação e contas
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Informe seu e-mail ou login de acesso."),
  password: z.string().min(1, "Informe sua senha."),
});

/** Login aceita identificadores sem `@` (ex.: `despensa.adm.local.com`). */
export const loginIdentifierSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Informe um e-mail ou identificador de login válido.")
  .max(120, "O login deve ter no máximo 120 caracteres.")
  .regex(/^\S+$/, "O login não pode conter espaços.");

export const createUserAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome completo ou identificação do usuário.")
    .max(80, "O nome deve ter no máximo 80 caracteres."),
  email: loginIdentifierSchema,
  password: z
    .string()
    .min(4, "A senha deve ter pelo menos 4 caracteres.")
    .max(128, "A senha deve ter no máximo 128 caracteres."),
});

export type CreateUserAccountInput = z.input<typeof createUserAccountSchema>;

export const systemUserAccountSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(1),
  password: z.string().min(1),
  role: userRoleSchema,
  createdAt: z.string().min(1),
});

export const authenticatedSessionSchema = z.object({
  userId: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(1),
  role: userRoleSchema,
  loggedInAt: z.string().min(1),
});

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "O nome de exibição deve ter pelo menos 2 caracteres.")
    .max(80, "O nome deve ter no máximo 80 caracteres."),
  email: loginIdentifierSchema,
});

// ---------------------------------------------------------------------------
// Preferências, atividades e notificações
// ---------------------------------------------------------------------------

export const userPreferencesSchema = z.object({
  householdName: z.string().trim().min(1).max(80),
  userName: z.string(),
  userEmail: z.string(),
  userRole: z.string(),
  residentsCount: z.coerce.number().int().min(1).max(20),
  alertDaysBeforeExpiration: z.coerce.number().int().min(1).max(60),
  enableLowStockAlerts: z.boolean(),
  enableExpirationNotifications: z.boolean(),
  enableWeeklySummary: z.boolean(),
  monthlyWasteReductionGoalPct: z.coerce.number().min(5).max(95),
});

export const userPreferencesUpdateSchema = userPreferencesSchema.partial();

export const activityEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "product_added",
    "quantity_updated",
    "product_depleted",
    "waste_recorded",
    "list_created",
    "list_imported",
  ]),
  title: z.string(),
  description: z.string(),
  timestamp: z.string(),
});

export const notificationStateSchema = z.object({
  readIds: z.array(z.string()),
  dismissedIds: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Valida um array item a item, descartando apenas os registros corrompidos
 * em vez de rejeitar todo o conjunto (útil na hidratação do armazenamento).
 */
export function parseArrayLenient<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  value: unknown
): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: T[] = [];
  for (const entry of value) {
    const parsed = schema.safeParse(entry);
    if (parsed.success) result.push(parsed.data);
  }
  return result;
}

/** Primeira mensagem de erro legível de um `ZodError`. */
export function getFirstZodMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
}
