# AGENTS.md — Diretrizes e Contexto do Projeto Despensa+

Este documento define o contexto arquitetural, padrões visuais, regras de negócio, diretrizes de persistência e fluxo de trabalho que qualquer agente de IA deve seguir ao manter ou evoluir o projeto **Despensa+**.

> **Documentação Complementar (Pasta `docs/`):**
> - `docs/AGENTS.md` (este arquivo): Regras obrigatórias de arquitetura, design system, RBAC e qualidade.
> - `docs/SKILL.md`: Guia técnico prático de estrutura de pastas, padrões de código e checklist de implementação.
> - `docs/PROXIMOS_PASSOS.md`: Roteiro oficial passo a passo das próximas features a serem implementadas (Frontend, Back-end, Banco de Dados em Excel e Deploy na Vercel).

---

## 1. Visão Geral do Projeto

- **Nome:** Despensa+
- **Objetivo:** Plataforma SaaS moderna e responsiva para gestão de estoque doméstico de alimentos, organização de listas de compras, alertas de validade e redução do desperdício alimentar.
- **Vínculo Institucional:** Projeto de Extensão Universitária — **Faculdade de Tecnologia SENAI Félix Guisard**.
- **Regra de Dados Reais (Zero Dados Fictícios):**
  - **Proibido manter ou inserir itens fictícios/demonstrativos** (produtos falsos, listas pré-populadas, descartes simulados ou séries de gráficos inventadas).
  - O sistema deve iniciar sempre **vazio** (preservando exclusivamente a conta do Administrador padrão), exibindo estados vazios (*Empty States*) claros até que o usuário cadastre seus próprios dados.
- **Idioma e Convenções:**
  - Todo o texto visível da interface deve estar em **Português do Brasil (`pt-BR`)**.
  - Datas no formato `DD/MM/YYYY` (via `formatDateBR` em `src/lib/formatters.ts`).
  - Valores monetários em Real (`R$`, via `formatCurrencyBRL`).
  - Unidades de medida domésticas (`un`, `kg`, `g`, `L`, `ml`, `dz`, `pct`, `cx`, `maço`, `pote`).

---

## 2. Stack Tecnológica

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript (`strict: true`).
- **Estilização:** Tailwind CSS v3.4 com tokens semânticos configurados em `tailwind.config.ts` e variáveis em `src/app/globals.css`.
- **Componentes de UI:** Componentes modulares estilo `shadcn/ui` em `src/components/ui/` e componentes compartilhados em `src/components/shared/`.
- **Ícones:** `lucide-react`.
- **Gráficos:** `recharts` (sempre renderizados dentro de contêineres com altura fixa após hidratação `isHydrated`, alimentados exclusivamente por dados reais).
- **Formulários e Validação:** `react-hook-form` + `zod` + `@hookform/resolvers/zod`.
- **Planilhas Excel + Nuvem Vercel Blob:** `exceljs` (`serverExternalPackages: ["exceljs"]` em `next.config.mjs`) + `@vercel/blob` para geração, leitura, validação Zod e sincronização das duas planilhas `.xlsx` na nuvem da Vercel (store privado via `BLOB_STORE_ID` + OIDC ou `BLOB_READ_WRITE_TOKEN`), localmente em `database/*.xlsx` e com fallback seguro no navegador.

---

## 3. Identidade Visual e Design System (Obrigatório)

Mantenha a estética de **SaaS moderno com minimalismo orgânico**. Evite gradientes exagerados, sombras pesadas ou cores fora da paleta oficial.

### Paleta de Cores Semântica — Modo Claro (`tailwind.config.ts`)
- **Primárias:**
  - `forest`: `#183D2B` (Verde Floresta — botões primários, destaques principais, painel de login)
  - `primary`: `#3F6849` (Verde Primário — estados ativos, ícones, barras de progresso)
  - `sage`: `#91A88B` (Verde Sálvia — bordas de hover, detalhes suaves)
- **Fundos e Superfícies:**
  - `background`: `#F4F3EA` (Fundo principal creme orgânico)
  - `surface`: `#FFFFFF` (Cartões, modais, tabelas, barra lateral)
  - `surface-secondary`: `#F0F2EB` (Fundos secundários, inputs, badges neutras)
  - `border`: `#E2E5DC` (Bordas sutis)
