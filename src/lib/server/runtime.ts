/**
 * Detecção do ambiente de execução do back-end (somente servidor).
 *
 * Ordem de prioridade do banco de dados em planilhas `.xlsx`:
 * 1. `vercel-blob` — quando `BLOB_READ_WRITE_TOKEN` (ou OIDC + `BLOB_STORE_ID`)
 *    está configurado: lê/escreve as duas planilhas reais no Vercel Blob.
 * 2. `local-disk` — ambiente local (`VERCEL !== "1"`): lê/escreve em
 *    `<raiz do projeto>/database/`.
 * 3. `vercel-serverless` — na Vercel sem Blob configurado: modo somente leitura
 *    em disco (bloqueia escrita para evitar `EROFS`; app usa navegador + download/import).
 */
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { StorageMode } from "@/types/api";

export const DATABASE_DIRECTORY_NAME = "database";

/** Arquivos que o back-end pode ler/escrever (lista fechada, sem path traversal). */
export const DATABASE_FILES = {
  data: "despensa-dados.xlsx",
  accounts: "despensa-contas.xlsx",
} as const;

export type DatabaseFileKey = keyof typeof DATABASE_FILES;

export class DiskWriteUnavailableError extends Error {
  constructor(
    message = "Escrita em disco indisponível no ambiente serverless da Vercel."
  ) {
    super(message);
    this.name = "DiskWriteUnavailableError";
  }
}

export function isVercelServerless(): boolean {
  return process.env.VERCEL === "1";
}

export function isVercelBlobConfigured(): boolean {
  if (Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim())) {
    return true;
  }
  const hasStoreId = Boolean(process.env.BLOB_STORE_ID?.trim());
  if (!hasStoreId) return false;
  // Na Vercel (VERCEL === "1"), @vercel/blob@2.9+ obtém o token OIDC por requisição via @vercel/oidc.
  return isVercelServerless() || Boolean(process.env.VERCEL_OIDC_TOKEN?.trim());
}

export function getStorageMode(): StorageMode {
  if (isVercelBlobConfigured()) return "vercel-blob";
  return isVercelServerless() ? "vercel-serverless" : "local-disk";
}

export function canWriteToDisk(): boolean {
  return !isVercelServerless();
}

/** Lança `DiskWriteUnavailableError` se o ambiente não permitir escrita. */
export function assertDiskWritable(): void {
  if (!canWriteToDisk()) throw new DiskWriteUnavailableError();
}

export function getDatabaseDirectory(): string {
  return path.join(process.cwd(), DATABASE_DIRECTORY_NAME);
}

/**
 * Resolve o caminho absoluto de um arquivo do banco local a partir de uma
 * chave conhecida, garantindo que o resultado permaneça dentro de `database/`.
 */
export function resolveDatabaseFile(key: DatabaseFileKey): string {
  const directory = getDatabaseDirectory();
  const resolved = path.resolve(directory, DATABASE_FILES[key]);
  const relative = path.relative(directory, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Caminho de armazenamento inválido.");
  }
  return resolved;
}

export function databaseDirectoryExists(): boolean {
  return existsSync(getDatabaseDirectory());
}

/** Cria `database/` quando necessário (somente local). */
export async function ensureDatabaseDirectory(): Promise<string> {
  assertDiskWritable();
  const directory = getDatabaseDirectory();
  await mkdir(directory, { recursive: true });
  return directory;
}

export function getRuntimeInfo() {
  const mode = getStorageMode();
  return {
    mode,
    diskWritable: canWriteToDisk(),
    cloudBlobConfigured: isVercelBlobConfigured(),
    environment: process.env.NODE_ENV ?? "development",
    region: process.env.VERCEL_REGION ?? null,
  };
}
