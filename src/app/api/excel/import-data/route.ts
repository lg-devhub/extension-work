/**
 * POST /api/excel/import-data
 *
 * Recebe um arquivo `.xlsx` (`multipart/form-data`, campo `file`), valida todas
 * as abas e registros via Zod e devolve o snapshot pronto para restauração no
 * cliente. Em ambiente local, atualiza também `database/despensa-dados.xlsx`.
 */
import { MAX_EXCEL_UPLOAD_BYTES } from "@/lib/excel/schema";
import {
  ExcelParseError,
  parseDataWorkbookBuffer,
} from "@/lib/excel/workbook-parser";
import { ApiError, ok, withApiHandler } from "@/lib/server/api-response";
import { writeLocalDataWorkbook } from "@/lib/server/excel-disk-store";
import type { ExcelImportDataResult } from "@/types/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (request) => {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    throw new ApiError(
      "BAD_REQUEST",
      "Envie a planilha utilizando multipart/form-data no campo 'file'.",
      { status: 415 }
    );
  }

  const formData = await request.formData();
  const fileEntry = formData.get("file");

  if (!(fileEntry instanceof File)) {
    throw new ApiError("BAD_REQUEST", "Nenhum arquivo .xlsx foi enviado.");
  }

  if (!fileEntry.name.toLowerCase().endsWith(".xlsx")) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "Formato não suportado. Selecione um arquivo com extensão .xlsx."
    );
  }

  if (fileEntry.size === 0) {
    throw new ApiError("VALIDATION_ERROR", "O arquivo selecionado está vazio.");
  }

  if (fileEntry.size > MAX_EXCEL_UPLOAD_BYTES) {
    throw new ApiError(
      "VALIDATION_ERROR",
      "O arquivo excede o tamanho máximo permitido de 5 MB."
    );
  }

  const arrayBuffer = await fileEntry.arrayBuffer();

  try {
    const parsed = await parseDataWorkbookBuffer(arrayBuffer);
    const writeResult = await writeLocalDataWorkbook(parsed.snapshot);

    const data: ExcelImportDataResult = {
      mode: writeResult.mode,
      persistedToDisk: writeResult.persistedToDisk,
      persistedToCloud: writeResult.persistedToCloud,
      snapshot: parsed.snapshot,
      summary: parsed.summary,
      warnings: parsed.warnings,
    };

    return ok(data);
  } catch (err) {
    if (err instanceof ExcelParseError) {
      throw new ApiError("VALIDATION_ERROR", err.message);
    }
    throw err;
  }
});
