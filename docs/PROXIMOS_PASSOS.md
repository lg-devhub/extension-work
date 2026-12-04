# Próximos Passos de Desenvolvimento — Despensa+

Este documento organiza **todos os próximos passos planejados** para a evolução do **Despensa+**, divididos em **4 blocos** e **12 passos sequenciais**. Cada passo foi projetado para ser executado, testado e validado de forma incremental.

> **Resumo Quantitativo:** **12 passos gerados** no total:
> - **Bloco 1 — Frontend:** 3 passos (`Passo 1` ao `Passo 3`)
> - **Bloco 2 — Back-end:** 3 passos (`Passo 4` ao `Passo 6`)
> - **Bloco 3 — Banco de Dados em Planilhas Excel (Local + Vercel):** 4 passos (`Passo 7` ao `Passo 10`)
> - **Bloco 4 — Validação Final e Deploy na Vercel:** 2 passos (`Passo 11` e `Passo 12`)

---

## Bloco 1 — Frontend (Interface, Tema e Experiência Visual)

### [x] Passo 1 — Remover o Administrador do canto superior direito (`AppHeader`)
- **Objetivo:** Eliminar a duplicação do menu de conta/administrador no cabeçalho superior direito (ao lado do sino de notificações), mantendo a identificação do usuário/administrador exclusivamente no **canto inferior esquerdo** (`AppSidebar`) e no menu móvel (`MobileNavigation`).
- **O que fazer:**
  - Remover o botão de avatar/nome e o dropdown do usuário em `src/components/layout/app-header.tsx`, mantendo apenas a busca global e o sino de notificações (e posteriormente o botão de tema).
  - Revisar `src/components/layout/app-sidebar.tsx` para garantir que o bloco inferior esquerdo continue exibindo nome, perfil (`Administrador` / `Conta de Usuário`), atalho para Configurações e botão de Sair.
  - Garantir que em telas móveis (`< lg`) o botão de sair e configurações continue facilmente acessível via `src/components/layout/mobile-navigation.tsx`.
- **Critério de conclusão:** Ao lado do sino de notificações no canto superior direito não aparece mais o bloco do Administrador; o acesso à conta permanece apenas no canto inferior esquerdo (desktop) e no drawer móvel.

---

### [x] Passo 2 — Adicionar botão de Light / Dark Mode em todo o sistema
- **Objetivo:** Permitir alternar suavemente entre **Modo Claro** (creme orgânico + verde floresta) e **Modo Escuro** (superfícies escuras confortáveis mantendo a identidade verde orgânica), com persistência da preferência do usuário.
- **O que fazer:**
  - Habilitar `darkMode: "class"` em `tailwind.config.ts` e migrar os tokens semânticos de cor (`background`, `surface`, `surface-secondary`, `border`, `text-primary`, `text-secondary`, `text-muted`, `forest`, `primary`, `sage`, `success`, `warning`, `danger`, `info`) para variáveis CSS RGB (`rgb(var(--color-*) / <alpha-value>)`) em `src/app/globals.css`, criando os valores de `:root` (claro) e `.dark` (escuro).
  - Criar `src/hooks/use-theme.tsx` (`ThemeProvider` + `useTheme`) salvando a preferência em `localStorage` (`despensa_mais_theme_v1`) e aplicando a classe `dark` no `<html>` sem flash de tema ao recarregar.
  - Criar o componente `src/components/shared/theme-toggle.tsx` (botão com ícone animado Sol/Lua e `aria-label` acessível) e posicioná-lo no `AppHeader` (ao lado do sino de notificações) e na tela de login (`LoginView`).
  - Ajustar cores de tooltips/eixos dos gráficos `Recharts` em `src/components/analytics/analytics-view.tsx`, tela de login (`src/components/auth/login-view.tsx`) e badges de status para contraste WCAG AA nos dois temas.
- **Critério de conclusão:** Clicar no botão alterna imediatamente entre Light e Dark Mode em todas as páginas, modais e gráficos, mantendo a escolha salva após recarregar o navegador.

---

