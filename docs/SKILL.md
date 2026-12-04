---
name: despensa-mais-development
description: >-
  Guia prático de desenvolvimento e evolução da aplicação Despensa+ (Next.js App Router,
  TypeScript, Tailwind CSS, API Routes e Planilhas Excel). Use sempre que precisar criar
  novas funcionalidades, editar telas existentes, implementar os próximos passos do roadmap,
  ajustar regras de estoque, notificações, tema claro/escuro ou persistência em Excel.
---

# Skill de Desenvolvimento — Despensa+

Esta skill orienta qualquer agente na manutenção e expansão da plataforma **Despensa+** (Projeto de Extensão — Faculdade de Tecnologia SENAI Félix Guisard), garantindo consistência visual, organização limpa de código, ausência de dados fictícios e zero quebras de build.

> **Arquivos desta pasta (`docs/`):**
> - `docs/AGENTS.md` — Regras obrigatórias, design system, RBAC e diretrizes de arquitetura.
> - `docs/SKILL.md` (este arquivo) — Mapa do projeto, padrões de desenvolvimento e checklist.
> - `docs/PROXIMOS_PASSOS.md` — Lista numerada de todos os próximos passos de Frontend, Back-end, Banco de Dados em Excel e Deploy na Vercel.

---

## 1. Mapa Atual da Arquitetura

```text
docs/
  AGENTS.md                       # Diretrizes obrigatórias do projeto
  SKILL.md                        # Guia prático de desenvolvimento (este arquivo)
  PROXIMOS_PASSOS.md              # Roteiro passo a passo de desenvolvimento (12 passos)

src/
  app/
    layout.tsx                    # RootLayout (fontes Inter/Manrope, DespensaProvider, ToastViewport)
    globals.css                   # Tokens CSS, animações e utilitários globais
    page.tsx                      # Redirecionamento inicial para /login
    login/page.tsx                # Tela de Login (única entrada pública)
    (dashboard)/                  # Rotas protegidas por <AuthGuard>
      layout.tsx                  # Shell com AppSidebar + AppHeader + MobileNavigation
      dashboard/page.tsx          # Painel Geral
      inventory/page.tsx          # Meu Estoque
      shopping-lists/page.tsx     # Listas de Compras
      expiration-alerts/page.tsx  # Alertas de Validade
      waste-history/page.tsx      # Histórico de Descarte
      analytics/page.tsx          # Relatórios e Análises (Recharts — 100% dados reais)
      settings/page.tsx           # Configurações + Gestão de Usuários (Admin)
    api/
      health/route.ts             # GET/HEAD /api/health — status, modo (local-disk | vercel-serverless)
      database/
        data/route.ts             # GET/PUT /api/database/data — despensa-dados.xlsx local + fallback Vercel
        accounts/route.ts         # GET/PUT /api/database/accounts — despensa-contas.xlsx isolado
      excel/
        export-data/route.ts      # POST — download instantâneo de despensa-dados.xlsx
        export-accounts/route.ts  # POST — download de despensa-contas.xlsx (exclusivo Admin)
        import-data/route.ts      # POST multipart — importa e valida despensa-dados.xlsx
        import-accounts/route.ts  # POST multipart — importa despensa-contas.xlsx (exclusivo Admin)
  components/
    auth/                         # LoginView e AuthGuard
    layout/                       # AppSidebar, AppHeader, MobileNavigation, NotificationPanel, PageTransition
    dashboard/                    # DashboardView, ActivityTimeline
    inventory/                    # InventoryView (com atalho Exportar Excel), ProductCard, ProductTable, ProductForm, ProductDetailsModal
    shopping-lists/               # ShoppingListsView, ShoppingListCard, CreateShoppingListDialog
    alerts/                       # ExpirationAlertsView, ExpirationAlertCard
    waste/                        # WasteHistoryView
    analytics/                    # AnalyticsView, ChartCard
    settings/                     # SettingsView + ExcelDatabaseSection (download/importação .xlsx + contas Admin)
    shared/                       # PageHeader, StatCard, SearchInput, FilterDropdown, EmptyState, ConfirmDialog, ProductAvatar, ProductStatusBadge, WasteRecordDialog, ThemeToggle
    ui/                           # Button, Badge, Card, Input, ModalDialog, ToastViewport
  hooks/
    use-despensa.tsx              # Orquestrador: estado React + serviços + auto-sync Excel híbrido + toasts/atividades
    use-theme.tsx                 # ThemeProvider e useTheme (Light/Dark Mode em localStorage)
  services/                       # Regras de negócio puras → ServiceResult<T>
    service-result.ts             # ServiceResult, ok(), fail()
    auth-service.ts               # Login, sessão, contas (criar/revogar), Admin fixo, perfil
    inventory-service.ts          # CRUD de produtos, ajuste de quantidade, métricas de estoque
    shopping-service.ts           # Listas, itens, status e conversão para o estoque
    waste-service.ts              # Descartes, dedução do estoque e métricas de desperdício
    persistence-service.ts        # localStorage (dados) + sessionStorage (sessão por aba) validados com Zod
    excel-client-service.ts       # Cliente HTTP para /api/database/* e /api/excel/* + download .xlsx
  lib/
    constants.ts                  # Categorias, unidades, locais, rótulos e THEME_STORAGE_KEY
    formatters.ts                 # pt-BR (DD/MM/YYYY, R$), status, normalizeQuantity, tempo relativo
    validators.ts                 # TODOS os schemas Zod (forms, serviços, hidratação, API)
    notifications-engine.ts       # Gera notificações a partir do estado real (IDs determinísticos)
    id.ts                         # generateId(prefix) com crypto.randomUUID
    utils.ts                      # Helper cn() (clsx + tailwind-merge)
    excel/                        # Motor ExcelJS (schema compartilhado + builder/parser servidor)
      schema.ts                   # Abas, colunas, constantes e schemas Zod das rotas Excel
      workbook-builder.ts         # Gera despensa-dados.xlsx (7 abas) e despensa-contas.xlsx estilizados
      workbook-parser.ts          # Lê e valida .xlsx de dados e contas via Zod
    server/                       # SOMENTE SERVIDOR (node:fs / @vercel/blob) — nunca importar no cliente
      runtime.ts                  # isVercelBlobConfigured, isVercelServerless, getStorageMode, resolveDatabaseFile
      api-response.ts             # ok(), error(), ApiError, withApiHandler, parseJsonBody
      excel-blob-store.ts         # Leitura/escrita privada no Vercel Blob (despensa-mais/*.xlsx)
      excel-disk-store.ts         # Roteamento automático Vercel Blob → database/*.xlsx local → fallback serverless
  data/
    initial-data.ts               # Apenas DEFAULT_ADMIN_ACCOUNT e INITIAL_USER_PREFERENCES (zero mocks)
  types/
    auth.ts                       # UserRole ("admin" | "user"), SystemUserAccount, AuthenticatedSession
    product.ts                    # Product, ProductCategory, ProductStatus, ExpirationCategory
    shopping-list.ts              # ShoppingList, ShoppingListItem
    waste-record.ts               # WasteRecord, ActivityEvent, AppNotification, NotificationState, UserPreferences
    api.ts                        # ApiResponse<T>, StorageMode, ExcelStorageMode, ExcelSyncStatus, contratos Excel/DB
```

