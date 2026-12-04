import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve, dirname } from "node:path";
import { test } from "node:test";
import ts from "typescript";

// Load the application's TypeScript modules directly using the installed
// compiler; no extra test framework or network access is required.
const sourceRoot = fileURLToPath(new URL("../src/", import.meta.url));
registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    const candidate = specifier.startsWith("@/")
      ? resolve(sourceRoot, specifier.slice(2) + ".ts")
      : parent?.startsWith(pathToFileURL(sourceRoot).href) && specifier.startsWith(".")
        ? resolve(dirname(fileURLToPath(parent)), specifier + ".ts")
        : null;
    if (candidate && existsSync(candidate)) {
      return nextResolve(pathToFileURL(candidate).href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(pathToFileURL(sourceRoot).href) && url.endsWith(".ts")) {
      return {
        format: "module",
        shortCircuit: true,
        source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        }).outputText,
      };
    }
    return nextLoad(url, context);
  },
});

const auth = await import("../src/services/auth-service.ts");
const inventory = await import("../src/services/inventory-service.ts");
const notifications = await import("../src/lib/notifications-engine.ts");
const persistence = await import("../src/services/persistence-service.ts");
const { DEFAULT_ADMIN_ACCOUNT, INITIAL_USER_PREFERENCES } = await import("../src/data/initial-data.ts");
const { buildDataWorkbookBuffer, buildAccountsWorkbookBuffer } = await import("../src/lib/excel/workbook-builder.ts");
const { parseDataWorkbookBuffer, parseAccountsWorkbookBuffer } = await import("../src/lib/excel/workbook-parser.ts");
const { getTodayISO } = await import("../src/lib/formatters.ts");

function sampleProduct() {
  const result = inventory.createProduct({
    name: "Item de teste", category: "Hortifruti", location: "Geladeira",
    quantity: 2, minQuantity: 1, unit: "un", expirationDate: getTodayISO(),
    estimatedPrice: 5,
  });
  assert.equal(result.success, true);
  return result.data;
}

test("CRUD e notificações: validade, estoque zerado, leitura e condição resolvida", () => {
  const product = sampleProduct();
  const generate = (products) => notifications.generateNotifications({
    products, shoppingLists: [], preferences: INITIAL_USER_PREFERENCES,
  });
  const expiry = generate([product]);
  assert.equal(expiry[0].kind, "expiring_today");
  const read = notifications.markAsRead({ readIds: [], dismissedIds: [] }, [expiry[0].id]);
  assert.equal(notifications.applyNotificationState(expiry, read)[0].read, true);
  const depleted = inventory.setProductQuantity([product], product.id, 0);
  assert.equal(depleted.success, true);
  const zero = generate(depleted.data.products);
  assert.deepEqual(zero.map((item) => item.kind), ["out_of_stock"]);
  const pruned = notifications.pruneNotificationState(read, new Set(zero.map((item) => item.id)));
  assert.equal(pruned.readIds.length, 0);
  const removed = inventory.removeProduct(depleted.data.products, product.id);
  assert.equal(removed.success, true);
  assert.deepEqual(generate(removed.data.products), []);
});

test("compras aguardando conversão geram alerta e desaparecem após conversão", () => {
  const item = { id: "item-test", name: "Item de teste", purchased: true, addedToInventory: false };
  const list = { id: "list-test", name: "Lista de teste", items: [item] };
  const input = { products: [], shoppingLists: [list], preferences: INITIAL_USER_PREFERENCES };
  assert.deepEqual(notifications.generateNotifications(input).map((n) => n.kind), ["purchased_pending"]);
  assert.deepEqual(notifications.generateNotifications({
    ...input, shoppingLists: [{ ...list, items: [{ ...item, addedToInventory: true }] }],
  }), []);
});

