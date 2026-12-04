# Validação final — Bloco 4

Data: 04/12/2026.

## Ajustes realizados

- Prioridade mobile: navegação inferior e mensagens respeitam a área segura do
  dispositivo; campos de formulário usam pelo menos 16 px em telas pequenas.
- Ações, indicadores, cartões e listas permitem quebra de linha em vez de
  depender de ocultação global do overflow horizontal.
- Modais usam portal no corpo do documento, limite de altura com viewport
  dinâmica, rolagem interna, restauração de foco e fechamento por Escape.
- Ajustes de contraste nos temas claro/escuro, em ícones, indicadores e botões.
- Configuração ESLint explícita, fontes Inter e Manrope empacotadas localmente
  (licenças SIL OFL incluídas) e testes automatizados sem novos pacotes.
- O serviço de contas revalida a sessão antes de autorizar criar ou revogar
  usuários, sem confiar apenas no perfil informado pela sessão recebida.

## Testes reproduzíveis

```powershell
npm ci
npx tsc --noEmit
npm run lint
npm test
npm run build
$env:VERCEL = "1"
npm run start
```

Em outro terminal, com o servidor de produção ativo:

```powershell
node --test tests/production-smoke.test.mjs
```

Os testes de domínio requerem Node.js 22.15 ou superior (recomendado Node 24).
As massas de teste são isoladas em memória e não são dados iniciais do sistema.

| Verificação | Resultado |
| --- | --- |
| TypeScript | Sem erros |
| ESLint | Sem avisos ou erros de regras; aviso de depreciação do comando next lint |
| Testes de domínio | 5 testes automatizados |
| Build otimizado | Compilação das páginas e APIs |
| Simulação VERCEL=1 | API health informa modo serverless e escrita desativada |
| Rotas de produção | 8 páginas com HTTP 200 |
| Exportação/importação de planilhas | Geral e contas testadas em memória |
| Permissões de domínio e API | Usuário padrão negado nas operações administrativas testadas |
| Arquivos locais | Planilhas locais inalteradas no teste serverless |

## Pendências explícitas do Passo 11

A revisão estática das classes responsivas foi realizada. A automação de
navegador não conseguiu acessar a janela de teste com segurança, portanto
não há evidência de inspeção visual completa nas oito rotas, nos dois temas,
em 320, 768, 1280 e 1920 px. O Passo 11 permanece aberto.

- Confirmar em dispositivo ou emulador os modais, menu inferior, tabelas,
  notificações, gráficos e campos de todas as telas nos tamanhos previstos.
- Confirmar os fluxos admin/user na interface, incluindo a ocultação dos
  controles administrativos e o sino depois das mutações de estoque.

### Limite de segurança da arquitetura atual

O perfil é simulado localmente e a sessão e as contas ficam no navegador.
As APIs Excel usam o perfil declarado na requisição; as rotas de
sincronização local não possuem autenticação de servidor. Isso não é RBAC
seguro contra chamadas forjadas nem autenticação de produção multiusuário.
A conta padrão é pública no código e as planilhas de contas contêm senhas.
Não usar senhas reais/reutilizadas ou dados confidenciais nesta demonstração.
A adoção de autenticação com sessão verificada no servidor, hashes de
senhas e armazenamento isolado por usuário é uma evolução de arquitetura
separada, não executada nesta etapa.

## Checklist técnico Vercel

- Build Next.js sem dependência de download remoto de fontes.
- Instalação por lockfile e runtime Node.js compatível com Next.js.
- `database/` ignorada pelo Git; não versionar planilhas reais.
- Importação e exportação geradas em memória no modo serverless.
- Deploy real não executado; configurar o repositório como projeto Next.js
  na Vercel, usando `npm ci` e `npm run build`.
- Realizar a inspeção visual pendente e tratar os limites de autenticação
  antes de apresentar o sistema como seguro para uso com dados reais.
