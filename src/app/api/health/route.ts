/**
 * GET /api/health — verificação de saúde do back-end.
 *
 * Responde 200 com o modo de operação (`local-disk` ou `vercel-serverless`),
 * disponibilidade de escrita em disco e timestamp. Não escreve nada em disco.
 */
import packageJson from "../../../../package.json";
import { ok, withApiHandler } from "@/lib/server/api-response";
import {
  DATABASE_DIRECTORY_NAME,
  databaseDirectoryExists,
  getRuntimeInfo,
} from "@/lib/server/runtime";
import type { HealthCheckData } from "@/types/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const startedAt = Date.now();

export const GET = withApiHandler(() => {
  const info = getRuntimeInfo();
  const now = new Date();

  const data: HealthCheckData = {
    status: "ok",
    service: "despensa-mais-api",
    version: packageJson.version,
    mode: info.mode,
    persistence: {
      diskWritable: info.diskWritable,
      cloudBlobConfigured: info.cloudBlobConfigured,
      // Caminho relativo apenas: nunca expõe a estrutura de diretórios do servidor.
      databaseDirectory: info.diskWritable ? `${DATABASE_DIRECTORY_NAME}/` : null,
      databaseDirectoryExists: info.diskWritable ? databaseDirectoryExists() : false,
    },
    environment: info.environment,
    region: info.region,
    uptimeSeconds: Math.round((now.getTime() - startedAt) / 1000),
    timestamp: now.toISOString(),
  };

  return ok(data);
});

export function HEAD(): Response {
  return new Response(null, {
    status: 200,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
