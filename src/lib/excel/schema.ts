/**
 * Esquema oficial das duas planilhas Excel isoladas do Despensa+:
 *
 * 1. `despensa-dados.xlsx` (7 abas):
 *    Estoque, Setores_e_Resumo, Listas_de_Compras, Itens_Listas_Compras,
 *    Historico_Descarte, Atividades e Preferencias.
 *
 * 2. `despensa-contas.xlsx` (1 aba isolada):
 *    Contas_Usuarios (Administrador padrão + todas as contas criadas por ele).
 */
import { z } from "zod";
import {
  activityEventSchema,
  notificationStateSchema,
  productSchema,
  shoppingListSchema,
  systemUserAccountSchema,
  userPreferencesSchema,
  userRoleSchema,
  wasteRecordSchema,
} from "@/lib/validators";

export const EXCEL_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const EXCEL_FILENAMES = {
  data: "despensa-dados.xlsx",
  accounts: "despensa-contas.xlsx",
} as const;

export const DATA_SHEET_NAMES = {
  estoque: "Estoque",
  setoresResumo: "Setores_e_Resumo",
  listasCompras: "Listas_de_Compras",
  itensListasCompras: "Itens_Listas_Compras",
  historicoDescarte: "Historico_Descarte",
  atividades: "Atividades",
  preferencias: "Preferencias",
} as const;

export const ACCOUNTS_SHEET_NAMES = {
  contasUsuarios: "Contas_Usuarios",
} as const;

export const MAX_EXCEL_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ExcelColumnSpec {
  header: string;
  key: string;
  width: number;
  numFmt?: string;
}

export const ESTOQUE_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID", key: "id", width: 22 },
  { header: "Nome", key: "name", width: 30 },
  { header: "Categoria", key: "category", width: 22 },
  { header: "Local / Setor", key: "location", width: 16 },
  { header: "Quantidade", key: "quantity", width: 14, numFmt: "#,##0.##" },
  { header: "Estoque Mínimo", key: "minQuantity", width: 16, numFmt: "#,##0.##" },
  { header: "Unidade", key: "unit", width: 12 },
  { header: "Validade", key: "expirationDate", width: 15 },
  { header: "Preço Estimado (R$)", key: "estimatedPrice", width: 20, numFmt: '"R$" #,##0.00' },
  { header: "Valor Total (R$)", key: "totalValue", width: 18, numFmt: '"R$" #,##0.00' },
  { header: "Status", key: "status", width: 20 },
  { header: "Observações", key: "notes", width: 34 },
  { header: "Criado em", key: "addedAt", width: 15 },
  { header: "Atualizado em", key: "updatedAt", width: 15 },
];

export const SETORES_RESUMO_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "Tipo de Agrupamento", key: "groupType", width: 22 },
  { header: "Setor / Categoria", key: "name", width: 26 },
  { header: "Produtos Cadastrados", key: "totalProducts", width: 20, numFmt: "#,##0" },
  { header: "Itens em Estoque", key: "inStockCount", width: 18, numFmt: "#,##0" },
  { header: "Sem Estoque", key: "outOfStockCount", width: 15, numFmt: "#,##0" },
  { header: "Vencidos", key: "expiredCount", width: 13, numFmt: "#,##0" },
  { header: "Vencendo em Breve", key: "expiringSoonCount", width: 19, numFmt: "#,##0" },
  { header: "Valor Estimado (R$)", key: "totalValueBRL", width: 20, numFmt: '"R$" #,##0.00' },
];

export const LISTAS_COMPRAS_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID", key: "id", width: 22 },
  { header: "Nome", key: "name", width: 30 },
  { header: "Descrição", key: "description", width: 36 },
  { header: "Status (Código)", key: "statusCode", width: 16 },
  { header: "Status", key: "statusLabel", width: 18 },
  { header: "Data de Criação", key: "createdAt", width: 16 },
  { header: "Total de Itens", key: "totalItems", width: 15, numFmt: "#,##0" },
  { header: "Itens Comprados", key: "purchasedItems", width: 17, numFmt: "#,##0" },
  { header: "Valor Estimado (R$)", key: "estimatedTotalBRL", width: 20, numFmt: '"R$" #,##0.00' },
];