---

## 2. Fluxo de Autenticação e Permissões (RBAC)

1. **Login Obrigatório:**
   - Nunca remova o `AuthGuard` de `src/app/(dashboard)/layout.tsx`.
   - A conta de administrador padrão é garantida por `DEFAULT_ADMIN_ACCOUNT` em `src/data/initial-data.ts`:
     - **Email/Login:** `despensa.adm.local.com`
     - **Senha:** `despensalocalnetwork092`
   - A tela de login (`src/components/auth/login-view.tsx`) **não deve ter seção de cadastro/registro público**.
2. **Permissões por Perfil:**
   - **`admin`:** Gerencia contas de usuário em `/settings`, acessa todo o sistema e (no Bloco 3 do roadmap) possui acesso exclusivo à planilha isolada `despensa-contas.xlsx`.
   - **`user`:** Acessa todo o estoque compartilhado, listas, alertas, descartes, relatórios e exportação dos dados operacionais, sem acesso à criação/revogação de contas nem ao download de credenciais.

---

## 3. Como Executar os Próximos Passos (`docs/PROXIMOS_PASSOS.md`)

Quando o usuário solicitar a execução de um passo específico (ex.: *"Execute o Passo 1"* ou *"Faça os passos 1 a 3"*):

1. **Leia o passo completo em `docs/PROXIMOS_PASSOS.md`** antes de editar qualquer arquivo.
2. **Respeite a ordem de dependências:**
   - **Frontend (Passos 1–3):** Cabeçalho limpo → Light/Dark Mode → Animações suaves.
   - **Back-end (Passos 4–6):** Organização/modularização de serviços → Base de API Routes → Sino de notificações 100% dinâmico.
   - **Banco de Dados Excel & Vercel (Passos 7–10):** Motor Excel (`exceljs`) + esquema das 2 planilhas → Persistência híbrida local/Vercel nas APIs → Sincronização automática no CRUD → Botões de download e importação na UI.
   - **Validação & Deploy (Passos 11–12):** Auditoria visual/RBAC/responsividade → Build de produção e checklist Vercel.
