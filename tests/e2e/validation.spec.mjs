import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import ExcelJS from "exceljs";

const screens = [
  { width: 320, height: 568 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const routes = [
  "/dashboard", "/inventory", "/shopping-lists", "/expiration-alerts",
  "/waste-history", "/analytics", "/settings",
];
const login = async (page, email = "despensa.adm.local.com", password = "despensalocalnetwork092") => {
  await page.goto("/login");
  await page.locator("#login-email-input").fill(email);
  await page.locator("#login-password-input").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator("main")).toBeVisible();
};

async function ensureServerless(page) {
  const response = await page.request.get("/api/health");
  const { data } = await response.json();
  expect(data.mode, "Use exclusivamente VERCEL=1 para não tocar nos dados locais").toBe("vercel-serverless");
  expect(data.persistence.diskWritable).toBe(false);
}

async function capture(page, info, name, fullPage = true) {
  await page.evaluate(() => document.fonts.ready);
  const output = info.outputPath(name + ".png");
  await mkdir(dirname(output), { recursive: true });
  await page.screenshot({ path: output, fullPage, animations: "disabled" });
}

async function modalFitsViewport(page) {
  const modal = page.getByRole("dialog").locator('[tabindex="-1"]');
  const bounds = await modal.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds).not.toBeNull();
  expect(bounds.x).toBeGreaterThanOrEqual(-1);
  expect(bounds.y).toBeGreaterThanOrEqual(-1);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1);
}

async function noOverflow(page, label) {
  const result = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    offenders: [...document.querySelectorAll("main *")].filter((el) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      if (rect.right <= innerWidth + 2 && rect.left >= -2) return false;
      return !el.closest('[class*="overflow-x-auto"], [class*="overflow-hidden"], svg');
    }).slice(0, 8).map((el) => ({ tag: el.tagName, cls: String(el.className).slice(0, 130) })),
  }));
  expect(result.scrollWidth, label + ": " + JSON.stringify(result)).toBeLessThanOrEqual(result.width + 1);
}