export const ITENS_LISTAS_COMPRAS_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID da Lista", key: "listId", width: 22 },
  { header: "Nome da Lista", key: "listName", width: 26 },
  { header: "ID do Item", key: "itemId", width: 22 },
  { header: "Produto", key: "name", width: 28 },
  { header: "Categoria", key: "category", width: 22 },
  { header: "Quantidade", key: "quantity", width: 14, numFmt: "#,##0.##" },
  { header: "Unidade", key: "unit", width: 12 },
  { header: "Preço Estimado (R$)", key: "estimatedPrice", width: 20, numFmt: '"R$" #,##0.00' },
  { header: "Comprado", key: "purchased", width: 13 },
  { header: "Convertido ao Estoque", key: "addedToInventory", width: 22 },
  { header: "Local Padrão", key: "defaultLocation", width: 16 },
  { header: "Validade Padrão (dias)", key: "defaultShelfLifeDays", width: 22, numFmt: "#,##0" },
];

export const HISTORICO_DESCARTE_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID", key: "id", width: 22 },
  { header: "ID do Produto", key: "productId", width: 22 },
  { header: "Produto", key: "productName", width: 28 },
  { header: "Categoria", key: "category", width: 22 },
  { header: "Quantidade", key: "quantity", width: 14, numFmt: "#,##0.##" },
  { header: "Unidade", key: "unit", width: 12 },
  { header: "Data do Descarte", key: "disposalDate", width: 17 },
  { header: "Motivo (Código)", key: "reasonCode", width: 18 },
  { header: "Motivo", key: "reasonLabel", width: 28 },
  { header: "Perda Estimada (R$)", key: "estimatedLoss", width: 20, numFmt: '"R$" #,##0.00' },
  { header: "Observações", key: "notes", width: 34 },
];

export const ATIVIDADES_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID", key: "id", width: 22 },
  { header: "Tipo", key: "type", width: 20 },
  { header: "Título", key: "title", width: 34 },
  { header: "Descrição", key: "description", width: 42 },
  { header: "Data / Hora", key: "timestamp", width: 26 },
];

export const PREFERENCIAS_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "Chave", key: "key", width: 30 },
  { header: "Descrição", key: "label", width: 42 },
  { header: "Valor", key: "value", width: 38 },
];

export const CONTAS_USUARIOS_COLUMNS: readonly ExcelColumnSpec[] = [
  { header: "ID", key: "id", width: 24 },
  { header: "Nome", key: "name", width: 28 },
  { header: "E-mail / Login", key: "email", width: 30 },
  { header: "Senha", key: "password", width: 26 },
  { header: "Perfil", key: "role", width: 16 },
  { header: "Data de Criação", key: "createdAt", width: 17 },
];

export const PREFERENCE_LABELS: Record<string, string> = {
  householdName: "Identificação da Residência",
  userName: "Nome de Exibição",
  userEmail: "E-mail / Login da Sessão",
  userRole: "Função / Perfil Exibido",
  residentsCount: "Número de Moradores",
  alertDaysBeforeExpiration: "Antecedência de Alerta de Validade (dias)",
  enableLowStockAlerts: "Alertas de Estoque Baixo",
  enableExpirationNotifications: "Notificações de Vencimento Próximo",
  enableWeeklySummary: "Resumo Semanal de Consumo Consciente",
  monthlyWasteReductionGoalPct: "Meta Mensal de Redução de Desperdício (%)",
  notificationReadIds: "IDs de Notificações Lidas (interno)",
  notificationDismissedIds: "IDs de Notificações Dispensadas (interno)",
};

// ---------------------------------------------------------------------------
// Schemas Zod para validação das rotas de API do Bloco 3
// ---------------------------------------------------------------------------

export const excelDataPayloadSchema = z.object({
  products: z.array(productSchema),
  shoppingLists: z.array(shoppingListSchema),
  wasteRecords: z.array(wasteRecordSchema),
  activities: z.array(activityEventSchema),
  preferences: userPreferencesSchema,
  notificationState: notificationStateSchema.optional(),
});

export type ExcelDataPayload = z.infer<typeof excelDataPayloadSchema>;

export const excelAccountsPayloadSchema = z.object({
  userAccounts: z.array(systemUserAccountSchema),
  requesterRole: userRoleSchema.optional(),
});

export type ExcelAccountsPayload = z.infer<typeof excelAccountsPayloadSchema>;

export const excelExportAccountsRequestSchema = z.object({
  userAccounts: z.array(systemUserAccountSchema),
  requesterRole: userRoleSchema,
});

export type ExcelExportAccountsRequest = z.infer<
  typeof excelExportAccountsRequestSchema
>;