3. **Nunca reintroduza dados fictícios:** Qualquer tela, gráfico ou tabela deve lidar elegantemente com arrays vazios (`EmptyState`).
4. **Atualize a documentação ao concluir cada passo:** Marque `[x]` no passo concluído em `docs/PROXIMOS_PASSOS.md` e atualize o mapa de arquitetura nesta skill caso novos arquivos tenham sido adicionados.

---

## 4. Padrões de Código e Interface

### Tipos e Serviços (`src/types/`, `src/services/`, `src/hooks/`)
- Defina interfaces TypeScript estritas sem `any`.
- Regras de negócio novas entram como funções puras em `src/services/` (recebem estado, devolvem `ServiceResult<T>` com o novo estado); o hook só chama o serviço e faz `commit`.
- Schemas Zod novos entram em `src/lib/validators.ts` e são reutilizados por formulários e rotas de API.
- IDs novos: sempre `generateId("prefixo")`.
- Ao alterar estoque, listas de compras ou descartes:
  - Registre o evento na linha do tempo (`prependActivity`).
  - Exiba feedback claro ao usuário (`pushToast`).
  - Notificações são derivadas automaticamente (`notifications-engine.ts`); para um novo tipo de alerta, adicione um `NotificationKind` e a regra no motor — nunca empilhe notificações manualmente.
  - Após o Passo 9, garanta que toda mutação CRUD dispare a sincronização da planilha `.xlsx` correspondente.

### Reutilização de Componentes (`src/components/shared/` e `src/components/ui/`)
- Utilize `PageHeader`, `StatCard`, `ModalDialog`, `ConfirmDialog`, `EmptyState` e `ProductStatusBadge`.
- Sempre forneça versão em cartões para mobile (`md:hidden`) para cada tabela desktop (`hidden md:block`).
- Botões principais em cabeçalhos e modais devem usar `w-full sm:w-auto`.
- Mantenha o padding inferior `pb-24 lg:pb-10` no `<main>` por causa da barra `MobileNavigation`.

### Regras para Excel Híbrido (Local + Vercel)
- Utilize **`exceljs`** (suporta geração de `.xlsx` estilizado em Node.js e no navegador, com múltiplas abas).
- Mantenha estritamente separadas:
  - `despensa-dados.xlsx` (dados operacionais e setores).
  - `despensa-contas.xlsx` (contas de usuários + administrador — acesso restrito a `role === "admin"`).
- Nunca assuma escrita em disco em produção na Vercel: use `assertDiskWritable()` / `canWriteToDisk()` de `src/lib/server/runtime.ts` antes de usar `fs` em rotas `/api/*`, e resolva arquivos apenas via `resolveDatabaseFile("data" | "accounts")`.
- Rotas de API: `export const GET = withApiHandler(async (req) => ok(dados));` — erros Zod viram 422, `DiskWriteUnavailableError` vira 503 e exceções inesperadas viram 500 sem vazar detalhes.
- Adicione `database/` ao `.gitignore` quando ativar persistência em disco local para não commitar planilhas com senhas ou dados reais.

---

## 5. Checklist de Validação Obrigatória

Sempre que concluir qualquer alteração ou passo do roteiro:
1. Rode `npx tsc --noEmit` e confirme **zero erros** de TypeScript.
2. Rode `npm run build` e confirme compilação limpa de todas as páginas e rotas de API.
3. Confirme que não há dados fictícios/temporários injetados no estado inicial.
4. Valide o login com `despensa.adm.local.com` / `despensalocalnetwork092` e o isolamento de permissões entre `admin` e `user`.
5. Valide layout sem rolagem horizontal entre `320px` e `1920px`.

## Validação do Bloco 4

- Fontes locais em `src/app/fonts/`, com suas licenças.
- Testes de domínio em `tests/domain.test.mjs` (`npm test`, Node.js 22.15+).
- Testes de produção serverless em `tests/production-smoke.test.mjs`.
- Evidências, limites de autenticação e pendências em `docs/VALIDACAO_FINAL.md`.

- Auditoria visual e de fluxo: `npm run test:e2e`, com Chromium instalado
  e servidor em `VERCEL=1`. Capturas e rastros ficam em `test-results/`.
