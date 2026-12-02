/**
 * GET /api/database/data  — Lê a planilha local `database/despensa-dados.xlsx`.
 * PUT /api/database/data  — Grava a planilha local (ou responde modo serverless na Vercel).
 */
import { excelDataPayloadSchema } from "@/lib/excel/schema";
import { ExcelParseError } from "@/lib/excel/workbook-parser";
import { ApiError, ok, parseJsonBody, withApiHandler } from "@/lib/server/api-response";
import {
  readLocalDataWorkbook,
  writeLocalDataWorkbook,
} from "@/lib/server/excel-disk-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withApiHandler(async () => {
  try {
    const result = await readLocalDataWorkbook();
    return ok(result);
  } catch (err) {
    if (err instanceof ExcelParseError) {
      throw new ApiError("VALIDATION_ERROR", err.message);
    }
    throw err;
  }
});

export const PUT = withApiHandler(async (request) => {
  const payload = await parseJsonBody(request, excelDataPayloadSchema);
  const result = await writeLocalDataWorkbook(payload);
  return ok(result);
});
