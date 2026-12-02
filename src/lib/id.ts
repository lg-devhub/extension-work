/**
 * Gera identificadores únicos e seguros contra colisão, mesmo em criações
 * consecutivas no mesmo milissegundo (ex.: conversão de vários itens de uma
 * lista de compras para o estoque em um único clique).
 */
let fallbackCounter = 0;

export function generateId(prefix: string): string {
  const cryptoApi: Crypto | undefined =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;

  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return `${prefix}-${cryptoApi.randomUUID()}`;
  }

  fallbackCounter = (fallbackCounter + 1) % Number.MAX_SAFE_INTEGER;
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${fallbackCounter.toString(36)}-${random}`;
}
