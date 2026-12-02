/**
 * Leitor e validador de planilhas `.xlsx` com `exceljs` + Zod (somente servidor).
 *
 * Reconstrói com segurança o estado completo da despensa (`despensa-dados.xlsx`)
 * e a lista isolada de contas (`despensa-contas.xlsx`), tolerando formatações
 * comuns do Excel (datas nativas, DD/MM/AAAA, rich text, fórmulas, Sim/Não).
 */
import ExcelJS from "exceljs";
import { INITIAL_USER_PREFERENCES } from "@/data/initial-data";
import { DISPOSAL_REASON_LABELS } from "@/lib/constants";
import { getTodayISO } from "@/lib/formatters";
import { generateId } from "@/lib/id";
import {
  activityEventSchema,
  disposalReasonSchema,
  notificationStateSchema,
  productSchema,
  shoppingListItemSchema,
  shoppingListSchema,
  systemUserAccountSchema,
  userPreferencesSchema,
  wasteRecordSchema,
} from "@/lib/validators";
import { ensureAdminAccount } from "@/services/auth-service";
import { EMPTY_NOTIFICATION_STATE, MAX_ACTIVITIES } from "@/services/persistence-service";
import { computeListStatus } from "@/services/shopping-service";
import type {
  AccountsImportSummary,
  DataImportSummary,
  ExcelDataSnapshot,
} from "@/types/api";
import type { SystemUserAccount } from "@/types/auth";
import type { Product } from "@/types/product";
import type { ShoppingList, ShoppingListItem } from "@/types/shopping-list";
import type {
  ActivityEvent,
  DisposalReason,
  NotificationState,
  UserPreferences,
  WasteRecord,
} from "@/types/waste-record";
import { ACCOUNTS_SHEET_NAMES, DATA_SHEET_NAMES } from "./schema";

export class ExcelParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExcelParseError";
  }
}

export interface ParsedDataWorkbookResult {
  snapshot: ExcelDataSnapshot;
  summary: DataImportSummary;
  warnings: string[];
}

export interface ParsedAccountsWorkbookResult {
  userAccounts: SystemUserAccount[];
  summary: AccountsImportSummary;
  warnings: string[];
}

function toExcelArrayBuffer(input: Uint8Array | ArrayBuffer): ArrayBuffer {
  if (input instanceof ArrayBuffer) return input;
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy.buffer;
}

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function unwrapCellValue(raw: ExcelJS.CellValue): unknown {
  if (raw === null || raw === undefined) return "";
  if (raw instanceof Date) return raw;
  if (typeof raw === "object") {
    if ("richText" in raw && Array.isArray(raw.richText)) {
      return raw.richText.map((part) => part.text).join("");
    }
    if ("result" in raw && raw.result !== undefined) {
      return unwrapCellValue(raw.result as ExcelJS.CellValue);
    }
    if ("text" in raw && typeof raw.text === "string") {
      return raw.text;
    }
    if ("error" in raw) {
      return "";
    }
  }
  return raw;
}

