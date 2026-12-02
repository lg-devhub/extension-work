/**
 * POST /api/excel/export-accounts
 *
 * Exclusivo do Administrador (`requesterRole === "admin"`).
 * Gera em memória e retorna a planilha isolada `despensa-contas.xlsx` contendo
 * o Administrador padrão e todas as contas de usuários criadas por ele.
 * Funciona 100% na Vercel e local.
 */
import { NextResponse } from "next/server";
import {
  EXCEL_FILENAMES,
  EXCEL_MIME_TYPE,
  excelExportAccountsRequestSchema,
} from "@/lib/excel/schema";
import { buildAccountsWorkbookBuffer } from "@/lib/excel/workbook-builder";
import { ApiError, parseJsonBody, withApiHandler } from "@/lib/server/api-response";
import { ensureAdminAccount } from "@/services/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (request) => {
  const payload = await parseJsonBody(request, excelExportAccountsRequestSchema);

  if (payload.requesterRole !== "admin") {
    throw new ApiError(
      "FORBIDDEN",
      "Apenas o administrador pode baixar a planilha isolada de contas e acessos."
    );
  }

  const safeAccounts = ensureAdminAccount(payload.userAccounts);
  const buffer = await buildAccountsWorkbookBuffer(safeAccounts);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": EXCEL_MIME_TYPE,
      "Content-Disposition": `attachment; filename="${EXCEL_FILENAMES.accounts}"`,
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "no-store, max-age=0",
    },
  });
});
