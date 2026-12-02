/**
 * Cliente HTTP da camada de banco de dados em Excel (somente navegador).
 *
 * Encapsula chamadas às rotas `/api/database/*` e `/api/excel/*` com tratamento
 * uniforme de erros e disparo seguro de downloads `.xlsx`.
 */
import { EXCEL_FILENAMES } from "@/lib/excel/schema";
import { fail, ok, type ServiceResult } from "@/services/service-result";
import type {
  ApiResponse,
  DatabaseReadAccountsResult,
  DatabaseReadDataResult,
  DatabaseWriteResult,
  ExcelDataSnapshot,
  ExcelImportAccountsResult,
  ExcelImportDataResult,
} from "@/types/api";
import type { SystemUserAccount, UserRole } from "@/types/auth";

async function parseApiJson<T>(response: Response): Promise<ServiceResult<T>> {
  let body: ApiResponse<T> | null = null;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    body = null;
  }

  if (body && body.ok) {
    return ok(body.data);
  }

  const message =
    body && !body.ok && body.error?.message
      ? body.error.message
      : `Falha na comunicação com o servidor (HTTP ${response.status}).`;
  return fail(message);
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    window.URL.revokeObjectURL(url);
  }, 1500);
}

async function extractBinaryErrorMessage(response: Response): Promise<string> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed = (await response.json()) as ApiResponse<unknown>;
      if (!parsed.ok && parsed.error?.message) {
        return parsed.error.message;
      }
    } catch {
      // ignora parse inválido
    }
  }
  return `Não foi possível gerar a planilha (HTTP ${response.status}).`;
}

export async function fetchLocalDataDatabase(): Promise<
  ServiceResult<DatabaseReadDataResult>
> {
  try {
    const response = await fetch("/api/database/data", {
      method: "GET",
      cache: "no-store",
    });
    return parseApiJson<DatabaseReadDataResult>(response);
  } catch {
    return fail("Não foi possível consultar o banco de dados local.");
  }
}

export async function syncDataDatabase(
  snapshot: ExcelDataSnapshot
): Promise<ServiceResult<DatabaseWriteResult>> {
  try {
    const response = await fetch("/api/database/data", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    return parseApiJson<DatabaseWriteResult>(response);
  } catch {
    return fail("Não foi possível sincronizar a planilha geral de dados.");
  }
}

export async function fetchLocalAccountsDatabase(): Promise<
  ServiceResult<DatabaseReadAccountsResult>
> {
  try {
    const response = await fetch("/api/database/accounts", {
      method: "GET",
      cache: "no-store",
    });
    return parseApiJson<DatabaseReadAccountsResult>(response);
  } catch {
    return fail("Não foi possível consultar a planilha local de contas.");
  }
}

export async function syncAccountsDatabase(
  userAccounts: SystemUserAccount[],
  requesterRole?: UserRole
): Promise<ServiceResult<DatabaseWriteResult>> {
  try {
    const response = await fetch("/api/database/accounts", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userAccounts, requesterRole }),
    });
    return parseApiJson<DatabaseWriteResult>(response);
  } catch {
    return fail("Não foi possível sincronizar a planilha de contas.");
  }
}

export async function downloadDataExcel(
  snapshot: ExcelDataSnapshot
): Promise<ServiceResult<{ fileName: string }>> {
  try {
    const response = await fetch("/api/excel/export-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });

    if (!response.ok) {
      return fail(await extractBinaryErrorMessage(response));
    }

    const blob = await response.blob();
    triggerBrowserDownload(blob, EXCEL_FILENAMES.data);
    return ok({ fileName: EXCEL_FILENAMES.data });
  } catch {
    return fail("Falha ao baixar a planilha geral da despensa.");
  }
}

export async function downloadAccountsExcel(
  userAccounts: SystemUserAccount[],
  requesterRole: UserRole
): Promise<ServiceResult<{ fileName: string }>> {
  try {
    const response = await fetch("/api/excel/export-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userAccounts, requesterRole }),
    });

    if (!response.ok) {
      return fail(await extractBinaryErrorMessage(response));
    }

    const blob = await response.blob();
    triggerBrowserDownload(blob, EXCEL_FILENAMES.accounts);
    return ok({ fileName: EXCEL_FILENAMES.accounts });
  } catch {
    return fail("Falha ao baixar a planilha isolada de contas.");
  }
}

export async function uploadDataExcel(
  file: File
): Promise<ServiceResult<ExcelImportDataResult>> {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("/api/excel/import-data", {
      method: "POST",
      body: formData,
    });
    return parseApiJson<ExcelImportDataResult>(response);
  } catch {
    return fail("Falha ao enviar a planilha geral para importação.");
  }
}

export async function uploadAccountsExcel(
  file: File,
  requesterRole: UserRole
): Promise<ServiceResult<ExcelImportAccountsResult>> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("requesterRole", requesterRole);

    const response = await fetch("/api/excel/import-accounts", {
      method: "POST",
      body: formData,
    });
    return parseApiJson<ExcelImportAccountsResult>(response);
  } catch {
    return fail("Falha ao enviar a planilha de contas para importação.");
  }
}
