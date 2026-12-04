# Validação final — Bloco 4

Data: 04/12/2026.

## Ajustes realizados

- Painel com boas-vindas, ações principais e alertas prioritários; remoção
  de atalhos duplicados, cartões de indicadores em duas colunas no mobile.
- Componentes com cantos consistentes, contraste revisto, botões de toque,
  navegação inferior com estado ativo e área segura, e títulos condensados.
- Estoque com busca e filtros recolhíveis no mobile, ação de cadastro em
  destaque e nomes de produtos legíveis.
- Alertas agrupados por condições existentes, etiquetas menores, nomes sem
  cortes e resumo de validade compatível com a largura da tela.
- Listas, descartes e relatórios com cartões compactos; cabeçalhos de
  gráficos reorganizados e estado vazio menos alto.
- Configurações priorizam perfil e preferências, seguidas por backup,
  administração e informações/limpeza de dados.
- Modais via portal com viewport dinâmica, rolagem interna e controle
  de foco; leitura, descarte e atualização de notificações.
- Fontes Inter e Manrope locais (SIL OFL), ESLint configurado e testes
  automatizados de domínio, servidor e interface.
- Serviço de contas revalida a sessão antes de autorizar operações
  administrativas; permanece a arquitetura local de autenticação.

## Testes reproduzíveis

Com Node.js 22.15 ou superior (recomendado Node 24):

```powershell
npm ci
npx playwright install chromium
npx tsc --noEmit
npm run lint
npm test
npm run build
$env:VERCEL = "1"
npm run start
```

Em outro terminal, com o servidor de produção ativo:

```powershell
npm run test:e2e
node --test tests/production-smoke.test.mjs
```

Os testes E2E abortam se o modo não for serverless. Eles usam contextos
isolados de navegador, sem dados persistidos na instalação do usuário.
As massas de validação não são dados iniciais do sistema.

## Resultados efetivamente observados

| Verificação | Resultado |
| --- | --- |
| TypeScript | Aprovado, sem erros |
| ESLint | Aprovado, sem avisos de regras; aviso de depreciação de next lint |
| Testes de domínio | 5/5 aprovados |
| Playwright — matriz visual | 8/8 testes, 64 combinações |
| Playwright — fluxos completos | 2/2 aprovados em 320 e 1920 px |
| Produção, API e Excel | 1/1 aprovado em VERCEL=1 |
| Build | Compilação das páginas e APIs concluída |
| Planilhas locais | Hashes inalterados antes/depois dos testes |
| Erros JavaScript na página | Nenhum nas combinações e fluxos testados |

Matriz: login, painel, estoque, listas de compras, alertas de validade,
histórico de descarte, relatórios e configurações; larguras 320, 768, 1280
e 1920 px, temas claro e escuro. Foram examinadas as capturas e verificada
ausência de overflow horizontal no documento em todas as combinações.

Os fluxos criam/alteram/excluem produtos, verificam as notificações de
validade e estoque zero, persistência de sessão e dados após recarga,
filtros, criação de lista, marcação e conversão de compras para estoque,
descarte, gráficos com dados, persistência do tema, criação de usuário,
download e conteúdo das planilhas geral e de contas, reimportação da
planilha geral e restrições da interface para usuário padrão.
Os modais de edição e conversão cabem no viewport e podem ser rolados;
o modal de edição também foi fechado por Escape.

Capturas e rastros: `test-results/` (não versionados). A revisão visual
utilizou o Chromium headless e emulação de viewport; não representa uma
certificação WCAG nem validação em todos os aparelhos e navegadores físicos.

## Limite de segurança da arquitetura atual

As permissões admin/user foram validadas no escopo funcional do protótipo.
O perfil é simulado localmente e a sessão e as contas ficam no navegador.
As APIs Excel usam o perfil declarado na requisição; as rotas de sincronização
local não têm autenticação de servidor. Isso não é RBAC seguro contra chamadas
forjadas nem autenticação de produção multiusuário.
A conta padrão é pública no código e as planilhas de contas contêm senhas.
Não usar senhas reais/reutilizadas ou dados confidenciais nesta demonstração.
Autenticação com sessão verificada no servidor, hashes de senhas e armazenamento
isolado por usuário é uma evolução de arquitetura separada, não executada.

## Checklist técnico Vercel

- [x] Build Next.js sem obtenção remota de fontes.
- [x] Instalação por lockfile e runtime Node.js compatível.
- [x] TypeScript, lint, testes de domínio e interface aprovados.
- [x] `database/` e `test-results/` ignoradas pelo Git.
- [x] Importação e exportação em memória no modo serverless.
- [x] Passos 11 e 12 concluídos no escopo funcional de demonstração.
- [ ] Deploy real: configurar o repositório como projeto Next.js na Vercel,
      usando `npm ci` e `npm run build`.
- [ ] Validar em aparelho físico do evento e evoluir autenticação antes
      de utilizar com dados sensíveis reais.
