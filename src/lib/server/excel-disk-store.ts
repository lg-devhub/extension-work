/**
 * Persistência atômica das planilhas `.xlsx` em disco local (`database/`).
 *
 * - Em ambiente local (`canWriteToDisk() === true`): lê e escreve os arquivos
 *   `database/despensa-dados.xlsx` e `database/despensa-contas.xlsx` com fila
 *   por arquivo e escrita atômica (arquivo temporário + rename).
 * - Na Vercel (`process.env.VERCEL === "1"`): nunca acessa o sistema de
 *   arquivos para escrita, evitando erros `EROFS` e retornando modo serverless.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import {
  buildAccountsWorkbookBuffer,
  buildDataWorkbookBuffer,
} from "@/lib/excel/workbook-builder";
import {
  parseAccountsWorkbookBuffer,
  parseDataWorkbookBuffer,
} from "@/lib/excel/workbook-parser";
import {
  canWriteToDisk,
  DATABASE_FILES,
  ensureDatabaseDirectory,
  getStorageMode,
  resolveDatabaseFile,
  type DatabaseFileKey,
} from "@/lib/server/runtime";
import { ensureAdminAccount } from "@/services/auth-service";
import type {
  DatabaseReadAccountsResult,
  DatabaseReadDataResult,
  DatabaseWriteResult,
  ExcelDataSnapshot,
} from "@/types/api";
import type { SystemUserAccount } from "@/types/auth";

const writeQueues: Record<DatabaseFileKey, Promise<void>> = {
  data: Promise.resolve(),
  accounts: Promise.resolve(),
};

function enqueueWrite<T>(key: DatabaseFileKey, task: () => Promise<T>): Promise<T> {
  const next = writeQueues[key].then(task, task);
  writeQueues[key] = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function writeBufferAtomically(targetPath: string, buffer: Buffer): Promise<void> {
  const suffix = `${process.pid}-${randomBytes(4).toString("hex")}`;
  const tempPath = `${targetPath}.${suffix}.tmp`;

  try {
    await writeFile(tempPath, buffer);
    try {
      await rename(tempPath, targetPath);
    } catch (renameErr) {
      // No Windows, rename pode falhar momentaneamente se o Excel estiver lendo o arquivo.
      // Fallback seguro: grava diretamente e remove o temporário.
      const code =
        renameErr && typeof renameErr === "object" && "code" in renameErr
          ? String((renameErr as { code?: unknown }).code)
          : "";
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        await writeFile(targetPath, buffer);
        await unlink(tempPath).catch(() => undefined);
      } else {
        throw renameErr;
      }
    }
  } catch (err) {
    await unlink(tempPath).catch(() => undefined);
    throw err;
  }
}

export async function readLocalDataWorkbook(): Promise<DatabaseReadDataResult> {
  const mode = getStorageMode();
  const fileName = DATABASE_FILES.data;

  if (!canWriteToDisk()) {
    return {
      mode,
      exists: false,
      fileName,
      snapshot: null,
      updatedAt: null,
      warnings: [],
    };
  }

  const filePath = resolveDatabaseFile("data");
  if (!existsSync(filePath)) {
    return {
      mode,
      exists: false,
      fileName,
      snapshot: null,
      updatedAt: null,
      warnings: [],
    };
  }

  const [buffer, fileStat] = await Promise.all([readFile(filePath), stat(filePath)]);
  const parsed = await parseDataWorkbookBuffer(buffer);

  return {
    mode,
    exists: true,
    fileName,
    snapshot: parsed.snapshot,
    updatedAt: fileStat.mtime.toISOString(),
    warnings: parsed.warnings,
  };
}

export async function writeLocalDataWorkbook(
  snapshot: ExcelDataSnapshot
): Promise<DatabaseWriteResult> {
  const mode = getStorageMode();
  const fileName = DATABASE_FILES.data;
  const updatedAt = new Date().toISOString();

  if (!canWriteToDisk()) {
    return {
      mode,
      persistedToDisk: false,
      fileName,
      updatedAt,
    };
  }

  return enqueueWrite("data", async () => {
    await ensureDatabaseDirectory();
    const targetPath = resolveDatabaseFile("data");
    const buffer = await buildDataWorkbookBuffer(snapshot);
    await writeBufferAtomically(targetPath, buffer);
    return {
      mode,
      persistedToDisk: true,
      fileName,
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function readLocalAccountsWorkbook(): Promise<DatabaseReadAccountsResult> {
  const mode = getStorageMode();
  const fileName = DATABASE_FILES.accounts;

  if (!canWriteToDisk()) {
    return {
      mode,
      exists: false,
      fileName,
      userAccounts: null,
      updatedAt: null,
      warnings: [],
    };
  }

  const filePath = resolveDatabaseFile("accounts");
  if (!existsSync(filePath)) {
    return {
      mode,
      exists: false,
      fileName,
      userAccounts: null,
      updatedAt: null,
      warnings: [],
    };
  }

  const [buffer, fileStat] = await Promise.all([readFile(filePath), stat(filePath)]);
  const parsed = await parseAccountsWorkbookBuffer(buffer);

  return {
    mode,
    exists: true,
    fileName,
    userAccounts: parsed.userAccounts,
    updatedAt: fileStat.mtime.toISOString(),
    warnings: parsed.warnings,
  };
}

export async function writeLocalAccountsWorkbook(
  accounts: SystemUserAccount[]
): Promise<DatabaseWriteResult> {
  const mode = getStorageMode();
  const fileName = DATABASE_FILES.accounts;
  const updatedAt = new Date().toISOString();

  if (!canWriteToDisk()) {
    return {
      mode,
      persistedToDisk: false,
      fileName,
      updatedAt,
    };
  }

  return enqueueWrite("accounts", async () => {
    await ensureDatabaseDirectory();
    const targetPath = resolveDatabaseFile("accounts");
    const safeAccounts = ensureAdminAccount(accounts);
    const buffer = await buildAccountsWorkbookBuffer(safeAccounts);
    await writeBufferAtomically(targetPath, buffer);
    return {
      mode,
      persistedToDisk: true,
      fileName,
      updatedAt: new Date().toISOString(),
    };
  });
}