- **Texto:**
  - `text-primary`: `#202820`
  - `text-secondary`: `#737C73`
  - `text-muted`: `#9AA198`
- **Status:**
  - `success`: `#39865A` (Fundo sutil: `#EAF4EE`)
  - `warning`: `#E5A23C` (Fundo sutil: `#FDF5E8`)
  - `danger`: `#D85B55` (Fundo sutil: `#FDECEB`)
  - `info`: `#5686B7` (Fundo sutil: `#ECF2F8`)

### Diretrizes de Evolução Visual (Ver `docs/PROXIMOS_PASSOS.md`)
- **Light / Dark Mode (Passo 2):** Ao implementar o modo escuro, utilizar `darkMode: "class"` e variáveis CSS em formato RGB para preservar os modificadores de opacidade do Tailwind (ex.: `bg-sage/30`, `border-danger/35`) com contraste WCAG AA.
- **Cabeçalho Limpo (Passo 1):** O menu/cartão de perfil do Administrador deve permanecer **somente** no canto inferior esquerdo (`AppSidebar`) e no menu móvel (`MobileNavigation`), sem duplicação ao lado do sino de notificações no canto superior direito (`AppHeader`).
- **Animações Suaves (Passo 3):** Transições de página, abertura de modais, menus e cliques em botões devem ter animações discretas e fluidas, sempre respeitando `prefers-reduced-motion`.

### Tipografia
- **Títulos (`font-heading`):** `Manrope`
- **Corpo e Interface (`font-sans`):** `Inter`
- **Border Radius:** Entre `8px` (`rounded-sm`) e `14px` (`rounded-xl`).

---

## 4. Regras de Autenticação e Controle de Acesso (RBAC)

1. **Acesso Inicial Obrigatório pelo Login (`/login`):**
   - O site **nunca** deve abrir direto no painel sem autenticação.
   - `src/app/page.tsx` redireciona para `/login`, e `LoginView` nunca pula automaticamente para `/dashboard`.
   - A sessão autenticada (`despensa_mais_auth_session_v1`) é mantida em `sessionStorage` por aba (ao abrir uma nova aba ou reabrir o navegador, o login é solicitado novamente).
   - Todas as rotas dentro de `src/app/(dashboard)/` são protegidas pelo componente `AuthGuard` (`src/components/auth/auth-guard.tsx`), que redireciona usuários não autenticados para `/login`.
2. **Tela de Login (`src/components/auth/login-view.tsx`):**
   - Segue layout dividido com painel diagonal verde à esquerda (*"Despensa+ — Controle. Organize. Cresça."*) e cartão branco animado à direita.
   - **Proibido adicionar seção pública de criar conta/registro na tela de login.** A tela deve conter exclusivamente o formulário de login.
   - Não utilize validação HTML nativa `type="email"` que bloqueie logins sem `@`, pois o login do administrador é `despensa.adm.local.com`.
3. **Conta de Administrador Padrão:**
   - **Login/Email:** `despensa.adm.local.com`
   - **Senha:** `despensalocalnetwork092`
   - Definida em `DEFAULT_ADMIN_ACCOUNT` (`src/data/initial-data.ts`) e sempre garantida no estado por `ensureAdminAccount` (`src/hooks/use-despensa.tsx`).
4. **Diferença entre Administrador (`admin`) e Usuário (`user`):**
   - **Administrador (`role: "admin"`):** Possui acesso total ao sistema, visualiza na página de Configurações (`/settings`) a seção exclusiva **"Gerenciamento de Contas de Usuários"** (criar/revogar contas) e possui acesso exclusivo ao **download e importação da planilha isolada de contas (`despensa-contas.xlsx`)**.
   - **Usuário Padrão (`role: "user"`):** Criado pelo Administrador nas Configurações. Acessa o mesmo estoque e possui todas as funcionalidades operacionais (Painel, Meu Estoque, Listas de Compras, Alertas de Validade, Histórico de Descarte, Relatórios, preferências gerais e download da planilha geral de dados), **exceto** gerenciar contas de usuários ou baixar a planilha de credenciais.

---

