# BH-RPP R6B-P0 — pré-verificação do gerenciador de segredos Linux (v0.1)

**Escopo:** documental + implementação local apenas de detecção de pré-requisitos. **Não é** a integração autenticada final, não resolve segredos, não acessa uma conta Zenodo e não autoriza a primeira leitura real.

**Baseline:** commit `a31f9f4060257fca39590647513ee2635d31eb92`, branch `qualify/bh-rpp-read-host-r6a-native` — R6A `NATIVE_QUALIFIED_SCOPED` em Linux/Windows/macOS no run 48882688216. Esses resultados não podem ser herdados pela nova implementação.

## Por que esta fase é separada

O operador declarou que o token do Zenodo Sandbox já está armazenado no gerenciador de chaves da sessão Linux. Não sabemos ainda os **atributos não secretos** usados para identificar esse registro, nem se a API da sessão fornece o isolamento de processo exigido. A documentação do Secret Service define uma interface de sessão D-Bus; `libsecret`/`secret-tool` são clientes, não um mecanismo que automaticamente isola aplicações executadas com o mesmo usuário.

Este incremento não procura o item nem invoca `secret-tool lookup` ou `search`. Nunca executar `secret-tool lookup`, `printenv` ou ferramentas semelhantes para copiar o segredo a terminal, IA, Codex, chats ou CI.

## Uso local seguro

```sh
node tools/bh-research-publisher/linux-keyring-preflight.js --preflight
```

O programa inspeciona **somente metadados do host**: Linux, presença de executável em `/usr/bin/secret-tool` e existência de socket local da sessão em `/run/user/<UID>/bus`. Não interage com D-Bus, não lê itens, não abre o Keyring, não consulta o Zenodo, não obtém token e não identifica contas. Os valores do endereço da sessão D-Bus não são impressos.

Saída **sempre** `status=BLOCKED`, com razão:

- `BLOCKED_KEYRING_PREREQUISITES_UNVERIFIED` se falta um dos indícios locais;
- `BLOCKED_SECRET_LOOKUP_NOT_AUTHORIZED` se ambos os indícios foram observados;
- `BLOCKED_PLATFORM_NOT_LINUX` fora de Linux.

Mesmo no segundo caso, `credentialValid=UNVERIFIED`, `credentialLookup=NOT_EXECUTED`, `authenticatedAccount=false`, `secretReads=0`, `networkRequests=0`, `remoteEffects=0`.

## Futuros gates para host privado

1. Qualificar o componente de segregação física de credencial (não confiar em prompts de IA para impedir leitura). O fato de um token estar no Keyring não garante que outros processos do mesmo usuário não possam acessá-lo.
2. Identificar item com atributo **não secreto** e consentimento local do operador, sem imprimir segredo ou inventar nomes/IDs.
3. Vincular identificador de conta, manifesto SHA256, aprovação humana limitada por tempo, três operações GET, IDs de depósito e recibo de auditoria.
4. Aplicar egresso/TLS ao endereço EXATO `https://sandbox.zenodo.org`, sem URL/método livre, redirects ou retry descontrolado; limite de bytes durante download e cancelamento físico.
5. Confirmar identidade real do rascunho antes de `/files`; inspecionar os tipos devolvidos pelo Zenodo sem ampliar o parser antecipadamente.
6. Testar negações, armazenamento, bloqueios concorrentes e sem vazamento; qualificar Linux e as fronteiras de indisponibilidade de Windows/macOS em novo SHA.
7. Exigir **nova autorização específica** antes de ler qualquer segredo ou chamar a API. A R6B-P0 não concede essa autoridade.

## Evidência e conclusões

`R6B_P0=LOCAL_CAPABILITY_PROBE_ONLY`; `ZENODO_AUTHENTICATED_READ=NOT_EXECUTED`; `SDO_ORCHESTRATOR_INTEGRATION=NOT_QUALIFIED`; `BH_RPP_GLOBAL_GREEN=FALSE`.

Fontes: https://specifications.freedesktop.org/secret-service/latest/ ; https://gnome.pages.gitlab.gnome.org/libsecret/ ; https://developers.zenodo.org/ .