test("perfil user não cria/revoga contas nem se promove na camada de domínio", () => {
  const accounts = auth.ensureAdminAccount([]);
  const adminLogin = auth.authenticate(accounts, DEFAULT_ADMIN_ACCOUNT.email, DEFAULT_ADMIN_ACCOUNT.password);
  assert.equal(adminLogin.success, true);
  const admin = auth.createSession(adminLogin.data);
  const payload = { name: "Conta de teste", email: "test@example.invalid", password: "test-only-123" };
  const created = auth.createUserAccount(accounts, admin, payload);
  assert.equal(created.success, true);
  const { accounts: current, account } = created.data;
  const user = auth.createSession(account);
  assert.equal(user.role, "user");
  assert.equal(auth.createUserAccount(current, user, payload).success, false);
  assert.equal(auth.revokeUserAccount(current, { ...user, role: "admin" }, account.id).success, false);
  assert.equal(auth.revokeUserAccount(current, admin, admin.userId).success, false);
  assert.equal(auth.revokeUserAccount(current, admin, account.id).success, true);
});

test("persistência local recupera os dados e a sessão depois da reabertura", () => {
  const memory = new Map();
  const original = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
      removeItem: (key) => memory.delete(key),
    },
  };
  try {
    const state = persistence.createEmptyState();
    const product = sampleProduct();
    persistence.savePersistedState({ ...state, products: [product] });
    assert.deepEqual(persistence.loadPersistedState().products, JSON.parse(JSON.stringify([product])));
    const session = auth.createSession(DEFAULT_ADMIN_ACCOUNT);
    persistence.saveSession(session);
    assert.deepEqual(persistence.loadSession(), session);
    persistence.saveSession(null);
    assert.equal(persistence.loadSession(), null);
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test("sessão de login usa sessionStorage por aba e limpa legado do localStorage", () => {
  const localMem = new Map();
  const sessionMem = new Map();
  const original = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key) => localMem.get(key) ?? null,
      setItem: (key, value) => localMem.set(key, value),
      removeItem: (key) => localMem.delete(key),
    },
    sessionStorage: {
      getItem: (key) => sessionMem.get(key) ?? null,
      setItem: (key, value) => sessionMem.set(key, value),
      removeItem: (key) => sessionMem.delete(key),
    },
  };
  try {
    const session = auth.createSession(DEFAULT_ADMIN_ACCOUNT);
    localMem.set(persistence.AUTH_SESSION_KEY, JSON.stringify(session));
    assert.equal(persistence.loadSession(), null);
    assert.equal(localMem.has(persistence.AUTH_SESSION_KEY), false);

    persistence.saveSession(session);
    assert.deepEqual(persistence.loadSession(), session);
    assert.equal(sessionMem.has(persistence.AUTH_SESSION_KEY), true);
    assert.equal(localMem.has(persistence.AUTH_SESSION_KEY), false);

    persistence.saveSession(null);
    assert.equal(persistence.loadSession(), null);
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
});

test("exportação e importação Excel preservam dados e contas em arquivos separados", async () => {
  const product = sampleProduct();
  const snapshot = {
    products: [product], shoppingLists: [], wasteRecords: [],
    activities: [], preferences: INITIAL_USER_PREFERENCES,
    notificationState: { readIds: [], dismissedIds: [] },
  };
  const data = await buildDataWorkbookBuffer(snapshot);
  const recovered = await parseDataWorkbookBuffer(data);
  assert.equal(recovered.snapshot.products[0].id, product.id);
  assert.equal(recovered.snapshot.products[0].quantity, product.quantity);
  assert.equal(recovered.snapshot.preferences.householdName, snapshot.preferences.householdName);
  const accounts = auth.ensureAdminAccount([]);
  const accountFile = await buildAccountsWorkbookBuffer(accounts);
  assert.deepEqual((await parseAccountsWorkbookBuffer(accountFile)).userAccounts, accounts);
  await assert.rejects(parseAccountsWorkbookBuffer(data));
  await assert.rejects(parseDataWorkbookBuffer(accountFile));
});
