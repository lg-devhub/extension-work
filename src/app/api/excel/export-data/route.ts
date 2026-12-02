/**
 * POST /api/excel/export-data
 *
 * Gera em memória e retorna a planilha completa `despensa-dados.xlsx` com todas
 * as 7 abas (Estoque, Setores_e_Resumo, Listas_de_Compras, Itens_Listas_Compras,
 * Historico_Descarte, Atividades e Preferencias). Funciona 100% na Vercel e local.
 */
import { NextResponse } from "next/server";
import {
  EXCEL_FILENAMES,
  EXCEL_MIME_TYPE,
  excelDataPayloadSchema,
} from "@/lib/excel/schema";
import { buildDataWorkbookBuffer } from "@/lib/excel/workbook-builder";
import { parseJsonBody, withApiHandler } from "@/lib/server/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (request) => {
  const payload = await parseJsonBody(request, excelDataPayloadSchema);
  const buffer = await buildDataWorkbookBuffer(payload);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": EXCEL_MIME_TYPE,
      "Content-Disposition": `attachment; filename="${EXCEL_FILENAMES.data}"`,
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "no-store, max-age=0",
    },
  });
});
