/**
 * Persistência das duas planilhas `.xlsx` isoladas (somente servidor).
 *
 * Roteia automaticamente conforme o ambiente:
 * 1. `vercel-blob`       → Vercel Blob (`despensa-mais/despensa-dados.xlsx` e `despensa-contas.xlsx`)
 * 2. `local-disk`        → disco local atômico (`database/despensa-dados.xlsx` e `despensa-contas.xlsx`)
 * 3. `vercel-serverless` → sem escrita em disco (evita `EROFS`; app opera via navegador + download/import)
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
  readBlobWorkbookBuffer,
  writeBlobWorkbookBuffer,
} from "@/lib/server/excel-blob-store";
import {
  canWriteToDisk,
  DATABASE_FILES,
  ensureDatabaseDirectory,
  getStorageMode,
  isVercelBlobConfigured,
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

  if (isVercelBlobConfigured()) {
    const cloud = await readBlobWorkbookBuffer("data");
    if (!cloud) {
      return {
        mode,
        exists: false,
        fileName,
        snapshot: null,
        updatedAt: null,
        warnings: [],
      };
    }
    const parsed = await parseDataWorkbookBuffer(cloud.buffer);
    return {
      mode,
      exists: true,
      fileName,
      snapshot: parsed.snapshot,
      updatedAt: cloud.updatedAt,
      warnings: parsed.warnings,
    };
  }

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

  if (isVercelBlobConfigured()) {
    return enqueueWrite("data", async () => {
      const buffer = await buildDataWorkbookBuffer(snapshot);
      const { updatedAt } = await writeBlobWorkbookBuffer("data", buffer);
      return {
        mode,
        persistedToDisk: false,
        persistedToCloud: true,
        fileName,
        updatedAt,
      };
    });
  }

  if (!canWriteToDisk()) {
    return {
      mode,
      persistedToDisk: false,
      persistedToCloud: false,
      fileName,
      updatedAt: new Date().toISOString(),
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
      persistedToCloud: false,
      fileName,
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function readLocalAccountsWorkbook(): Promise<DatabaseReadAccountsResult> {
  const mode = getStorageMode();
  const fileName = DATABASE_FILES.accounts;

  if (isVercelBlobConfigured()) {
    const cloud = await readBlobWorkbookBuffer("accounts");
    if (!cloud) {
      return {
        mode,
        exists: false,
        fileName,
        userAccounts: null,
        updatedAt: null,
        warnings: [],
      };
    }
    const parsed = await parseAccountsWorkbookBuffer(cloud.buffer);
    return {
      mode,
      exists: true,
      fileName,
      userAccounts: parsed.userAccounts,
      updatedAt: cloud.updatedAt,
      warnings: parsed.warnings,
    };
  }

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

  if (isVercelBlobConfigured()) {
    return enqueueWrite("accounts", async () => {
      const safeAccounts = ensureAdminAccount(accounts);
      const buffer = await buildAccountsWorkbookBuffer(safeAccounts);
      const { updatedAt } = await writeBlobWorkbookBuffer("accounts", buffer);
      return {
        mode,
        persistedToDisk: false,
        persistedToCloud: true,
        fileName,
        updatedAt,
      };
    });
  }

  if (!canWriteToDisk()) {
    return {
      mode,
      persistedToDisk: false,
      persistedToCloud: false,
      fileName,
      updatedAt: new Date().toISOString(),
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
      persistedToCloud: false,
      fileName,
      updatedAt: new Date().toISOString(),
    };
  });
}