### [x] Passo 3 — Adicionar animações suaves em transições de página, menus e interações
- **Objetivo:** Elevar a fluidez da experiência de uso com micro-interações e transições suaves ao navegar entre rotas, abrir painéis/modais e clicar em botões.
- **O que fazer:**
  - Criar `src/components/layout/page-transition.tsx` (usando `usePathname()` como chave no `src/app/(dashboard)/layout.tsx`) para animar suavemente (`fade-in + slide-up` leve de ~220ms) toda troca de tela no menu lateral ou navegação mobile.
  - Definir keyframes dedicados em `src/app/globals.css` (`pageEnter`, `dropdownEnter`, `modalEnter`, `toastEnter`) e adicionar regra `@media (prefers-reduced-motion: reduce)` para acessibilidade.
  - Refinar `src/components/ui/button.tsx` com feedback tátil (`active:scale-[0.98] transition-all duration-150`), `src/components/ui/card.tsx` com transições suaves, `src/components/ui/dialog.tsx` e `src/components/layout/notification-panel.tsx` com animações suaves de abertura, e indicadores suaves nos itens ativos da `AppSidebar` e `MobileNavigation`.
- **Critério de conclusão:** Trocar de menu, clicar em botões, abrir modais, filtros e o painel de notificações apresenta animações suaves, consistentes e sem travamentos.

---

## Bloco 2 — Back-end (Organização, Integridade e Notificações)

### [x] Passo 4 — Auditar e organizar a camada de serviços, validações e estado
- **Objetivo:** Verificar se há qualquer comportamento quebrado na lógica da aplicação e reorganizar o código em módulos limpos, legíveis e de fácil manutenção.
- **O que fazer:**
  - Extrair a lógica de negócio hoje concentrada em `src/hooks/use-despensa.tsx` para módulos dedicados e puros em `src/services/`:
    - `src/services/auth-service.ts` (validação de login, criação/revogação de contas, garantia da conta Admin).
    - `src/services/inventory-service.ts` (CRUD de produtos, ajuste de quantidade, regra obrigatória de `out_of_stock` quando quantidade = 0).
    - `src/services/shopping-service.ts` (listas, itens, cálculo de status e conversão para estoque).
    - `src/services/waste-service.ts` (registro de descartes, dedução opcional do estoque e métricas reais).
  - Centralizar schemas Zod compartilhados (entre formulários e futuras rotas de API) em `src/lib/validators.ts`.
  - Corrigir potenciais inconsistências (ex.: sincronizar nome/e-mail exibidos na sessão ao atualizar preferências, evitar IDs duplicados em criações rápidas e remover código morto).
- **Critério de conclusão:** Código organizado em serviços claros e desacoplados, sem funções quebradas, zero uso de `any` e `npx tsc --noEmit` limpo.

---

### [x] Passo 5 — Estruturar a base do Back-end (Next.js API Routes) pronta para Local e Vercel
- **Objetivo:** Criar a infraestrutura de back-end do projeto usando Route Handlers do Next.js App Router, já preparada para operar tanto em servidor local quanto em ambiente serverless na Vercel.
- **O que fazer:**
  - Criar `src/lib/server/runtime.ts` para detectar automaticamente o ambiente (`isVercelServerless = process.env.VERCEL === "1"`) e resolver caminhos seguros de armazenamento local (`database/`).
  - Criar `src/lib/server/api-response.ts` com padronização de respostas JSON (`ok`, `error`, status HTTP, tratamento de erros Zod e exceções inesperadas).
  - Criar a rota de verificação de saúde `src/app/api/health/route.ts` retornando status do back-end, modo de operação (`local-disk` ou `vercel-serverless`) e timestamp.
  - Garantir que nenhuma rota tente escrever em disco quando rodando na Vercel (prevenindo erros `EROFS`).
- **Critério de conclusão:** `GET /api/health` responde `200 OK` corretamente em ambiente local e no build de produção, e a camada utilitária do back-end está pronta para receber as rotas de planilhas Excel.

---