function cellToString(raw: ExcelJS.CellValue): string {
  const val = unwrapCellValue(raw);
  if (val instanceof Date) {
    return formatDateToISO(val);
  }
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function cellToNumber(raw: ExcelJS.CellValue): number | null {
  const val = unwrapCellValue(raw);
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;

  // Remove símbolo monetário e espaços; trata vírgula decimal brasileira.
  const cleaned = trimmed.replace(/[R$\s]/g, "");
  const normalized =
    cleaned.includes(",") && cleaned.includes(".")
      ? cleaned.replace(/\./g, "").replace(",", ".")
      : cleaned.replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function cellToBoolean(raw: ExcelJS.CellValue, fallback = false): boolean {
  const val = unwrapCellValue(raw);
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const text = String(val ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (["sim", "true", "1", "yes", "ativo", "verdadeiro"].includes(text)) {
    return true;
  }
  if (["nao", "false", "0", "no", "inativo", "falso"].includes(text)) {
    return false;
  }
  return fallback;
}

function formatDateToISO(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function cellToISODate(raw: ExcelJS.CellValue): string {
  const val = unwrapCellValue(raw);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return formatDateToISO(val);
  }
  const text = String(val ?? "").trim();
  if (!text) return "";

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;

  return text;
}

function buildHeaderIndex(sheet: ExcelJS.Worksheet): Map<string, number> {
  const map = new Map<string, number>();
  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    const normalized = normalizeHeader(cellToString(cell.value));
    if (normalized) map.set(normalized, colNumber);
  });
  return map;
}

function readCell(
  row: ExcelJS.Row,
  headers: Map<string, number>,
  aliases: string[]
): ExcelJS.CellValue {
  for (const alias of aliases) {
    const colIndex = headers.get(normalizeHeader(alias));
    if (colIndex !== undefined) {
      return row.getCell(colIndex).value;
    }
  }
  return null;
}

function isRowEmpty(row: ExcelJS.Row): boolean {
  let hasContent = false;
  row.eachCell((cell) => {
    if (cellToString(cell.value) !== "") {
      hasContent = true;
    }
  });
  return !hasContent;
}

function resolveDisposalReason(
  codeRaw: string,
  labelRaw: string
): DisposalReason | null {
  const direct = disposalReasonSchema.safeParse(codeRaw.trim().toLowerCase());
  if (direct.success) return direct.data;

  const normalizedLabel = labelRaw.trim().toLowerCase();
  for (const [key, label] of Object.entries(DISPOSAL_REASON_LABELS)) {
    if (label.toLowerCase() === normalizedLabel) {
      return key as DisposalReason;
    }
  }
  return null;
}

async function loadWorkbook(input: Uint8Array | ArrayBuffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(toExcelArrayBuffer(input));
  } catch {
    throw new ExcelParseError(
      "O arquivo enviado não é uma planilha Excel (.xlsx) válida ou está corrompido."
    );
  }
  return workbook;
}

/**
 * Lê e valida uma planilha geral da despensa (`despensa-dados.xlsx`).
 */
