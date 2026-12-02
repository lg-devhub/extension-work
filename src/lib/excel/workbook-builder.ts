/**
 * Gerador de planilhas `.xlsx` estilizadas com `exceljs` (somente servidor).
 *
 * Produz dois arquivos completamente isolados:
 * 1. `despensa-dados.xlsx` — 7 abas com todo o domínio operacional.
 * 2. `despensa-contas.xlsx` — 1 aba exclusiva com Admin + usuários criados.
 */
import ExcelJS from "exceljs";
import {
  DISPOSAL_REASON_LABELS,
  PRODUCT_CATEGORIES,
  PRODUCT_STATUS_LABELS,
  SHOPPING_LIST_STATUS_LABELS,
  STORAGE_LOCATIONS,
} from "@/lib/constants";
import { getDaysUntilExpiration, getProductStatus } from "@/lib/formatters";
import { ensureAdminAccount } from "@/services/auth-service";
import type { ExcelDataSnapshot } from "@/types/api";
import type { SystemUserAccount } from "@/types/auth";
import type { Product } from "@/types/product";
import {
  ACCOUNTS_SHEET_NAMES,
  ATIVIDADES_COLUMNS,
  CONTAS_USUARIOS_COLUMNS,
  DATA_SHEET_NAMES,
  ESTOQUE_COLUMNS,
  HISTORICO_DESCARTE_COLUMNS,
  ITENS_LISTAS_COMPRAS_COLUMNS,
  LISTAS_COMPRAS_COLUMNS,
  PREFERENCE_LABELS,
  PREFERENCIAS_COLUMNS,
  SETORES_RESUMO_COLUMNS,
  type ExcelColumnSpec,
} from "./schema";

const HEADER_FILL_ARGB = "FF183D2B"; // Forest Green oficial
const HEADER_FONT_ARGB = "FFFFFFFF";
const ZEBRA_FILL_ARGB = "FFF7F8F4";
const TOTAL_FILL_ARGB = "FFEAF4EE";
const BORDER_ARGB = "FFD8DED2";
const TEXT_ARGB = "FF202820";

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: BORDER_ARGB } },
  left: { style: "thin", color: { argb: BORDER_ARGB } },
  bottom: { style: "thin", color: { argb: BORDER_ARGB } },
  right: { style: "thin", color: { argb: BORDER_ARGB } },
};

function createBaseWorkbook(title: string): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  const now = new Date();
  workbook.creator = "Despensa+";
  workbook.lastModifiedBy = "Despensa+";
  workbook.created = now;
  workbook.modified = now;
  workbook.title = title;
  return workbook;
}

function setupSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  columns: readonly ExcelColumnSpec[]
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
  }));

  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL_ARGB },
    };
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: HEADER_FONT_ARGB },
    };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: false };
    cell.border = THIN_BORDER;
  });

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };

  return sheet;
}

function finalizeSheetStyles(
  sheet: ExcelJS.Worksheet,
  columns: readonly ExcelColumnSpec[],
  options?: { highlightLastRow?: boolean }
): void {
  const maxLengths = columns.map((col) => Math.max(col.width, col.header.length + 4));
  const lastRowNumber = sheet.rowCount;

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.height = 21;

    const isHighlightedTotal =
      Boolean(options?.highlightLastRow) && rowNumber === lastRowNumber;
    const isEvenDataRow = rowNumber % 2 === 1;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colSpec = columns[colNumber - 1];
      if (!colSpec) return;

      cell.font = {
        name: "Calibri",
        size: 10.5,
        bold: isHighlightedTotal,
        color: { argb: isHighlightedTotal ? HEADER_FILL_ARGB : TEXT_ARGB },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: colSpec.numFmt ? "right" : "left",
      };
      cell.border = THIN_BORDER;

      if (colSpec.numFmt && typeof cell.value === "number") {
        cell.numFmt = colSpec.numFmt;
      }

      if (isHighlightedTotal) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: TOTAL_FILL_ARGB },
        };
      } else if (isEvenDataRow) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: ZEBRA_FILL_ARGB },
        };
      }

      const textLength = cell.value !== null && cell.value !== undefined
        ? String(cell.value).length + 3
        : 0;
      if (textLength > maxLengths[colNumber - 1]) {
        maxLengths[colNumber - 1] = Math.min(48, textLength);
      }
    });
  });

  columns.forEach((_, idx) => {
    const column = sheet.getColumn(idx + 1);
    column.width = maxLengths[idx];
  });
}

