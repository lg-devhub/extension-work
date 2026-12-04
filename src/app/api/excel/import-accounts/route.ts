/**
 * POST /api/excel/import-accounts
 *
 * Exclusivo do Administrador (`requesterRole === "admin"`).
 * Recebe `despensa-contas.xlsx` (`multipart/form-data`, campos `file` e
 * `requesterRole`), valida todas as contas via Zod garantindo sempre a conta
 * Admin padrão e atualiza o arquivo local quando fora da Vercel.
 */
import { MAX_EXCEL_UPLOAD_BYTES } from "@/lib/excel/schema";
import {
  ExcelParseError,
  parseAccountsWorkbookBuffer,
} from "@/lib/excel/workbook-parser";
import { ApiError, ok, withApiHandler } from "@/lib/server/api-response";
import { writeLocalAccountsWorkbook } from "@/lib/server/excel-disk-store";
import type { ExcelImportAccountsResult } from "@/types/api";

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
  const requesterRole = String(formData.get("requesterRole") ?? "").trim();

  if (requesterRole !== "admin") {
    throw new ApiError(
      "FORBIDDEN",
      "Apenas o administrador pode importar a planilha isolada de contas de usuários."
    );
  }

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
    const parsed = await parseAccountsWorkbookBuffer(arrayBuffer);
    const writeResult = await writeLocalAccountsWorkbook(parsed.userAccounts);

    const data: ExcelImportAccountsResult = {
      mode: writeResult.mode,
      persistedToDisk: writeResult.persistedToDisk,
      persistedToCloud: writeResult.persistedToCloud,
      userAccounts: parsed.userAccounts,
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