export async function parseDataWorkbookBuffer(
  input: Uint8Array | ArrayBuffer
): Promise<ParsedDataWorkbookResult> {
  const workbook = await loadWorkbook(input);
  const warnings: string[] = [];

  const estoqueSheet = workbook.getWorksheet(DATA_SHEET_NAMES.estoque);
  const listasSheet = workbook.getWorksheet(DATA_SHEET_NAMES.listasCompras);
  const itensSheet = workbook.getWorksheet(DATA_SHEET_NAMES.itensListasCompras);
  const wasteSheet = workbook.getWorksheet(DATA_SHEET_NAMES.historicoDescarte);
  const activitiesSheet = workbook.getWorksheet(DATA_SHEET_NAMES.atividades);
  const prefsSheet = workbook.getWorksheet(DATA_SHEET_NAMES.preferencias);
  const accountsSheet = workbook.getWorksheet(ACCOUNTS_SHEET_NAMES.contasUsuarios);

  const hasAnyDataSheet = Boolean(
    estoqueSheet || listasSheet || wasteSheet || prefsSheet || activitiesSheet
  );

  if (!hasAnyDataSheet) {
    if (accountsSheet) {
      throw new ExcelParseError(
        "Esta parece ser a planilha de Contas de Usuários (despensa-contas.xlsx). Utilize o botão de importar contas para este arquivo."
      );
    }
    throw new ExcelParseError(
      "Planilha não reconhecida. Certifique-se de enviar uma planilha gerada pelo Despensa+ (abas Estoque, Listas_de_Compras, Historico_Descarte ou Preferencias)."
    );
  }

  const today = getTodayISO();

  // 1. Produtos (Estoque)
  const products: Product[] = [];
  if (estoqueSheet) {
    const headers = buildHeaderIndex(estoqueSheet);
    estoqueSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const candidate = {
        id: cellToString(readCell(row, headers, ["ID"])) || generateId("prod"),
        name: cellToString(readCell(row, headers, ["Nome", "Produto"])),
        category: cellToString(readCell(row, headers, ["Categoria"])),
        location: cellToString(
          readCell(row, headers, ["Local / Setor", "Local", "Setor"])
        ),
        quantity: cellToNumber(readCell(row, headers, ["Quantidade"])) ?? 0,
        minQuantity:
          cellToNumber(readCell(row, headers, ["Estoque Mínimo", "Estoque Minimo"])) ?? 0,
        unit: cellToString(readCell(row, headers, ["Unidade"])),
        expirationDate: cellToISODate(readCell(row, headers, ["Validade"])),
        estimatedPrice:
          cellToNumber(
            readCell(row, headers, ["Preço Estimado (R$)", "Preco Estimado (R$)", "Preço"])
          ) ?? 0,
        notes:
          cellToString(readCell(row, headers, ["Observações", "Observacoes"])) ||
          undefined,
        addedAt: cellToISODate(readCell(row, headers, ["Criado em"])) || today,
        updatedAt: cellToISODate(readCell(row, headers, ["Atualizado em"])) || today,
      };

      const parsed = productSchema.safeParse(candidate);
      if (parsed.success) {
        products.push(parsed.data);
      } else {
        warnings.push(`Aba Estoque (linha ${rowNumber}): registro ignorado por dados inválidos.`);
      }
    });
  }

  // 2. Itens de Listas de Compras agrupados por listId
  const itemsByListId = new Map<string, ShoppingListItem[]>();
  const listNamesFromItems = new Map<string, string>();
  let totalShoppingItems = 0;

  if (itensSheet) {
    const headers = buildHeaderIndex(itensSheet);
    itensSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const listId = cellToString(readCell(row, headers, ["ID da Lista", "listId"]));
      const listName = cellToString(readCell(row, headers, ["Nome da Lista", "listName"]));
      if (!listId) {
        warnings.push(
          `Aba Itens_Listas_Compras (linha ${rowNumber}): item sem ID da Lista ignorado.`
        );
        return;
      }

      const defaultLocationRaw = cellToString(
        readCell(row, headers, ["Local Padrão", "Local Padrao"])
      );
      const defaultShelfLifeRaw = cellToNumber(
        readCell(row, headers, ["Validade Padrão (dias)", "Validade Padrao (dias)"])
      );

      const candidate = {
        id: cellToString(readCell(row, headers, ["ID do Item", "ID"])) || generateId("item"),
        name: cellToString(readCell(row, headers, ["Produto", "Nome"])),
        category: cellToString(readCell(row, headers, ["Categoria"])),
        quantity: cellToNumber(readCell(row, headers, ["Quantidade"])) ?? 1,
        unit: cellToString(readCell(row, headers, ["Unidade"])),
        estimatedPrice:
          cellToNumber(
            readCell(row, headers, ["Preço Estimado (R$)", "Preco Estimado (R$)"])
          ) ?? 0,
        purchased: cellToBoolean(readCell(row, headers, ["Comprado"]), false),
        addedToInventory: cellToBoolean(
          readCell(row, headers, ["Convertido ao Estoque"]),
          false
        ),
        defaultLocation: defaultLocationRaw || undefined,
        defaultShelfLifeDays:
          defaultShelfLifeRaw !== null ? Math.round(defaultShelfLifeRaw) : undefined,
      };

      const parsed = shoppingListItemSchema.safeParse(candidate);
      if (parsed.success) {
        const listItems = itemsByListId.get(listId) ?? [];
        listItems.push(parsed.data);
        itemsByListId.set(listId, listItems);
        if (listName) listNamesFromItems.set(listId, listName);
        totalShoppingItems += 1;
      } else {
        warnings.push(
          `Aba Itens_Listas_Compras (linha ${rowNumber}): item ignorado por dados inválidos.`
        );
      }
    });
  }

  // 3. Listas de Compras
  const shoppingLists: ShoppingList[] = [];
  const seenListIds = new Set<string>();

  if (listasSheet) {
    const headers = buildHeaderIndex(listasSheet);
    listasSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const id = cellToString(readCell(row, headers, ["ID"])) || generateId("list");
      const items = itemsByListId.get(id) ?? [];
      const candidate = {
        id,
        name: cellToString(readCell(row, headers, ["Nome"])),
        description:
          cellToString(readCell(row, headers, ["Descrição", "Descricao"])) || undefined,
        createdAt:
          cellToISODate(readCell(row, headers, ["Data de Criação", "Data de Criacao"])) ||
          today,
        status: computeListStatus(items),
        items,
      };

      const parsed = shoppingListSchema.safeParse(candidate);
      if (parsed.success) {
        shoppingLists.push(parsed.data);
        seenListIds.add(parsed.data.id);
      } else {
        warnings.push(
          `Aba Listas_de_Compras (linha ${rowNumber}): lista ignorada por dados inválidos.`
        );
      }
    });
  }

  // Garante listas órfãs caso existam itens sem cabeçalho correspondente
  for (const [listId, items] of itemsByListId.entries()) {
    if (seenListIds.has(listId)) continue;
    shoppingLists.push({
      id: listId,
      name: listNamesFromItems.get(listId) || "Lista Importada",
      createdAt: today,
      status: computeListStatus(items),
      items,
    });
  }

  // 4. Histórico de Descarte
  const wasteRecords: WasteRecord[] = [];
  if (wasteSheet) {
    const headers = buildHeaderIndex(wasteSheet);
    wasteSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const reasonCode = cellToString(
        readCell(row, headers, ["Motivo (Código)", "Motivo (Codigo)"])
      );
      const reasonLabel = cellToString(readCell(row, headers, ["Motivo"]));
      const resolvedReason = resolveDisposalReason(reasonCode, reasonLabel);

      const candidate = {
        id: cellToString(readCell(row, headers, ["ID"])) || generateId("waste"),
        productId:
          cellToString(readCell(row, headers, ["ID do Produto"])) || undefined,
        productName: cellToString(readCell(row, headers, ["Produto", "Nome"])),
        category: cellToString(readCell(row, headers, ["Categoria"])),
        quantity: cellToNumber(readCell(row, headers, ["Quantidade"])) ?? 0,
        unit: cellToString(readCell(row, headers, ["Unidade"])),
        disposalDate:
          cellToISODate(readCell(row, headers, ["Data do Descarte"])) || today,
        reason: resolvedReason ?? "other",
        estimatedLoss:
          cellToNumber(
            readCell(row, headers, ["Perda Estimada (R$)", "Valor Estimado (R$)"])
          ) ?? 0,
        notes:
          cellToString(readCell(row, headers, ["Observações", "Observacoes"])) ||
          undefined,
      };

      const parsed = wasteRecordSchema.safeParse(candidate);
      if (parsed.success) {
        wasteRecords.push(parsed.data);
      } else {
        warnings.push(
          `Aba Historico_Descarte (linha ${rowNumber}): registro ignorado por dados inválidos.`
        );
      }
    });
  }

  // 5. Atividades
  const activities: ActivityEvent[] = [];
  if (activitiesSheet) {
    const headers = buildHeaderIndex(activitiesSheet);
    activitiesSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const candidate = {
        id: cellToString(readCell(row, headers, ["ID"])) || generateId("act"),
        type: cellToString(readCell(row, headers, ["Tipo"])),
        title: cellToString(readCell(row, headers, ["Título", "Titulo"])),
        description: cellToString(readCell(row, headers, ["Descrição", "Descricao"])),
        timestamp:
          cellToString(readCell(row, headers, ["Data / Hora", "Timestamp"])) ||
          new Date().toISOString(),
      };
      const parsed = activityEventSchema.safeParse(candidate);
      if (parsed.success) {
        activities.push(parsed.data);
      }
    });
  }

  // 6. Preferências + estado de notificações
  let preferences: UserPreferences = { ...INITIAL_USER_PREFERENCES };
  let notificationState: NotificationState = { ...EMPTY_NOTIFICATION_STATE };

  if (prefsSheet) {
    const headers = buildHeaderIndex(prefsSheet);
    const rawPrefs: Record<string, unknown> = {};
    let readIdsRaw: string | null = null;
    let dismissedIdsRaw: string | null = null;

    prefsSheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1 || isRowEmpty(row)) return;
      const key = cellToString(readCell(row, headers, ["Chave", "Key"]));
      const valCell = readCell(row, headers, ["Valor", "Value"]);
      if (!key) return;

      if (key === "notificationReadIds") {
        readIdsRaw = cellToString(valCell);
        return;
      }
      if (key === "notificationDismissedIds") {
        dismissedIdsRaw = cellToString(valCell);
        return;
      }

      if (
        key === "enableLowStockAlerts" ||
        key === "enableExpirationNotifications" ||
        key === "enableWeeklySummary"
      ) {
        rawPrefs[key] = cellToBoolean(valCell, true);
      } else if (
        key === "residentsCount" ||
        key === "alertDaysBeforeExpiration" ||
        key === "monthlyWasteReductionGoalPct"
      ) {
        const num = cellToNumber(valCell);
        if (num !== null) rawPrefs[key] = num;
      } else {
        rawPrefs[key] = cellToString(valCell);
      }
    });

    const parsedPrefs = userPreferencesSchema.partial().safeParse(rawPrefs);
    if (parsedPrefs.success) {
      preferences = { ...preferences, ...parsedPrefs.data };
    }

    try {
      const parsedNotif = notificationStateSchema.safeParse({
        readIds: readIdsRaw ? (JSON.parse(readIdsRaw) as unknown) : [],
        dismissedIds: dismissedIdsRaw ? (JSON.parse(dismissedIdsRaw) as unknown) : [],
      });
      if (parsedNotif.success) {
        notificationState = parsedNotif.data;
      }
    } catch {
      // Mantém estado de notificações vazio se o JSON interno foi editado manualmente
    }
  }

  const snapshot: ExcelDataSnapshot = {
    products,
    shoppingLists,
    wasteRecords,
    activities: activities.slice(0, MAX_ACTIVITIES),
    preferences,
    notificationState,
  };

  return {
    snapshot,
    summary: {
      productsCount: products.length,
      shoppingListsCount: shoppingLists.length,
      shoppingItemsCount: totalShoppingItems,
      wasteRecordsCount: wasteRecords.length,
      activitiesCount: snapshot.activities.length,
    },
    warnings,
  };
}