function summarizeGroup(
  products: Product[],
  alertDays: number
): {
  totalProducts: number;
  inStockCount: number;
  outOfStockCount: number;
  expiredCount: number;
  expiringSoonCount: number;
  totalValueBRL: number;
} {
  let inStockCount = 0;
  let outOfStockCount = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;
  let totalValueBRL = 0;

  for (const product of products) {
    if (product.quantity <= 0) {
      outOfStockCount += 1;
      continue;
    }
    inStockCount += 1;
    totalValueBRL += product.quantity * product.estimatedPrice;
    const days = getDaysUntilExpiration(product.expirationDate);
    if (days < 0) {
      expiredCount += 1;
    } else if (days <= alertDays) {
      expiringSoonCount += 1;
    }
  }

  return {
    totalProducts: products.length,
    inStockCount,
    outOfStockCount,
    expiredCount,
    expiringSoonCount,
    totalValueBRL: Number(totalValueBRL.toFixed(2)),
  };
}

async function workbookToNodeBuffer(workbook: ExcelJS.Workbook): Promise<Buffer> {
  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}

/**
 * Constrói a planilha completa de dados da despensa (`despensa-dados.xlsx`)
 * com 7 abas estilizadas e prontas para abertura no Excel / Calc / Google Sheets.
 */
