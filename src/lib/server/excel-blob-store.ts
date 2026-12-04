/**
 * Adaptador de armazenamento das planilhas `.xlsx` no Vercel Blob (somente servidor).
 *
 * Mantém dois arquivos isolados dentro do Blob Store:
 * - `despensa-mais/despensa-dados.xlsx`   (estoque, listas, descartes, atividades, preferências)
 * - `despensa-mais/despensa-contas.xlsx`  (administrador + contas criadas por ele)
 *
 * Por segurança (especialmente devido às credenciais em `despensa-contas.xlsx`),
 * usa `access: "private"` por padrão. Caso o store tenha sido criado como público
 * sem definir `VERCEL_BLOB_ACCESS=public`, faz fallback controlado ao detectar
 * incompatibilidade explícita de tipo de store.
 */
import { get, put } from "@vercel/blob";
import { EXCEL_MIME_TYPE } from "@/lib/excel/schema";
import { DATABASE_FILES, type DatabaseFileKey } from "./runtime";

type BlobAccess = "private" | "public";

const BLOB_PREFIX = "despensa-mais";

export function getBlobPathname(key: DatabaseFileKey): string {
  return `${BLOB_PREFIX}/${DATABASE_FILES[key]}`;
}

function getExplicitBlobAccess(): BlobAccess | null {
  const raw = process.env.VERCEL_BLOB_ACCESS?.trim().toLowerCase();
  if (raw === "public") return "public";
  if (raw === "private") return "private";
  return null;
}

function isStoreAccessMismatch(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("public store") ||
    msg.includes("private store") ||
    msg.includes("cannot use private access") ||
    msg.includes("cannot use public access")
  );
}

async function streamToBuffer(
  stream: ReadableStream<Uint8Array>
): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

async function getWithAccess(
  pathname: string,
  access: BlobAccess
): Promise<{ buffer: Buffer; updatedAt: string } | null> {
  const result = await get(pathname, { access, useCache: false });
  if (!result) return null;
  if (result.statusCode !== 200 || !result.stream) return null;
  const buffer = await streamToBuffer(result.stream);
  return {
    buffer,
    updatedAt: result.blob.uploadedAt.toISOString(),
  };
}

export async function readBlobWorkbookBuffer(
  key: DatabaseFileKey
): Promise<{ buffer: Buffer; updatedAt: string } | null> {
  const pathname = getBlobPathname(key);
  const explicit = getExplicitBlobAccess();
  const primaryAccess: BlobAccess = explicit ?? "private";

  try {
    return await getWithAccess(pathname, primaryAccess);
  } catch (err) {
    if (!explicit && isStoreAccessMismatch(err)) {
      const fallbackAccess: BlobAccess =
        primaryAccess === "private" ? "public" : "private";
      return await getWithAccess(pathname, fallbackAccess);
    }
    throw err;
  }
}

async function putWithAccess(
  pathname: string,
  buffer: Buffer,
  access: BlobAccess
): Promise<string> {
  await put(pathname, buffer, {
    access,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: EXCEL_MIME_TYPE,
    cacheControlMaxAge: 60,
  });
  return new Date().toISOString();
}

export async function writeBlobWorkbookBuffer(
  key: DatabaseFileKey,
  buffer: Buffer
): Promise<{ updatedAt: string }> {
  const pathname = getBlobPathname(key);
  const explicit = getExplicitBlobAccess();
  const primaryAccess: BlobAccess = explicit ?? "private";

  try {
    const updatedAt = await putWithAccess(pathname, buffer, primaryAccess);
    return { updatedAt };
  } catch (err) {
    if (!explicit && isStoreAccessMismatch(err)) {
      const fallbackAccess: BlobAccess =
        primaryAccess === "private" ? "public" : "private";
      const updatedAt = await putWithAccess(pathname, buffer, fallbackAccess);
      return { updatedAt };
    }
    throw err;
  }
}
