# BH-RPP R5 — Host pré-autenticado, contrato de execução local

**Status:** `OFFLINE_PREAUTH_BOUNDARY_ONLY`. Este incremento é uma fronteira negativa; não constitui mediador real, autorização nem transporte HTTPS.

## Integridade e preservação

Base proposta: `aa5f78a00b8bca4224f7d4e6bbdf0b7e2d8fedfd`, branch `qualify/bh-rpp-wire-r4-native`.
Arquivos adicionados, sem modificar `zenodo-sandbox-mediator.js`, `zenodo-wire-adapter.js`, CLI ou workflow:

- `tools/bh-research-publisher/zenodo-preauth-host-boundary.js`
- `tests/accelerator/bh-research-publisher-zenodo-preauth-host-boundary.test.js`
- Este documento.

## Contrato da interface

`createPreauthZenodoHostBoundary(intent)` aceita exclusivamente a intenção sintética `bh.rpp.zenodo.preauth-intent.v1`, `mode=OFFLINE_NO_CREDENTIALS`, origem exata `https://sandbox.zenodo.org`, handle offline, conta numérica, manifesto SHA-256, janela UTC canônica até 1 hora, operações permitidas e depósitos explicitamente delimitados. Não aceita token, host, callback nem URL arbitrária.

`boundary.read({operation, grantHandle, accountId, manifestSha256, requestId, depositId?})` verifica o formato e o vínculo da intenção, escopo da operação/depósito e janela temporal. Mesmo quando tudo corresponde, **sempre** devolve `status=BLOCKED`, `reason=BLOCKED_NO_AUTHENTICATED_HOST`, `networkRequests=0` e `remoteEffects=0`. Métodos HTTP, URLs, segredos, cabeçalhos e funções de transporte fornecidos pelo usuário são recusados.

`boundary.describe()` apresenta capacidades limitadas, sem acesso externo. O módulo não importa clientes HTTP, não lê arquivos, não chama processos, não obtém credenciais e não expõe um ponto de extensão para transporte.

## Distinções de autoridade

- A **intenção** aqui é um objeto local de testes, não uma aprovação humana real.
- `grantHandle` é um identificador artificial e não serve como token ou autoridade.
- A API existente do mediador R4 é preservada sem mudanças.
- Este stub **não** comprova TLS, restrição física de egress, custódia de credenciais, vinculação autenticada de conta, transporte, durabilidade do replay, execução do orquestrador SDO ou operação Zenodo.
- O encaminhamento por um executor determinístico existente depende de inspeção e qualificação em etapa separada. Não criar um orquestrador paralelo.
- Nenhuma etapa deste incremento reserva DOI, altera ou publica depósito, executa push/merge nem muda os perfis protegidos.

## Testes

```sh
node --test tests/accelerator/bh-research-publisher-zenodo-preauth-host-boundary.test.js
```

Critérios de aceitação: controles negativos (métodos, campos de credenciais, URLs, adulteração, escopo, expiração, getters, concorrência e ausência de transporte) aprovados, identidades de fonte e SHA-256 registrados, sem regressão do R4. **Qualificação Node 24.18.0 e matriz Linux/Windows/macOS no novo SHA permanecem pendentes** até execução no repositório/CI autorizados.

## Futura qualificação — não incluída

1. Vincular consentimento humano, conta e manifesto a uma concessão opaca autenticada.
2. Implementar broker físico com segredo privado; testar impossibilidade de operações diferentes de GET mesmo se o token tiver permissões de escrita.
3. Realizar testes de TLS, egress, redirect, limites durante streaming, timeout, cancelamento, idempotência/replay e auditoria.
4. Obter autorização separada para GET autenticado em conta Zenodo Sandbox, sem transitar token pelo chat.
5. Verificar contrato de bytes e identidade real de depósito/arquivo; qualificar novo SHA nos três sistemas.

**Fechamento previsto:** `R5_OFFLINE_PREAUTH_BOUNDARY=PASS` apenas se suíte local passar; `R5_AUTHENTICATED_HOST=BLOCKED`, `BH_RPP_GLOBAL_GREEN=FALSE`.
