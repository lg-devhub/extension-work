/**
 * GET /api/database/accounts  — Lê a planilha isolada `database/despensa-contas.xlsx`.
 * PUT /api/database/accounts  — Grava a planilha isolada (ou responde modo serverless na Vercel).
 */
import { excelAccountsPayloadSchema } from "@/lib/excel/schema";
import { ExcelParseError } from "@/lib/excel/workbook-parser";
import { ApiError, ok, parseJsonBody, withApiHandler } from "@/lib/server/api-response";
import {
  readLocalAccountsWorkbook,
  writeLocalAccountsWorkbook,
} from "@/lib/server/excel-disk-store";
import { ensureAdminAccount } from "@/services/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async () => {
  try {
    const result = await readLocalAccountsWorkbook();
    return ok(result);
  } catch (err) {
    if (err instanceof ExcelParseError) {
      throw new ApiError("VALIDATION_ERROR", err.message);
    }
    throw err;
  }
});

export const PUT = withApiHandler(async (request) => {
  const payload = await parseJsonBody(request, excelAccountsPayloadSchema);
  const safeAccounts = ensureAdminAccount(payload.userAccounts);
  const result = await writeLocalAccountsWorkbook(safeAccounts);
  return ok(result);
});