## 5. Arquitetura de Pastas, Estado e Banco de Dados em Excel

### Estrutura Atual
- `docs/`: Pasta exclusiva da documentação de engenharia e agentes (`AGENTS.md`, `SKILL.md`, `PROXIMOS_PASSOS.md`).
- `src/app/login/page.tsx`: Rota pública de autenticação.
- `src/app/(dashboard)/layout.tsx`: Layout autenticado com `AuthGuard`, `AppSidebar`, `AppHeader` e `MobileNavigation`.
- `src/app/(dashboard)/*`: Páginas principais (`dashboard`, `inventory`, `shopping-lists`, `expiration-alerts`, `waste-history`, `analytics`, `settings`).
- `src/data/initial-data.ts`: Contém exclusivamente `DEFAULT_ADMIN_ACCOUNT`, `createInitialUserAccounts` e `INITIAL_USER_PREFERENCES` (sem dados fictícios).
- `src/hooks/use-despensa.tsx`: Contexto centralizado (`DespensaProvider`) — **apenas orquestra** estado React, atividades e toasts; toda regra de negócio fica em `src/services/`.
- `src/services/`: Funções puras e imutáveis de domínio que retornam `ServiceResult<T>` (`auth-service`, `inventory-service`, `shopping-service`, `waste-service`, `persistence-service`). A persistência no navegador usa `localStorage` (`despensa_mais_state_v2`) para dados e `sessionStorage` (`despensa_mais_auth_session_v1`) para a sessão da aba, com validação Zod na leitura.
- `src/lib/validators.ts`: **Fonte única** dos schemas Zod (formulários, serviços, hidratação e futuras rotas de API). Nunca declare schemas inline em componentes.
- `src/lib/id.ts`: `generateId(prefix)` (UUID) — obrigatório para qualquer novo registro (nunca `Date.now()` puro).
- `src/lib/notifications-engine.ts`: Motor puro que deriva as notificações do estado real.
- `src/lib/excel/`: `schema.ts` (nomes de abas, colunas e schemas Zod das APIs Excel), `workbook-builder.ts` (gera `despensa-dados.xlsx` e `despensa-contas.xlsx` estilizados) e `workbook-parser.ts` (lê e valida ambas as planilhas).
- `src/lib/server/` (somente servidor): `runtime.ts` (detecção `vercel-blob` × `local-disk` × `vercel-serverless`), `api-response.ts` (respostas JSON padronizadas e `withApiHandler`), `excel-blob-store.ts` (leitura/escrita das duas planilhas `.xlsx` em Vercel Blob privado) e `excel-disk-store.ts` (roteamento automático entre Vercel Blob, disco local atômico em `database/*.xlsx` e fallback serverless).
- `src/app/api/`:
  - `health/route.ts`: `GET/HEAD /api/health` (status, modo de operação e timestamp).
  - `database/data/route.ts`: `GET/PUT /api/database/data` (lê/atualiza `database/despensa-dados.xlsx` localmente; fallback seguro na Vercel).
  - `database/accounts/route.ts`: `GET/PUT /api/database/accounts` (lê/atualiza `database/despensa-contas.xlsx` isoladamente; fallback seguro na Vercel).
  - `excel/export-data/route.ts` e `excel/export-accounts/route.ts`: `POST` para download instantâneo das planilhas `.xlsx` em memória (100% compatível com Vercel; `export-accounts` exige `requesterRole === "admin"`).
  - `excel/import-data/route.ts` e `excel/import-accounts/route.ts`: `POST` (`multipart/form-data`) para restaurar dados ou contas a partir de arquivos `.xlsx` validados com Zod (`import-accounts` exige `requesterRole === "admin"`).
- `src/services/excel-client-service.ts`: Cliente HTTP das rotas `/api/database/*` e `/api/excel/*` utilizado pelo `DespensaProvider`.
- `src/components/settings/excel-database-section.tsx`: Painel de status de sincronização e botões de download/importação das duas planilhas (com isolamento RBAC para contas).

