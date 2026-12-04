# Despensa+ — Gestão Doméstica de Alimentos e Redução de Desperdício

> Plataforma web moderna, responsiva e intuitiva para organização de estoque doméstico de alimentos, planejamento de listas de compras, monitoramento de datas de validade e combate ao desperdício alimentar.

Projeto de Extensão Universitária desenvolvido na **Faculdade de Tecnologia SENAI Félix Guisard**.

![Next.js](https://img.shields.io/badge/Next.js-15-183D2B?style=flat-square&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-3F6849?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-183D2B?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-3F6849?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel Ready](https://img.shields.io/badge/Deploy-Vercel-202820?style=flat-square&logo=vercel&logoColor=white)

---

## Sumário

1. [O que é o Projeto](#1-o-que-é-o-projeto)
2. [Funcionalidades Principais](#2-funcionalidades-principais)
3. [Tecnologias Utilizadas](#3-tecnologias-utilizadas)
4. [Identidade Visual e Design System](#4-identidade-visual-e-design-system)
5. [Estrutura de Pastas](#5-estrutura-de-pastas)
6. [Pré-requisitos](#6-pré-requisitos)
7. [Manual de Instruções — Como Rodar Localmente](#7-manual-de-instruções--como-rodar-localmente)
8. [Acesso Inicial e Controle de Permissões (RBAC)](#8-acesso-inicial-e-controle-de-permissões-rbac)
9. [Armazenamento de Dados e Planilhas Excel](#9-armazenamento-de-dados-e-planilhas-excel)
10. [Como Fazer Deploy na Vercel](#10-como-fazer-deploy-na-vercel)
11. [Documentação de Engenharia e Próximos Passos](#11-documentação-de-engenharia-e-próximos-passos)
12. [Solução de Problemas Comuns](#12-solução-de-problemas-comuns)

---

## 1. O que é o Projeto

O **Despensa+** nasceu no âmbito de extensão universitária da **Faculdade de Tecnologia SENAI Félix Guisard** com a missão de oferecer uma ferramenta prática, acessível e visualmente agradável para ajudar famílias e residências a:

- **Controlar exatamente o que há em casa** (Despensa, Geladeira, Freezer e Fruteira), evitando compras duplicadas.
- **Acompanhar prazos de validade** com antecedência configurável para priorizar o consumo antes que os alimentos estraguem.
- **Planejar listas de compras inteligentes** integradas diretamente ao inventário doméstico.
- **Registrar e analisar descartes** para identificar padrões de perda financeira e nutricional.
- **Compartilhar a gestão entre moradores** com controle de acesso gerenciado por um Administrador.

> **Nota Importante (Dados Reais):** A aplicação inicia completamente limpa, sem produtos, listas ou históricos fictícios pré-cadastrados. Todos os indicadores, alertas e gráficos são calculados em tempo real exclusivamente a partir dos dados inseridos pelo usuário.

---

## 2. Funcionalidades Principais

| Rota | Tela | Descrição |
| :--- | :--- | :--- |
| `/login` | **Autenticação** | Tela exclusiva de login (sem cadastro público aberto). Única porta de entrada para a aplicação. |
| `/dashboard` | **Painel Geral** | Resumo executivo com indicadores de estoque, alertas prioritários de validade, ações rápidas e linha do tempo de atividades recentes. |
| `/inventory` | **Meu Estoque** | CRUD completo de produtos, busca global, filtros por categoria, nível de estoque e validade, alternância entre grade/lista, ajuste rápido de quantidade e marcação automática de *Sem Estoque* ao atingir `0`. |
| `/shopping-lists` | **Listas de Compras** | Criação e acompanhamento de listas, sugestões automáticas de reposição para itens baixos/zerados e conversão de itens comprados diretamente para o estoque. |
| `/expiration-alerts` | **Alertas de Validade** | Agrupamento automático em *Vencidos*, *Vencendo Hoje*, *Em até 3 Dias*, *Em até 7 Dias* e *Seguros para Consumo*, com ações rápidas de consumo ou descarte. |
| `/waste-history` | **Histórico de Descarte** | Auditoria de alimentos descartados por motivo (*Prazo Vencido*, *Estragado*, *Compra em Excesso*, *Outro*), impacto financeiro em `R$` e dedução opcional do estoque. |
| `/analytics` | **Relatórios e Análises** | Gráficos interativos (`Recharts`) gerados 100% sobre seus dados reais: evolução mensal de descartes, impacto financeiro, produtos mais descartados, itens mais planejados em listas e distribuição por categoria. |
| `/settings` | **Configurações** | Personalização da residência, antecedência de alertas de validade, metas sustentáveis, limpeza de dados locais e **Gerenciamento de Contas de Usuários** (exclusivo do Administrador). |

---

## 3. Tecnologias Utilizadas

- **Framework:** [Next.js 15](https://nextjs.org/) (App Router)
- **Biblioteca de Interface:** [React 19](https://react.dev/)
- **Linguagem:** [TypeScript 5.7](https://www.typescriptlang.org/) (`strict: true`)
- **Estilização:** [Tailwind CSS 3.4](https://tailwindcss.com/) com tokens semânticos personalizados
- **Componentes de UI:** Arquitetura modular estilo `shadcn/ui` com `class-variance-authority`, `clsx` e `tailwind-merge`
- **Ícones:** [Lucide React](https://lucide.dev/)
- **Visualização de Dados:** [Recharts](https://recharts.org/)
- **Formulários e Validação:** [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/)
- **Planilhas Excel e Storage na Nuvem:** [ExcelJS](https://github.com/exceljs/exceljs) (`despensa-dados.xlsx` e `despensa-contas.xlsx`) + [`@vercel/blob`](https://vercel.com/docs/storage/vercel-blob) (armazenamento privado na nuvem da Vercel)
- **Tipografia Otimizada:** Fontes locais (`Manrope` para títulos e `Inter` para interface) via `next/font/local` (licenças SIL OFL incluídas)

---

## 4. Identidade Visual e Design System

A interface segue uma linha de **SaaS moderno com minimalismo orgânico**, priorizando clareza e conforto visual:

| Token | Cor Hex | Aplicação |
| :--- | :--- | :--- |
| `forest` | `#183D2B` | Botões primários, marca, destaques principais e painel de login |
| `primary` | `#3F6849` | Estados ativos, ícones principais e barras de progresso |
| `sage` | `#91A88B` | Detalhes suaves e bordas de destaque |
| `background` | `#F4F3EA` | Fundo principal creme orgânico |
| `surface` | `#FFFFFF` | Cartões, tabelas, modais e menus |
| `surface-secondary` | `#F0F2EB` | Campos de entrada, fundos secundários e badges neutras |
| `success` / `warning` / `danger` / `info` | `#39865A` / `#E5A23C` / `#D85B55` / `#5686B7` | Indicadores semânticos de validade, estoque e notificações |

- **Convenções locais (`pt-BR`):** Datas em `DD/MM/YYYY`, moeda em Real (`R$`) e unidades domésticas (`un`, `kg`, `g`, `L`, `ml`, `dz`, `pct`, `cx`, `maço`, `pote`).

---

## 5. Estrutura de Pastas

```text
.
├── README.md                         # Este manual completo do projeto
├── docs/                             # Documentação de engenharia e agentes de IA
│   ├── AGENTS.md                     # Regras de arquitetura, design system e RBAC
│   ├── SKILL.md                      # Guia técnico de desenvolvimento e padrões
│   └── PROXIMOS_PASSOS.md            # Roteiro oficial passo a passo (12 passos)
├── src/
│   ├── app/
│   │   ├── globals.css               # Variáveis CSS, base Tailwind e animações
│   │   ├── layout.tsx                # Layout raiz, fontes e DespensaProvider
│   │   ├── page.tsx                  # Redirecionamento inicial para /login
│   │   ├── login/page.tsx            # Rota pública de autenticação
│   │   └── (dashboard)/              # Rotas protegidas por AuthGuard
│   │       ├── layout.tsx            # Shell com Sidebar, Header e MobileNavigation
│   │       ├── dashboard/page.tsx    # Painel Geral
│   │       ├── inventory/page.tsx    # Meu Estoque
│   │       ├── shopping-lists/       # Listas de Compras
│   │       ├── expiration-alerts/    # Alertas de Validade
│   │       ├── waste-history/        # Histórico de Descarte
│   │       ├── analytics/page.tsx    # Relatórios e Análises
│   │       └── settings/page.tsx     # Configurações e Contas (Admin)
│   ├── components/                   # Componentes modulares divididos por domínio e UI
│   ├── data/
│   │   └── initial-data.ts           # Conta Admin padrão e preferências neutras (zero mocks)
│   ├── hooks/
│   │   └── use-despensa.tsx          # Estado global, autenticação, CRUD e persistência
│   ├── lib/                          # Constantes, formatadores pt-BR e utilitários
│   └── types/                        # Interfaces TypeScript estritas (auth, product, etc.)
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.mjs
```

---

## 6. Pré-requisitos

Antes de rodar o projeto na sua máquina, certifique-se de ter instalado:

- **Node.js** versão `18.18` ou superior (recomendado **Node.js 20 LTS** ou **22 LTS**) — [Baixar Node.js](https://nodejs.org/)
- **npm** versão `9` ou superior (instalado automaticamente junto com o Node.js)
- **Git** (para clonar o repositório) — [Baixar Git](https://git-scm.com/)

Para conferir se estão instalados corretamente, abra o terminal (PowerShell, Prompt de Comando ou Terminal Linux/macOS) e execute:

```bash
node -v
npm -v
git -v
```

---

## 7. Manual de Instruções — Como Rodar Localmente

Siga os passos abaixo na ordem indicada para executar o **Despensa+** no seu computador:

### Passo 1 — Baixar o repositório

```bash
git clone <URL_DO_REPOSITORIO>
cd extension-work
```

*(Caso já tenha os arquivos baixados no computador, apenas abra o terminal dentro da pasta raiz do projeto.)*

### Passo 2 — Instalar as dependências

```bash
npm install
```

Esse comando baixará todas as bibliotecas listadas em `package.json` para a pasta `node_modules/`.

### Passo 3 — Iniciar o servidor de desenvolvimento

```bash
npm run dev
```

Aguarde aparecer no terminal a confirmação de que o servidor está pronto (ex.: `Ready in ...` em `http://localhost:3000`).

### Passo 4 — Abrir no navegador

Acesse no seu navegador:

```text
http://localhost:3000
```

Você será redirecionado automaticamente para `http://localhost:3000/login`. Utilize as credenciais da seção abaixo para acessar o painel.

### Comandos Úteis de Desenvolvimento e Validação

| Comando | Finalidade |
| :--- | :--- |
| `npm run dev` | Inicia o servidor local com recarregamento automático (Hot Reload) na porta `3000`. |
| `npx tsc --noEmit` | Verifica toda a tipagem TypeScript do projeto sem gerar arquivos de build. |
| `npm run lint` | Executa a análise estática de código com ESLint (`eslint-config-next`). |
| `npm run build` | Compila a aplicação otimizada para produção (mesmo processo usado pela Vercel). |
| `npm run start` | Sobe a versão compilada de produção localmente (rode `npm run build` antes). |

---

## 8. Acesso Inicial e Controle de Permissões (RBAC)

A aplicação exige autenticação antes de exibir qualquer tela interna.

### Conta de Administrador Padrão

- **E-mail / Login:** `despensa.adm.local.com`
- **Senha:** `despensalocalnetwork092`

### Níveis de Acesso

1. **Administrador (`admin`):**
   - Possui acesso completo a todas as páginas operacionais.
   - Visualiza em **Configurações (`/settings`)** a seção exclusiva **"Gerenciamento de Contas de Usuários"**, podendo criar novas contas (nome, login/e-mail e senha) e revogar acessos existentes.
   - No roteiro de Excel (Bloco 3), terá acesso exclusivo ao download e gestão da planilha isolada de credenciais (`despensa-contas.xlsx`).
2. **Usuário Padrão (`user`):**
   - Conta criada exclusivamente pelo Administrador em **Configurações**.
   - Compartilha o mesmo estoque e utiliza todas as funções de controle de produtos, listas de compras, alertas, descartes e relatórios.
   - Não visualiza nem pode alterar o gerenciamento de contas de acesso.

> **Atenção:** Por regra de segurança do projeto, a tela `/login` não possui opção pública de cadastro de novas contas.

---

## 9. Armazenamento de Dados e Planilhas Excel

O **Despensa+** utiliza **duas planilhas Excel (`.xlsx`) isoladas** como banco de dados:
1. **`despensa-dados.xlsx` (7 abas):** `Estoque`, `Setores_e_Resumo`, `Listas_de_Compras`, `Itens_Listas_Compras`, `Historico_Descarte`, `Atividades` e `Preferencias`.
2. **`despensa-contas.xlsx` (1 aba isolada — Exclusivo Administrador):** `Contas_Usuarios` (nome, e-mail/login, senha, perfil e data do Administrador e de todas as contas criadas por ele).

### Modos de Persistência (Detecção Automática)

- **Online na Vercel com Vercel Blob (Recomendado — Compartilhado entre Dispositivos):**
  - Quando um **Blob Store (Private)** está conectado ao projeto na Vercel (`BLOB_STORE_ID` com OIDC ou `BLOB_READ_WRITE_TOKEN`), as duas planilhas reais (`despensa-mais/despensa-dados.xlsx` e `despensa-mais/despensa-contas.xlsx`) são salvas e atualizadas automaticamente na nuvem a cada inclusão, edição ou exclusão.
  - Todos os usuários criados pelo Administrador conseguem acessar de qualquer celular ou PC vendo o mesmo estoque, e os botões em **Configurações (`/settings`)** baixam as planilhas sempre atualizadas.
- **Rodando Localmente (`npm run dev` / `npm run start`):**
  - As planilhas são criadas e atualizadas atomicamente em disco na pasta `database/` (protegida no `.gitignore`).
- **Online na Vercel sem Blob Store (Fallback Automático):**
  - Caso o Blob Store ainda não tenha sido criado, o sistema opera sem tentar escrever em disco (zero erro `EROFS`), salvando no navegador com botões de download e importação `.xlsx` 100% funcionais.

---

## 10. Como Fazer Deploy na Vercel (com Planilhas na Nuvem)

1. **Suba o projeto para um repositório no GitHub** (o `.gitignore` já protege `/database/` e `.env*.local`):
   ```bash
   git init
   git add .
   git commit -m "Deploy inicial Despensa+"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git push -u origin main
   ```
2. **Crie o projeto na Vercel:**
   - Acesse [vercel.com](https://vercel.com/), clique em **Add New → Project** e importe seu repositório do GitHub.
   - Mantenha as configurações padrão do **Next.js** (`npm install` / `npm run build`) e clique em **Deploy**.
3. **Crie o Vercel Blob Store (gratuito no plano Hobby — para salvar as 2 planilhas `.xlsx` na nuvem):**
   - No painel do projeto na Vercel, abra **Storage → Create Database → Blob**.
   - Dê um nome ao store (ex.: `despensa-mais-excel`) e escolha acesso **Private** *(recomendado porque `despensa-contas.xlsx` guarda e-mail e senha)*.
   - Conecte ao projeto: a Vercel adicionará automaticamente `BLOB_STORE_ID` (autenticação OIDC) ou `BLOB_READ_WRITE_TOKEN` em **Settings → Environment Variables**.
4. **Faça Redeploy:**
   - Em **Deployments**, clique nos três pontos (`...`) do último deploy e escolha **Redeploy**.
5. **Verifique:**
   - Acesse `https://SEU-PROJETO.vercel.app/api/health` e confirme `"mode": "vercel-blob"`.
   - Entre como Admin (`despensa.adm.local.com` / `despensalocalnetwork092`), abra **Configurações (`/settings`)** e confira o selo verde **Nuvem Vercel Blob (.xlsx)** junto aos botões de download de `despensa-dados.xlsx` e `despensa-contas.xlsx`.

---

## 11. Documentação de Engenharia e Próximos Passos

Toda a documentação técnica para manutenção e evolução com agentes de IA está concentrada na pasta [`docs/`](docs/):

- [`docs/AGENTS.md`](docs/AGENTS.md) — Diretrizes obrigatórias de arquitetura, design system, RBAC e qualidade.
- [`docs/SKILL.md`](docs/SKILL.md) — Guia prático de desenvolvimento, estrutura de código e checklist de validação.
- [`docs/PROXIMOS_PASSOS.md`](docs/PROXIMOS_PASSOS.md) — **Roteiro oficial com 12 passos sequenciais** divididos em:
  - **Bloco 1 — Frontend (Passos 1 a 3):** Remoção do menu de Administrador do canto superior direito, botão Light/Dark Mode e animações suaves em toda a interface.
  - **Bloco 2 — Back-end (Passos 4 a 6):** Organização e auditoria da camada de serviços, base de API Routes (Local + Vercel) e Sino de Notificações 100% dinâmico.
  - **Bloco 3 — Banco de Dados Excel & Vercel (Passos 7 a 10):** Motor `exceljs` com duas planilhas isoladas (`despensa-dados.xlsx` e `despensa-contas.xlsx`), persistência híbrida local/serverless, sincronização automática em todo CRUD e botões de download/importação na interface.
  - **Bloco 4 — Validação Final & Deploy (Passos 11 e 12):** Auditoria completa de responsividade/Dark Mode/RBAC e checklist final de produção na Vercel.

---

## 12. Solução de Problemas Comuns

- **A porta `3000` já está em uso:**
  Rode em outra porta com:
  ```bash
  npx next dev -p 3001
  ```
  E acesse `http://localhost:3001`.
- **Erro de cache ou arquivos antigos após atualizar código:**
  Apague a pasta `.next` e reinicie o servidor:
  ```bash
  rm -rf .next
  npm run dev
  ```
  *(No PowerShell do Windows: `Remove-Item -Recurse -Force .next; npm run dev`)*
- **Ainda aparecem itens antigos salvos no navegador:**
  O sistema já realiza migração automática limpando itens fictícios antigos da chave v1. Se quiser zerar tudo manualmente a qualquer momento, use o botão **Limpar Produtos, Listas e Descartes** em **Configurações (`/settings`)**.

## 13. Validação técnica final (Bloco 4)

A revisão mobile inclui correções de modais, controles de toque, contraste
dos temas e área segura da navegação inferior. As fontes são locais, sem
downloads externos no build.

- `npm test`: cinco testes de estoque, notificações, contas, armazenamento
  no navegador e planilhas (Node.js 22.15+; recomendado Node 24).
- `node --test tests/production-smoke.test.mjs`: verifica o servidor de produção
  iniciado com `VERCEL=1`, as rotas e importação/exportação Excel sem escrita em disco.
- Consulte [Validação final](docs/VALIDACAO_FINAL.md) para o roteiro, resultados,
  pendências visuais e checklist de deploy.

**Escopo de demonstração:** na Vercel os dados persistem por navegador.
A autenticação e os papéis atuais são locais e não constituem autenticação
segura de servidor. Não utilize senhas reais ou reutilizadas nem dados
confidenciais nessa versão. A auditoria visual e funcional do protótipo foi concluída em Chromium, nas resoluções de 320, 768, 1280 e 1920 px e nos dois temas.

### Testes de interface

Com o build executado e o servidor em modo `VERCEL=1`:

```powershell
npx playwright install chromium
npm run test:e2e
```

A suíte verifica 64 combinações de página/resolução/tema e dois fluxos
completos de ponta a ponta (320 e 1920 px). Os testes usam contextos isolados,
não modificam as planilhas locais e geram capturas em `test-results/`
(ignorado pelo Git).