async function createProduct(page, name) {
  await page.goto("/inventory");
  await expect(page.locator("main")).toBeVisible();
  await page.getByRole("button", { name: "Adicionar Produto", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator("#product-name").fill(name);
  await dialog.locator("#product-quantity").fill("2");
  const today = await page.evaluate(() => {
    const date = new Date();
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  });
  await dialog.locator("#product-expiration").fill(today);
  await dialog.getByRole("button", { name: "Cadastrar Produto" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

async function openNotifications(page) {
  await page.getByRole("button", { name: /^Notifica/ }).click();
  const panel = page.getByRole("dialog", { name: /Painel de notifica/ });
  await expect(panel).toBeVisible();
  return panel;
}

async function logout(page, width) {
  if (width < 1024) {
    await page.getByRole("button", { name: "Abrir menu completo" }).click();
  }
  await page.getByRole("button", { name: /Sair da conta/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}

for (const viewport of screens) {
  for (const theme of ["light", "dark"]) {
    test(`${viewport.width}px - ${theme} - oito telas e produto real de teste`, async ({ browser }, info) => {
      const context = await browser.newContext({ viewport, colorScheme: theme, reducedMotion: "reduce", timezoneId: "America/Sao_Paulo" });
      const page = await context.newPage();
      const jsErrors = [];
      page.on("pageerror", error => jsErrors.push(error.message));
      try {
        await ensureServerless(page);
        await page.goto("/login");
        await expect(page.locator("#login-email-input")).toBeVisible();
        await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
        await noOverflow(page, "/login");
        await capture(page, info, "01-login");
        await login(page);
        await createProduct(page, "Alimento de validação");
        for (const [index, route] of routes.entries()) {
          await page.goto(route);
          await expect(page.locator("main")).toBeVisible();
          await expect(page.locator("main h1").first()).toBeVisible();
          await expect(page.locator("html")).toHaveClass(theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/);
          await capture(page, info, String(index + 2).padStart(2, "0") + route.replace("/", "-"));
          await noOverflow(page, route);
        }
        expect(jsErrors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
}

for (const viewport of [screens[0], screens[3]]) {
  test(`${viewport.width}px - fluxo completo, permissões, notificações e dados`, async ({ browser }, info) => {
    const context = await browser.newContext({ viewport, colorScheme: "light", reducedMotion: "reduce", timezoneId: "America/Sao_Paulo", acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      await ensureServerless(page);
      await page.goto("/inventory");
      await expect(page).toHaveURL(/\/login$/);
      await login(page);
      const name = "Alimento de validação";
      await createProduct(page, name);
      let panel = await openNotifications(page);
      await expect(panel.getByText(`${name} vence hoje`, { exact: true })).toBeVisible();
      await capture(page, info, "09-notificacoes", false);
      await noOverflow(page, "notificações");
      await panel.getByRole("button", { name: "Marcar todas" }).click();
      await panel.getByRole("button", { name: /Fechar painel/ }).click();

      await page.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await modalFitsViewport(page);
      await capture(page, info, "10-editar-produto", false);
      await noOverflow(page, "editar produto");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.getByRole("button", { name: `Editar ${name}`, exact: true }).click();
      await page.locator("#product-quantity").fill("0");
      await page.getByRole("button", { name: /Salvar Altera/ }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      panel = await openNotifications(page);
      await expect(panel.getByText(`${name} está sem estoque`, { exact: true })).toBeVisible();
      await panel.getByRole("button", { name: /Fechar painel/ }).click();
      await page.reload();
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await expect(page.getByText("Sem Estoque", { exact: true })).toBeVisible();

      if (viewport.width < 640) {
        await page.getByRole("button", { name: /^Filtros/ }).click();
        await expect(page.locator("#filter-stock-status")).toBeVisible();
      }
      await page.locator("#filter-stock-status").selectOption("out_of_stock");
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await page.getByRole("button", { name: /Limpar filtros/i }).click();
      await page.getByRole("button", { name: `Excluir ${name}`, exact: true }).click();
      await page.getByRole("button", { name: "Sim, Remover" }).click();
      await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);

      await page.goto("/shopping-lists");
      await page.getByRole("button", { name: "Nova Lista de Compras", exact: true }).click();
      await page.locator("#list-name").fill("Compras de validação");
      await page.getByRole("dialog").getByRole("button", { name: "Criar Lista de Compras" }).click();
      await page.getByRole("button", { name: /Adicionar Item à Lista/i }).click();
      await page.locator('input[id^="add-name-"]').fill("Tomate de teste");
      await page.getByRole("button", { name: "Incluir Item" }).click();
      await page.getByRole("checkbox", { name: "Marcar Tomate de teste como comprado" }).click();
      await page.getByRole("button", { name: "Converter em Estoque", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await modalFitsViewport(page);
      await capture(page, info, "11-converter-compra", false);
      await page.getByRole("button", { name: "Confirmar Entrada no Estoque" }).click();
      await page.goto("/inventory");
      await expect(page.getByRole("heading", { name: "Tomate de teste", exact: true })).toBeVisible();

      await page.goto("/waste-history");
      await page.getByRole("button", { name: "Registrar Descarte", exact: true }).first().click();
      await page.locator("#waste-product-name").fill("Descarte de teste");
      await page.locator("#waste-quantity").fill("1");
      await page.locator("#waste-loss").fill("5");
      await page.getByRole("button", { name: "Confirmar Descarte" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("Descarte de teste", { exact: true }).filter({ visible: true })).toBeVisible();

      await page.goto("/analytics");
      await expect(page.locator(".recharts-surface").first()).toBeVisible();
      await page.getByRole("button", { name: "Ativar modo escuro" }).click();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      await page.reload();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);
      await expect(page.locator(".recharts-surface").first()).toBeVisible();
      await page.waitForTimeout(1200);
      await capture(page, info, "12-graficos-com-dados");
      await noOverflow(page, "gráficos preenchidos");

      await page.goto("/settings");
      await expect(page.getByText("Gerenciamento de Contas de Usuários", { exact: true })).toBeVisible();
      await page.locator("#new-user-name").fill("Auditor E2E");
      await page.locator("#new-user-email").fill("qa@example.invalid");
      await page.locator("#new-user-password").fill("qa-only-1234");
      await page.getByRole("button", { name: "Cadastrar Conta de Usuário" }).click();
      await expect(page.getByText("Auditor E2E", { exact: true })).toBeVisible();
      const downloadPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Baixar Planilha Geral (.xlsx)", exact: true }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe("despensa-dados.xlsx");
      const dataFile = await download.path();
      const dataWorkbook = new ExcelJS.Workbook();
      await dataWorkbook.xlsx.readFile(dataFile);
      expect(dataWorkbook.getWorksheet("Estoque").getColumn(2).values).toContain("Tomate de teste");
      const accountsPromise = page.waitForEvent("download");
      await page.getByRole("button", { name: "Baixar Planilha de Contas (.xlsx)", exact: true }).click();
      const accountsDownload = await accountsPromise;
      expect(accountsDownload.suggestedFilename()).toBe("despensa-contas.xlsx");
      const accountsWorkbook = new ExcelJS.Workbook();
      await accountsWorkbook.xlsx.readFile(await accountsDownload.path());
      expect(accountsWorkbook.getWorksheet("Contas_Usuarios").getColumn(2).values).toContain("Auditor E2E");
      await download.saveAs(info.outputPath("despensa-dados.xlsx"));
      await page.getByLabel(/Selecionar planilha geral de dados/).setInputFiles(info.outputPath("despensa-dados.xlsx"));
      await page.getByRole("button", { name: "Sim, Importar Planilha" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Baixar Planilha Geral (.xlsx)", exact: true })).toBeEnabled();
      await logout(page, viewport.width);
      await login(page, "qa@example.invalid", "qa-only-1234");
      await page.goto("/settings");
      await expect(page.getByText("Permissão de Conta: Usuário Padrão", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Baixar Planilha de Contas (.xlsx)", exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Cadastrar Conta de Usuário" })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Baixar Planilha Geral (.xlsx)", exact: true })).toBeVisible();
      await capture(page, info, "13-configuracoes-usuario");
      await noOverflow(page, "configurações usuário");
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
}