### [x] Passo 6 — Tornar o Sino de Notificações 100% funcional e dinâmico
- **Objetivo:** Fazer o sino de notificações no cabeçalho refletir em tempo real tudo o que acontece no estoque, prazos de validade e listas de compras do usuário.
- **O que fazer:**
  - Criar `src/lib/notifications-engine.ts` para gerar automaticamente notificações reais a partir do estado atual (`products`, `shoppingLists`, `preferences`):
    - **Crítico (`danger`):** Produtos já vencidos (com quantidade > 0) e produtos que vencem hoje.
    - **Atenção (`warning`):** Produtos vencendo dentro da janela `preferences.alertDaysBeforeExpiration` (quando `enableExpirationNotifications` estiver ativo) e produtos com estoque baixo (quando `enableLowStockAlerts` estiver ativo).
    - **Informativo (`info`):** Produtos que atingiram quantidade `0` (*Sem Estoque*).
    - **Sucesso / Ação (`success`):** Itens marcados como comprados em Listas de Compras aguardando conversão para o estoque.
  - Atribuir IDs determinísticos por condição (ex.: `expired:<productId>:<expirationDate>`) e persistir a lista de IDs lidos/dispensados para que notificações lidas não voltem a aparecer como não lidas sem que a situação do item mude.
  - Aprimorar `src/components/layout/notification-panel.tsx` com ações de: marcar individual como lida, marcar todas como lidas, limpar/dispensar notificações lidas, navegação direta ao destino (`/expiration-alerts`, `/inventory`, `/shopping-lists`) e contador exato no badge do sino.
- **Critério de conclusão:** Adicionar um produto vencido, zerar um estoque ou marcar um item como comprado atualiza o sino imediatamente; resolver o item (consumir/excluir/converter) remove o alerta automaticamente.

---

## Bloco 3 — Banco de Dados em Planilhas Excel (Híbrido: Local + Vercel)

### [x] Passo 7 — Instalar `exceljs` e definir a estrutura das duas planilhas Excel isoladas
- **Objetivo:** Criar a camada de leitura e escrita de planilhas `.xlsx` com separação total entre dados da despensa e contas de usuários.
- **O que fazer:**
  - Instalar `exceljs` (`npm install exceljs`) — escolhido por ser seguro, mantido e compatível tanto com Node.js quanto com geração de arquivos no navegador.
  - Definir em `src/lib/excel/schema.ts` o modelo das **duas planilhas isoladas**:
    1. **Planilha Geral de Dados (`despensa-dados.xlsx`)** com 7 abas organizadas:
       - `Estoque`: ID, Nome, Categoria, Local/Setor, Quantidade, Estoque Mínimo, Unidade, Validade, Preço Estimado (R$), Status, Observações, Criado em, Atualizado em.
       - `Setores_e_Resumo`: Consolidação automática por Local de Armazenamento (`Despensa`, `Geladeira`, `Freezer`, `Fruteira`) e por Categoria (total de itens, valor estimado, itens vencidos/zerados).
       - `Listas_de_Compras`: ID, Nome, Descrição, Status, Data de Criação, Total de Itens.
       - `Itens_Listas_Compras`: ID da Lista, Nome da Lista, ID do Item, Produto, Categoria, Quantidade, Unidade, Preço Estimado, Comprado, Convertido ao Estoque, Local Padrão.
       - `Historico_Descarte`: ID, Produto, Categoria, Quantidade, Unidade, Data do Descarte, Motivo, Perda Estimada (R$), Observações.
       - `Atividades`: ID, Tipo, Título, Descrição, Data/Hora.
       - `Preferencias`: Chave e Valor das configurações da residência e regras de alerta.
    2. **Planilha Isolada de Contas (`despensa-contas.xlsx`)** com 1 aba exclusiva:
       - `Contas_Usuarios`: ID, Nome, Email/Login, Senha, Perfil (`admin` ou `user`), Data de Criação — contendo o Administrador padrão (`despensa.adm.local.com`) e todas as contas criadas por ele.
  - Criar `src/lib/excel/workbook-builder.ts` (gera buffers `.xlsx` formatados com cabeçalho verde `#183D2B`, fonte branca, filtro automático e largura ajustada de colunas) e `src/lib/excel/workbook-parser.ts` (lê `.xlsx` e valida via Zod para reconstruir os dados do app).