### Regras de Negócio Críticas
1. **Status de Estoque Zerado:** Sempre que a quantidade (`quantity`) de um produto chegar a `0`, a função `getProductStatus()` em `src/lib/formatters.ts` deve retornar `"out_of_stock"` (*Sem Estoque*).
2. **Sino de Notificações (Passo 6 — concluído):** 100% derivado do estado real por `generateNotifications()` (`src/lib/notifications-engine.ts`). Nunca crie notificações manualmente nem as persista; persista apenas `notificationState` (`readIds`/`dismissedIds`). IDs são determinísticos por condição (`expired:<productId>:<data>`, `expiring_today:…`, `expiring_soon:…`, `low_stock:<id>`, `out_of_stock:<id>`, `purchased_pending:<listId>:<qtd>`); IDs de condições resolvidas são podados para que reapareçam como não lidos se a situação voltar.
3. **Perfil da Sessão:** Alterar nome/login em Configurações atualiza conta, sessão e preferências juntos (`authService.updateOwnProfile`). O login do Administrador padrão é fixo.
4. **Módulos de Servidor:** Arquivos em `src/lib/server/` usam `node:fs`/`node:path` e **nunca** podem ser importados por componentes cliente. Toda rota de API deve usar `withApiHandler` + `ok()`/`error()` e chamar `assertDiskWritable()` antes de escrever em disco.
5. **Constantes compartilhadas servidor/cliente** (ex.: `THEME_STORAGE_KEY`) devem morar em módulos neutros como `src/lib/constants.ts`, nunca em arquivos `"use client"` importados por Server Components.
6. **Banco de Dados em Planilhas Excel — Arquitetura Híbrida para Local e Vercel (Passos 7 a 10 — concluído):**
   - O sistema mantém **duas planilhas Excel (`.xlsx`) isoladas**:
     1. **`despensa-dados.xlsx`**: Contém 7 abas separadas para `Estoque`, `Setores_e_Resumo`, `Listas_de_Compras`, `Itens_Listas_Compras`, `Historico_Descarte`, `Atividades` e `Preferencias`.
     2. **`despensa-contas.xlsx`**: Planilha totalmente isolada contendo a aba `Contas_Usuarios` (Administrador padrão + contas criadas pelo administrador, com nome, e-mail/login, senha, perfil e data de criação).
   - **Sincronização em Tempo Real:** Qualquer inclusão, edição ou exclusão de produto, setor, lista, descarte ou conta dispara atualização automática na respectiva planilha (`DespensaProvider` com debounce de 300ms para dados e 120ms para contas).
   - **Compatibilidade Obrigatória com Vercel:** A persistência em disco (`database/*.xlsx`, ignorada no `.gitignore`) atua somente em ambiente local (`process.env.VERCEL !== "1"`), enquanto na Vercel os dados permanecem sincronizados no cliente com **botões de download instantâneo e importação de `.xlsx`** (sem depender de banco pago).

---

## 6. Protocolo de Qualidade e Verificação (Não Pule!)

Antes de finalizar qualquer tarefa ou passo de `docs/PROXIMOS_PASSOS.md`:
1. Não utilize `any` no TypeScript.
2. Execute `npx tsc --noEmit` para garantir zero erros de tipagem.
3. Execute `npm run build` para validar que o Next.js compila todas as rotas (incluindo API Routes) e folhas de estilo sem erros.
4. Verifique a responsividade entre `320px` (mobile) e `1920px` (desktop), garantindo ausência de barra de rolagem horizontal (`overflow-x`).
5. Ao concluir um passo de `docs/PROXIMOS_PASSOS.md`, marque seu checkbox `[x]` no documento e atualize `docs/AGENTS.md` e `docs/SKILL.md` se houver novos arquivos ou convenções.

## 8. Validação técnica e escopo da demonstração

A tipografia é empacotada localmente em `src/app/fonts/` (licenças SIL OFL).
O checklist e evidências do Bloco 4 ficam em `docs/VALIDACAO_FINAL.md`.
Os testes automatizados são executados por `npm test` (Node.js 22.15+).
A autenticação vigente é local e os perfis não equivalem a uma autorização
de servidor; não utilizar credenciais reais/reutilizadas nessa versão.

A revisão mobile utiliza cartões compactos, navegação com estado ativo,
ações prioritárias e filtros recolhíveis. Preserve o comportamento
responsivo e valide as 64 combinações com `npm run test:e2e` em modo serverless.