/**
 * Lê e valida a planilha isolada de contas (`despensa-contas.xlsx`).
 */
export async function parseAccountsWorkbookBuffer(
  input: Uint8Array | ArrayBuffer
): Promise<ParsedAccountsWorkbookResult> {
  const workbook = await loadWorkbook(input);
  const warnings: string[] = [];

  const accountsSheet = workbook.getWorksheet(ACCOUNTS_SHEET_NAMES.contasUsuarios);
  if (!accountsSheet) {
    const hasDataSheet = Boolean(workbook.getWorksheet(DATA_SHEET_NAMES.estoque));
    if (hasDataSheet) {
      throw new ExcelParseError(
        "Esta parece ser a planilha geral da despensa (despensa-dados.xlsx). Utilize o botão de importar planilha geral para este arquivo."
      );
    }
    throw new ExcelParseError(
      "Planilha de contas inválida: a aba 'Contas_Usuarios' não foi encontrada."
    );
  }

  const headers = buildHeaderIndex(accountsSheet);
  const parsedAccounts: SystemUserAccount[] = [];
  const today = getTodayISO();

  accountsSheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || isRowEmpty(row)) return;
    const roleRaw = cellToString(readCell(row, headers, ["Perfil", "Role"]))
      .toLowerCase()
      .trim();
    const role = roleRaw === "admin" || roleRaw === "administrador" ? "admin" : "user";

    const candidate = {
      id: cellToString(readCell(row, headers, ["ID"])) || generateId("user"),
      name: cellToString(readCell(row, headers, ["Nome"])),
      email: cellToString(
        readCell(row, headers, ["E-mail / Login", "Email / Login", "Email", "Login"])
      ),
      password: cellToString(readCell(row, headers, ["Senha", "Password"])),
      role,
      createdAt:
        cellToISODate(readCell(row, headers, ["Data de Criação", "Data de Criacao"])) ||
        today,
    };

    const parsed = systemUserAccountSchema.safeParse(candidate);
    if (parsed.success) {
      parsedAccounts.push(parsed.data);
    } else {
      warnings.push(
        `Aba Contas_Usuarios (linha ${rowNumber}): conta ignorada por campos obrigatórios ausentes ou inválidos.`
      );
    }
  });

  const userAccounts = ensureAdminAccount(parsedAccounts);

  return {
    userAccounts,
    summary: {
      totalAccounts: userAccounts.length,
      standardUsersCount: userAccounts.filter((acc) => acc.role === "user").length,
    },
    warnings,
  };
}
