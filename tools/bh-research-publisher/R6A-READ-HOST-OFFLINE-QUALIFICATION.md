# BH-RPP R6A — Modelo de fronteira para host autenticado (offline)

**Estado:** `PASS_OFFLINE_PROTOTYPE` somente após executar os testes no checkout alvo; não representa autorização real ou qualificação de transporte externo.

## Objetivo delimitado

Preparar a próxima fronteira do Zenodo Sandbox sem confundir uma simulação de autenticação com a prova de identidade de uma conta verdadeira. O módulo `zenodo-read-host-offline-harness.js` exercita uma concessão ligada a um identificador opaco de fixture, conta, manifesto SHA-256, operações, depósito e janela temporal, com credencial sintética guardada em um fechamento privado. A resposta permanece rotulada `OFFLINE_AUTHENTICATION_FIXTURE`, `authenticatedAccount:false`, `externalVerification:NOT_EXECUTED`, `networkRequests:0`, `remoteEffects:0` e `publicationAuthorityGranted:false`.

**A interface de execução não recebe métodos HTTP, URL, token, cabeçalhos, cliente, callback ou corpo.** Ela recebe somente `operation`, `grantHandle`, `accountId`, `manifestSha256`, `requestId` e `depositId` quando obrigatório. Somente três consultas estão representadas: `LIST_DEPOSITIONS`, `READ_DEPOSITION` e `LIST_FILES`. O caminho é montado internamente e sempre aponta para `https://sandbox.zenodo.org`.

Este protótipo **não importa HTTPS/fetch**, não lê credenciais do SO, não chama o Zenodo, não resolve identidade remota, não cria depósitos, não reserva DOI e não publica. Não o renomear para `authenticated host` nem exportá-lo como capacidade do produto.

## Proteções exercitadas

- Concessões de fixture de no máximo 60 minutos, lista densa e limitada de IDs, operações enumeradas, manifesto, titular e handle imutáveis.
- IDs de requisição consumidos uma única vez, até quatro leituras em curso no protótipo, bloqueio de leitura fora de escopo e de replay.
- Rejeição de objeto com getters, propriedades inesperadas, modo de produção, token no pedido, URI arbitrária e qualquer verbo de escrita.
- Resposta apenas 200 JSON, origem e URL final exatas, nenhum `Location`/redirect, teto 64 KiB aplicado ao iterar os chunks, timeout abortável de até 5 segundos, sem retry implícito.
- Separação entre prova sintética de detalhe e inventário de arquivos do mesmo depósito/mediador por `zenodo-wire-adapter.js` existente.
- Digest SHA-256 do corpo usado somente como testemunho de conteúdo sintético; não é recibo oficial nem autentica resposta.
- Corpo com credencial fictícia refletida, falhas HTTP e wire incompatível retornam código estático `BLOCKED`, sem copiar cabeçalhos/corpos brutos.

## Fontes documentais da API oficial

- https://developers.zenodo.org/#testing — Sandbox requer registro e token separados da produção.
- https://developers.zenodo.org/#authentication — `Authorization: Bearer` sob HTTPS.
- https://developers.zenodo.org/#scopes — permissões documentadas `deposit:write` e `deposit:actions`; **não presumir `deposit:read`**.
- https://developers.zenodo.org/#deposition-files — `GET /api/deposit/depositions/:id/files` como array de recursos; variações de exemplos de upload ainda não comprovam o wire de GET.

## Contrato de conclusão separado

Antes de qualquer leitura real, será preciso um host/broker físico independente deste fixture, com armazenamento de credenciais segregado e consentimento humano específico; autenticação da conta de Sandbox; transporte real com verificação TLS, controle de egress e redirects, limite de bytes durante I/O, timeout físico, relatório de custódia sem conteúdo privado, identidade de detalhe/inventário, respostas reais verificadas e matriz nativa em novo SHA. Atribuir PASS real a partir de simulação é proibido.

A qualificação do R5 em `11dc5a8212b3a9f0543a43d6e400d54e3741addd` permanece fechada; `main`, CI, runtime protegido, PRs e demais projetos não devem ser modificados por este pacote. A integração do RPP com o orquestrador determinístico SDO continua fora deste escopo.

```text
R6A_OFFLINE_HOST_PROTO=TESTABLE
R6A_REAL_HOST=NOT_IMPLEMENTED
R6A_AUTHENTICATED_READ=NOT_EXECUTED
R6A_NETWORK=ABSENT
R6A_SECRET_STORE=ABSENT
R6A_SDO_INTEGRATION=NOT_QUALIFIED
BH_RPP_GLOBAL_GREEN=FALSE
```