- **Critério de conclusão:** Funções puras de geração e leitura produzem arquivos `.xlsx` válidos que abrem normalmente no Microsoft Excel, LibreOffice Calc e Google Sheets.

---

### [x] Passo 8 — Criar rotas de API para sincronização em disco local e exportação serverless na Vercel
- **Objetivo:** Implementar os endpoints de banco de dados em Excel que salvam automaticamente em disco quando o projeto roda localmente e geram/servem planilhas em memória quando hospedado na Vercel.
- **O que fazer:**
  - Adicionar `database/` ao `.gitignore` para impedir que planilhas reais com dados ou credenciais sejam enviadas por engano ao repositório Git.
  - Criar `src/lib/server/excel-disk-store.ts` para ler/escrever `database/despensa-dados.xlsx` e `database/despensa-contas.xlsx` de forma atômica (escrita temporária + rename) exclusivamente quando `isVercelServerless === false`.
  - Criar as rotas de API:
    - `GET /api/database/data` e `PUT /api/database/data` — Lê/salva o estado completo na planilha local `database/despensa-dados.xlsx` (na Vercel retorna `{ mode: "serverless", persistedToDisk: false }` sem falhar).
    - `GET /api/database/accounts` e `PUT /api/database/accounts` — Lê/salva todas as contas na planilha isolada `database/despensa-contas.xlsx` (sempre garantindo a presença da conta Admin padrão).
    - `POST /api/excel/export-data` — Recebe o snapshot atual dos dados e devolve o arquivo `despensa-dados.xlsx` com `Content-Disposition: attachment` (100% funcional na Vercel e local).
    - `POST /api/excel/export-accounts` — Valida perfil administrativo, recebe as contas atuais (incluindo Admin + criadas por ele) e devolve o arquivo `despensa-contas.xlsx` para download (100% funcional na Vercel e local).
- **Critério de conclusão:** Localmente os dois arquivos `.xlsx` são criados e atualizados automaticamente em `database/`; na Vercel as rotas de exportação geram e entregam os downloads sem qualquer erro de escrita em disco.

---

### [x] Passo 9 — Sincronizar todas as ações CRUD do site com as planilhas Excel em tempo real
- **Objetivo:** Garantir que toda inclusão, edição ou exclusão feita na interface mantenha o "banco de dados" em Excel constantemente atualizado.
- **O que fazer:**
  - Integrar o `DespensaProvider` (`src/hooks/use-despensa.tsx`) às rotas `/api/database/data` e `/api/database/accounts`:
    - **Ao iniciar o app localmente:** carregar dados existentes de `database/despensa-dados.xlsx` e `database/despensa-contas.xlsx` quando disponíveis, sincronizando com o navegador.
    - **Ao adicionar, editar, ajustar quantidade ou excluir** qualquer produto, lista de compras, item de lista, descarte ou preferência/setor: disparar atualização automática (com debounce curto de ~300ms) para atualizar `despensa-dados.xlsx` (em disco localmente + estado sincronizado no navegador para Vercel).
    - **Ao criar ou revogar contas de usuário (Admin):** atualizar imediatamente a planilha isolada `despensa-contas.xlsx`.
  - Expor no contexto o estado de sincronização (`syncStatus: "idle" | "syncing" | "synced" | "error"`, `lastSyncedAt`, `storageMode: "local-excel" | "browser-vercel"`) para exibição transparente nas Configurações.
- **Critério de conclusão:** Ao adicionar, editar ou excluir qualquer item ou conta no site, a planilha `.xlsx` gerada (em disco localmente ou ao clicar em baixar na Vercel) reflete imediatamente a alteração exata.

---