export async function buildDataWorkbookBuffer(
  snapshot: ExcelDataSnapshot
): Promise<Buffer> {
  const workbook = createBaseWorkbook("Despensa+ — Banco de Dados Geral");
  const alertDays = snapshot.preferences.alertDaysBeforeExpiration || 7;

  // 1. Aba Estoque
  const estoqueSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.estoque,
    ESTOQUE_COLUMNS
  );
  for (const product of snapshot.products) {
    const status = getProductStatus(product, alertDays);
    const totalValue = Number(
      (Math.max(0, product.quantity) * Math.max(0, product.estimatedPrice)).toFixed(2)
    );
    estoqueSheet.addRow({
      id: product.id,
      name: product.name,
      category: product.category,
      location: product.location,
      quantity: product.quantity,
      minQuantity: product.minQuantity,
      unit: product.unit,
      expirationDate: product.expirationDate,
      estimatedPrice: product.estimatedPrice,
      totalValue,
      status: PRODUCT_STATUS_LABELS[status],
      notes: product.notes ?? "",
      addedAt: product.addedAt,
      updatedAt: product.updatedAt,
    });
  }
  finalizeSheetStyles(estoqueSheet, ESTOQUE_COLUMNS);

  // 2. Aba Setores_e_Resumo
  const setoresSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.setoresResumo,
    SETORES_RESUMO_COLUMNS
  );
  for (const location of STORAGE_LOCATIONS) {
    const groupProducts = snapshot.products.filter((p) => p.location === location);
    setoresSheet.addRow({
      groupType: "Setor / Local",
      name: location,
      ...summarizeGroup(groupProducts, alertDays),
    });
  }
  for (const category of PRODUCT_CATEGORIES) {
    const groupProducts = snapshot.products.filter((p) => p.category === category);
    setoresSheet.addRow({
      groupType: "Categoria",
      name: category,
      ...summarizeGroup(groupProducts, alertDays),
    });
  }
  setoresSheet.addRow({
    groupType: "TOTAL",
    name: "Resumo Geral do Estoque",
    ...summarizeGroup(snapshot.products, alertDays),
  });
  finalizeSheetStyles(setoresSheet, SETORES_RESUMO_COLUMNS, {
    highlightLastRow: true,
  });

  // 3. Aba Listas_de_Compras & 4. Aba Itens_Listas_Compras
  const listasSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.listasCompras,
    LISTAS_COMPRAS_COLUMNS
  );
  const itensSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.itensListasCompras,
    ITENS_LISTAS_COMPRAS_COLUMNS
  );

  for (const list of snapshot.shoppingLists) {
    const purchasedItems = list.items.filter((item) => item.purchased).length;
    const estimatedTotalBRL = Number(
      list.items
        .reduce((acc, item) => acc + item.quantity * item.estimatedPrice, 0)
        .toFixed(2)
    );
    listasSheet.addRow({
      id: list.id,
      name: list.name,
      description: list.description ?? "",
      statusCode: list.status,
      statusLabel: SHOPPING_LIST_STATUS_LABELS[list.status],
      createdAt: list.createdAt,
      totalItems: list.items.length,
      purchasedItems,
      estimatedTotalBRL,
    });

    for (const item of list.items) {
      itensSheet.addRow({
        listId: list.id,
        listName: list.name,
        itemId: item.id,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
        unit: item.unit,
        estimatedPrice: item.estimatedPrice,
        purchased: item.purchased ? "Sim" : "Não",
        addedToInventory: item.addedToInventory ? "Sim" : "Não",
        defaultLocation: item.defaultLocation ?? "",
        defaultShelfLifeDays: item.defaultShelfLifeDays ?? "",
      });
    }
  }
  finalizeSheetStyles(listasSheet, LISTAS_COMPRAS_COLUMNS);
  finalizeSheetStyles(itensSheet, ITENS_LISTAS_COMPRAS_COLUMNS);

  // 5. Aba Historico_Descarte
  const wasteSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.historicoDescarte,
    HISTORICO_DESCARTE_COLUMNS
  );
  for (const record of snapshot.wasteRecords) {
    wasteSheet.addRow({
      id: record.id,
      productId: record.productId ?? "",
      productName: record.productName,
      category: record.category,
      quantity: record.quantity,
      unit: record.unit,
      disposalDate: record.disposalDate,
      reasonCode: record.reason,
      reasonLabel: DISPOSAL_REASON_LABELS[record.reason],
      estimatedLoss: record.estimatedLoss,
      notes: record.notes ?? "",
    });
  }
  finalizeSheetStyles(wasteSheet, HISTORICO_DESCARTE_COLUMNS);

  // 6. Aba Atividades
  const activitiesSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.atividades,
    ATIVIDADES_COLUMNS
  );
  for (const event of snapshot.activities) {
    activitiesSheet.addRow({
      id: event.id,
      type: event.type,
      title: event.title,
      description: event.description,
      timestamp: event.timestamp,
    });
  }
  finalizeSheetStyles(activitiesSheet, ATIVIDADES_COLUMNS);

  // 7. Aba Preferencias
  const prefsSheet = setupSheet(
    workbook,
    DATA_SHEET_NAMES.preferencias,
    PREFERENCIAS_COLUMNS
  );
  const prefEntries: Array<[string, string | number | boolean]> = [
    ["householdName", snapshot.preferences.householdName],
    ["userName", snapshot.preferences.userName],
    ["userEmail", snapshot.preferences.userEmail],
    ["userRole", snapshot.preferences.userRole],
    ["residentsCount", snapshot.preferences.residentsCount],
    ["alertDaysBeforeExpiration", snapshot.preferences.alertDaysBeforeExpiration],
    ["enableLowStockAlerts", snapshot.preferences.enableLowStockAlerts],
    [
      "enableExpirationNotifications",
      snapshot.preferences.enableExpirationNotifications,
    ],
    ["enableWeeklySummary", snapshot.preferences.enableWeeklySummary],
    [
      "monthlyWasteReductionGoalPct",
      snapshot.preferences.monthlyWasteReductionGoalPct,
    ],
  ];

  if (snapshot.notificationState) {
    prefEntries.push([
      "notificationReadIds",
      JSON.stringify(snapshot.notificationState.readIds),
    ]);
    prefEntries.push([
      "notificationDismissedIds",
      JSON.stringify(snapshot.notificationState.dismissedIds),
    ]);
  }

  for (const [key, value] of prefEntries) {
    const formattedValue =
      typeof value === "boolean" ? (value ? "Sim" : "Não") : String(value);
    prefsSheet.addRow({
      key,
      label: PREFERENCE_LABELS[key] ?? key,
      value: formattedValue,
    });
  }
  finalizeSheetStyles(prefsSheet, PREFERENCIAS_COLUMNS);

  return workbookToNodeBuffer(workbook);
}

/**
 * Constrói a planilha isolada de contas (`despensa-contas.xlsx`) contendo o
 * Administrador padrão e todas as contas de usuários criadas por ele.
 */
export async function buildAccountsWorkbookBuffer(
  accounts: SystemUserAccount[]
): Promise<Buffer> {
  const safeAccounts = ensureAdminAccount(accounts);
  const workbook = createBaseWorkbook("Despensa+ — Contas e Acessos");

  const accountsSheet = setupSheet(
    workbook,
    ACCOUNTS_SHEET_NAMES.contasUsuarios,
    CONTAS_USUARIOS_COLUMNS
  );

  for (const account of safeAccounts) {
    accountsSheet.addRow({
      id: account.id,
      name: account.name,
      email: account.email,
      password: account.password,
      role: account.role,
      createdAt: account.createdAt,
    });
  }

  finalizeSheetStyles(accountsSheet, CONTAS_USUARIOS_COLUMNS);
  return workbookToNodeBuffer(workbook);
}
