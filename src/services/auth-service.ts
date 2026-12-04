/**
 * Serviço de autenticação e contas (funções puras, sem React).
 *
 * Regras:
 * - A conta Administrador padrão (`DEFAULT_ADMIN_ACCOUNT`) sempre existe e
 *   seu login, senha e perfil nunca podem ser alterados ou removidos.
 * - Somente `role === "admin"` cria ou revoga contas.
 * - Sessões restauradas do armazenamento são revalidadas contra as contas
 *   existentes (uma conta revogada perde o acesso imediatamente).
 */
import { DEFAULT_ADMIN_ACCOUNT } from "@/data/initial-data";
import { generateId } from "@/lib/id";
import { getTodayISO } from "@/lib/formatters";
import {
  createUserAccountSchema,
  getFirstZodMessage,
  profileUpdateSchema,
  type CreateUserAccountInput,
} from "@/lib/validators";
import type {
  AuthenticatedSession,
  SystemUserAccount,
  UserRole,
} from "@/types/auth";
import { fail, ok, type ServiceResult } from "./service-result";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador do Sistema",
  user: "Usuário da Despensa",
};

function normalizeLogin(value: string): string {
  return value.trim().toLowerCase();
}

export function isDefaultAdmin(account: Pick<SystemUserAccount, "id" | "email">): boolean {
  return (
    account.id === DEFAULT_ADMIN_ACCOUNT.id ||
    normalizeLogin(account.email) === normalizeLogin(DEFAULT_ADMIN_ACCOUNT.email)
  );
}

/**
 * Garante a conta Admin padrão na primeira posição, sem duplicatas de login.
 * Preserva apenas o nome de exibição personalizado do Admin.
 */
export function ensureAdminAccount(
  accounts: SystemUserAccount[]
): SystemUserAccount[] {
  const storedAdmin = accounts.find(isDefaultAdmin);
  const admin: SystemUserAccount = {
    ...DEFAULT_ADMIN_ACCOUNT,
    name: storedAdmin?.name?.trim() || DEFAULT_ADMIN_ACCOUNT.name,
    createdAt: storedAdmin?.createdAt || DEFAULT_ADMIN_ACCOUNT.createdAt,
  };

  const seenLogins = new Set<string>([normalizeLogin(admin.email)]);
  const others: SystemUserAccount[] = [];
  for (const account of accounts) {
    if (isDefaultAdmin(account)) continue;
    const login = normalizeLogin(account.email);
    if (seenLogins.has(login)) continue;
    seenLogins.add(login);
    // Contas criadas pela interface nunca podem se autopromover a admin.
    others.push({ ...account, email: login, role: "user" });
  }

  return [admin, ...others];
}

export function authenticate(
  accounts: SystemUserAccount[],
  emailInput: string,
  passwordInput: string
): ServiceResult<SystemUserAccount> {
  const login = normalizeLogin(emailInput);
  const matched = ensureAdminAccount(accounts).find(
    (acc) => normalizeLogin(acc.email) === login && acc.password === passwordInput
  );
  if (!matched) {
    return fail("Credenciais inválidas. Verifique seu e-mail de acesso e senha.");
  }
  return ok(matched);
}

export function createSession(account: SystemUserAccount): AuthenticatedSession {
  return {
    userId: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    loggedInAt: new Date().toISOString(),
  };
}

/**
 * Revalida uma sessão contra as contas atuais, sincronizando nome, login e
 * perfil. Retorna `null` se a conta não existir mais.
 */
export function resolveSession(
  session: AuthenticatedSession | null,
  accounts: SystemUserAccount[]
): AuthenticatedSession | null {
  if (!session) return null;
  const account = ensureAdminAccount(accounts).find((acc) => acc.id === session.userId);
  if (!account) return null;
  if (
    account.name === session.name &&
    account.email === session.email &&
    account.role === session.role
  ) {
    return session;
  }
  return { ...session, name: account.name, email: account.email, role: account.role };
}

function requireAdmin(session: AuthenticatedSession | null): string | null {
  if (!session || session.role !== "admin") {
    return "Apenas o administrador pode gerenciar contas de usuário.";
  }
  return null;
}

export function createUserAccount(
  accounts: SystemUserAccount[],
  session: AuthenticatedSession | null,
  payload: CreateUserAccountInput
): ServiceResult<{ accounts: SystemUserAccount[]; account: SystemUserAccount }> {
  const permissionError = requireAdmin(resolveSession(session, accounts));
  if (permissionError) return fail(permissionError);

  const parsed = createUserAccountSchema.safeParse(payload);
  if (!parsed.success) return fail(getFirstZodMessage(parsed.error));

  const current = ensureAdminAccount(accounts);
  if (current.some((acc) => normalizeLogin(acc.email) === parsed.data.email)) {
    return fail("Já existe uma conta cadastrada com este e-mail/login.");
  }

  const account: SystemUserAccount = {
    id: generateId("user"),
    name: parsed.data.name,
    email: parsed.data.email,
    password: parsed.data.password,
    role: "user",
    createdAt: getTodayISO(),
  };

  return ok({ accounts: [...current, account], account });
}

export function revokeUserAccount(
  accounts: SystemUserAccount[],
  session: AuthenticatedSession | null,
  userId: string
): ServiceResult<{ accounts: SystemUserAccount[]; removed: SystemUserAccount }> {
  const permissionError = requireAdmin(resolveSession(session, accounts));
  if (permissionError) return fail(permissionError);

  const current = ensureAdminAccount(accounts);
  const target = current.find((acc) => acc.id === userId);
  if (!target) return fail("Conta não encontrada.");
  if (isDefaultAdmin(target)) {
    return fail("A conta do Administrador padrão não pode ser removida.");
  }

  return ok({
    accounts: current.filter((acc) => acc.id !== userId),
    removed: target,
  });
}

/**
 * Atualiza o nome de exibição (e o login, para contas `user`) da conta da
 * sessão atual, mantendo sessão, conta e preferências sincronizadas.
 * O login do Administrador padrão é fixo.
 */
export function updateOwnProfile(
  accounts: SystemUserAccount[],
  session: AuthenticatedSession | null,
  payload: { name: string; email: string }
): ServiceResult<{ accounts: SystemUserAccount[]; session: AuthenticatedSession }> {
  if (!session) return fail("Nenhuma sessão ativa.");

  const current = ensureAdminAccount(accounts);
  const account = current.find((acc) => acc.id === session.userId);
  if (!account) return fail("Conta da sessão não encontrada.");

  const lockedLogin = isDefaultAdmin(account);
  const parsed = profileUpdateSchema.safeParse({
    name: payload.name,
    email: lockedLogin ? account.email : payload.email,
  });
  if (!parsed.success) return fail(getFirstZodMessage(parsed.error));

  const nextEmail = parsed.data.email;
  if (
    nextEmail !== normalizeLogin(account.email) &&
    current.some((acc) => acc.id !== account.id && normalizeLogin(acc.email) === nextEmail)
  ) {
    return fail("Já existe outra conta usando este e-mail/login.");
  }

  const updated: SystemUserAccount = { ...account, name: parsed.data.name, email: nextEmail };
  const nextAccounts = ensureAdminAccount(
    current.map((acc) => (acc.id === account.id ? updated : acc))
  );
  const synced = nextAccounts.find((acc) => acc.id === account.id) ?? updated;

  return ok({
    accounts: nextAccounts,
    session: { ...session, name: synced.name, email: synced.email, role: synced.role },
  });
}
