import assert from "node:assert/strict";
import { test } from "node:test";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const request = (path, options) => fetch(new URL(path, base), options);
const json = (method, payload) => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
});
const snapshot = {
  products: [], shoppingLists: [], wasteRecords: [], activities: [],
  preferences: {
    householdName: "Validação", userName: "Teste", userEmail: "test@example.invalid",
    userRole: "Usuário", residentsCount: 1, alertDaysBeforeExpiration: 7,
    enableLowStockAlerts: true, enableExpirationNotifications: true,
    enableWeeklySummary: true, monthlyWasteReductionGoalPct: 30,
  },
  notificationState: { readIds: [], dismissedIds: [] },
};

test("servidor de produção em VERCEL=1, rotas e Excel sem escrita em disco", async () => {
  const health = await request("/api/health");
  assert.equal(health.status, 200);
  const { data } = await health.json();
  assert.equal(data.environment, "production");
  assert.equal(data.mode, "vercel-serverless", "Execute o servidor com VERCEL=1 antes do teste.");
  assert.equal(data.persistence.diskWritable, false);

  for (const route of ["/login", "/dashboard", "/inventory", "/shopping-lists",
    "/expiration-alerts", "/waste-history", "/analytics", "/settings"]) {
    const response = await request(route);
    assert.equal(response.status, 200, route);
    assert.match(await response.text(), /Despensa\+/);
  }

  const storedData = await request("/api/database/data");
  assert.equal((await storedData.json()).data.snapshot, null);
  const storedAccounts = await request("/api/database/accounts");
  assert.equal((await storedAccounts.json()).data.userAccounts, null);
  const write = await request("/api/database/data", json("PUT", snapshot));
  assert.equal(write.status, 200);
  assert.equal((await write.json()).data.persistedToDisk, false);

  const exported = await request("/api/excel/export-data", json("POST", snapshot));
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-type"), /spreadsheetml/);
  const workbook = await exported.blob();
  const form = new FormData();
  form.set("file", workbook, "despensa-dados.xlsx");
  const imported = await request("/api/excel/import-data", { method: "POST", body: form });
  assert.equal(imported.status, 200);
  const restored = (await imported.json()).data;
  assert.equal(restored.persistedToDisk, false);
  assert.equal(restored.snapshot.preferences.householdName, snapshot.preferences.householdName);

  const denied = await request("/api/excel/export-accounts", json("POST", {
    requesterRole: "user", userAccounts: [],
  }));
  assert.equal(denied.status, 403);
  const deniedImport = new FormData();
  deniedImport.set("requesterRole", "user");
  deniedImport.set("file", workbook, "despensa-contas.xlsx");
  assert.equal((await request("/api/excel/import-accounts", {
    method: "POST", body: deniedImport,
  })).status, 403);

  const accountsExport = await request("/api/excel/export-accounts", json("POST", {
    requesterRole: "admin", userAccounts: [],
  }));
  assert.equal(accountsExport.status, 200);
  const accountsForm = new FormData();
  accountsForm.set("requesterRole", "admin");
  accountsForm.set("file", await accountsExport.blob(), "despensa-contas.xlsx");
  const accountsImport = await request("/api/excel/import-accounts", {
    method: "POST", body: accountsForm,
  });
  assert.equal(accountsImport.status, 200);
  const result = (await accountsImport.json()).data;
  assert.equal(result.persistedToDisk, false);
  assert.equal(result.userAccounts.length, 1);
  assert.equal(result.userAccounts[0].role, "admin");
});
