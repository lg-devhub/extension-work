/**
 * Padronização das respostas JSON das rotas de API (somente servidor).
 *
 * Formato:
 *   sucesso → `{ ok: true,  data, timestamp }`
 *   erro    → `{ ok: false, error: { code, message, issues? }, timestamp }`
 *
 * `withApiHandler` envolve qualquer Route Handler convertendo exceções em
 * respostas consistentes (Zod → 422, `ApiError` → status próprio, escrita em
 * disco na Vercel → 503, inesperado → 500 sem vazar detalhes internos).
 */
import { NextResponse } from "next/server";
import { ZodError, type ZodType, type ZodTypeDef } from "zod";
import type {
  ApiErrorCode,
  ApiFailure,
  ApiFieldIssue,
  ApiSuccess,
} from "@/types/api";
import { DiskWriteUnavailableError } from "./runtime";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" } as const;

const DEFAULT_STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  DISK_WRITE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly issues?: ApiFieldIssue[];

  constructor(
    code: ApiErrorCode,
    message: string,
    options?: { status?: number; issues?: ApiFieldIssue[] }
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = options?.status ?? DEFAULT_STATUS[code];
    this.issues = options?.issues;
  }
}

function mergeHeaders(init?: ResponseInit): Headers {
  const headers = new Headers(init?.headers);
  Object.entries(NO_STORE_HEADERS).forEach(([key, value]) => {
    if (!headers.has(key)) headers.set(key, value);
  });
  return headers;
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse<ApiSuccess<T>> {
  return NextResponse.json(
    { ok: true, data, timestamp: new Date().toISOString() },
    { ...init, status: init?.status ?? 200, headers: mergeHeaders(init) }
  );
}

export function error(
  code: ApiErrorCode,
  message: string,
  options?: { status?: number; issues?: ApiFieldIssue[]; headers?: HeadersInit }
): NextResponse<ApiFailure> {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(options?.issues && options.issues.length > 0 ? { issues: options.issues } : {}),
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: options?.status ?? DEFAULT_STATUS[code],
      headers: mergeHeaders({ headers: options?.headers }),
    }
  );
}

export function zodIssues(zodError: ZodError): ApiFieldIssue[] {
  return zodError.issues.map((issue) => ({
    path: issue.path.join(".") || "(raiz)",
    message: issue.message,
  }));
}

/** Converte qualquer exceção em uma resposta de erro padronizada. */
export function handleApiError(caught: unknown): NextResponse<ApiFailure> {
  if (caught instanceof ApiError) {
    return error(caught.code, caught.message, {
      status: caught.status,
      issues: caught.issues,
    });
  }
  if (caught instanceof ZodError) {
    return error("VALIDATION_ERROR", "Os dados enviados são inválidos.", {
      issues: zodIssues(caught),
    });
  }
  if (caught instanceof DiskWriteUnavailableError) {
    return error("DISK_WRITE_UNAVAILABLE", caught.message);
  }
  if (caught instanceof SyntaxError) {
    return error("BAD_REQUEST", "O corpo da requisição não é um JSON válido.");
  }

  console.error("[api] Erro inesperado:", caught);
  return error("INTERNAL_ERROR", "Ocorreu um erro interno inesperado no servidor.");
}

/** Lê e valida o corpo JSON da requisição com um schema Zod. */
export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<T> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError("BAD_REQUEST", "Envie o corpo como application/json.", {
      status: 415,
    });
  }
  const raw: unknown = await request.json();
  return schema.parse(raw);
}

export type RouteContext<P extends Record<string, string | string[]> = Record<string, string>> = {
  params: Promise<P>;
};

/**
 * Envolve um Route Handler com tratamento de erros padronizado.
 * Ex.: `export const GET = withApiHandler(async () => ok({ ... }));`
 */
export function withApiHandler<C extends RouteContext = RouteContext>(
  handler: (request: Request, context: C) => Promise<Response> | Response
) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      return await handler(request, context);
    } catch (caught) {
      return handleApiError(caught);
    }
  };
}

/** Resposta 405 padronizada com cabeçalho `Allow`. */
export function methodNotAllowed(allowed: string[]): NextResponse<ApiFailure> {
  return error("METHOD_NOT_ALLOWED", "Método HTTP não suportado nesta rota.", {
    headers: { Allow: allowed.join(", ") },
  });
}