### [x] Passo 10 — Adicionar botões de Download e Importação das Planilhas Excel na interface (Pronto para Vercel)
- **Objetivo:** Disponibilizar botões claros e acessíveis para baixar a planilha completa da despensa, baixar a planilha isolada de contas (exclusivo Admin) e importar planilhas `.xlsx` para restaurar dados na Vercel.
- **O que fazer:**
  - Criar a seção **"Banco de Dados em Excel (.xlsx)"** em `src/components/settings/settings-view.tsx` (e opcionalmente um botão rápido de exportação em `InventoryView`) contendo:
    1. **Botão "Baixar Planilha Geral da Despensa (.xlsx)"**: faz download imediato de `despensa-dados.xlsx` com todos os itens, setores, listas de compras, descartes, atividades e preferências.
    2. **Botão "Baixar Planilha de Contas e Acessos (.xlsx)" (Exclusivo Administrador)**: renderizado somente quando `currentSession?.role === "admin"`, baixa a planilha isolada `despensa-contas.xlsx` contendo nome, e-mail/login, senha e perfil do administrador e de todas as contas criadas por ele.
    3. **Botão "Importar Planilha (.xlsx)"**: permite carregar uma planilha `.xlsx` previamente baixada para restaurar ou transferir os dados (e contas, quando Admin) entre dispositivos quando o site estiver rodando online na Vercel, com confirmação prévia (`ConfirmDialog`) e feedback via Toast.
  - Exibir um indicador discreto informando o modo de persistência ativo (*"Excel Local + Navegador"* ou *"Sincronizado no Navegador — Pronto para Download .xlsx na Vercel"*).
- **Critério de conclusão:** Ambos os botões de download baixam arquivos `.xlsx` completos, atualizados e isolados; a opção de contas é visível apenas para o Administrador; a importação restaura corretamente os dados na interface.

---

## Bloco 4 — Validação Final e Deploy na Vercel

### [x] Passo 11 — Auditoria completa de responsividade, Dark/Light Mode, Notificações e RBAC
- **Objetivo:** Verificar ponta a ponta toda a interface e regras de negócio após a conclusão dos Blocos 1, 2 e 3.
- **O que fazer:**
  - Validar todas as rotas (`/login`, `/dashboard`, `/inventory`, `/shopping-lists`, `/expiration-alerts`, `/waste-history`, `/analytics`, `/settings`) nas resoluções `320px`, `768px`, `1280px` e `1920px` sem rolagem horizontal (`overflow-x`).
  - Validar Modo Claro e Modo Escuro em todas as telas, tabelas, modais e gráficos.
  - Testar o fluxo completo com conta `admin` (`despensa.adm.local.com`) e com uma conta `user` criada pelo administrador, confirmando isolamento das permissões (incluindo ocultação do gerenciamento de contas e do botão de download de `despensa-contas.xlsx` para usuários padrão).
  - Testar criação, edição e exclusão de itens verificando atualização imediata no sino de notificações e nas planilhas `.xlsx` baixadas.
- **Critério de conclusão:** Todos os fluxos funcionam sem falhas visuais, de permissão ou de sincronização.

---

### [x] Passo 12 — Validação de build de produção e Checklist de Deploy na Vercel
- **Objetivo:** Garantir que o projeto compile sem erros e esteja 100% pronto para publicação online na Vercel.
- **O que fazer:**
  - Executar `npx tsc --noEmit`, `npm run lint` e `npm run build` confirmando saída limpa com zero erros.
  - Testar o servidor de produção localmente (`npm run start`) simulando `VERCEL=1` para confirmar que o modo serverless + download/importação de planilhas `.xlsx` funciona perfeitamente sem escrita em disco.
  - Confirmar `.gitignore` protegendo `database/*.xlsx`, atualizar o `README.md` com as novidades concluídas e marcar os passos finalizados.
- **Critério de conclusão:** Build de produção verde, modo `VERCEL=1` validado e repositório pronto para `git push` e deploy na Vercel.

> Resultado de 04/12/2026: Passos 11 e 12 validados no escopo funcional
> da demonstração. As 64 combinações de rota, resolução e tema passaram
> sem overflow horizontal; a suíte Playwright confirmou os fluxos e as
> permissões da interface. Build de produção e simulação Vercel aprovados.
> A autenticação permanece local, sem equivaler a segurança de servidor.
> Ver [VALIDACAO_FINAL.md](VALIDACAO_FINAL.md).