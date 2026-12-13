# BH-ResearchPublisher — local planning and rehearsal

BH-RPP v1.1 / BH-SEP and BH-SDP v2.6. This standalone checkout tool is not included in the existing npm customer product.

Run from the repository checkout:

```sh
node tools/bh-research-publisher/bh-publish.js --manifest /path/to/publication.json
```

The default command reads the manifest and its source files offline and reports `PLAN_ONLY`. Repository identity, human scientific review, account consent, authority and publication each require separate evidence.

The v1 source manifest names the work/version, environment, exclusive Zenodo API route, repository slug and source commit, resource type, license, authors and checksummed ORCIDs, a review reference and files with relative paths, roles, SHA-256 and exact `{{BH_DOI}}` slots. The manifest lives with its source files. Both schemas use portable ASCII paths, bounded UTF-8 Markdown/text/CFF/JSON, PT-BR and EN sources and one or more DOI slots per declared file. PDF rendering and validation, scientific review, external authority, durable remote reconciliation and account integration remain separate requirements.

The pure text derivation helper is exercised using a synthetic DOI string only. It preserves other source bytes, emits final hashes and does not write files or claim reservation. The local reader rejects links and checks file identity; this is not a qualified hostile-concurrency sandbox or a production authorization gate.

## Português

Candidato local da R2, com planejamento offline e ensaio explícito. O comando acima valida estrutura, hashes, presença das duas línguas e marcadores DOI. O resultado `PLAN_ONLY` concede zero efeitos externos. PDF, equivalência científica, autoridade externa, recuperação remota e acesso às contas exigem provas próprias. A derivação textual produz hashes em memória a partir do DOI sintético. Mantenha credenciais fora dos arquivos de entrada.

## Manifesto e ensaio local

O planejamento aceita `bh.research.source_manifest.v1` e `bh.research.source_manifest.v2`. No esquema v2, `repository.ref` vincula a ref de origem. `metadata` contém título, resumo e palavras-chave em `pt-BR` e `en`, data ISO ou `null`, referência à revisão dos direitos, acesso e relações DOI. Cada autor inclui referência de confirmação do ORCID e afiliação confirmada ou `null`. Cada arquivo declara sua licença, hash e quantidade de campos DOI. O plano retorna esses dados aprovados conforme declarados e vincula os bytes exatos do manifesto.

O mesmo ponto de entrada gera um pedido de aprovação sintética e retoma o checkpoint local.

```sh
node tools/bh-research-publisher/bh-publish.js --simulation-request --manifest publication.json
node tools/bh-research-publisher/bh-publish.js --simulate --manifest publication.json --approval approval.json --journal PRIVATE_DIR --observe observation.json
```

O aprovador fornece o objeto `approvalRequest` com `expiresAt` em UTC no formato ISO canônico. O ensaio exige esquema v2, ambiente `sandbox`, aprovação vinculada ao manifesto, custo zero e um diretório existente, privado e confiável. O arquivo de observação usa o esquema `bh.rpp.synthetic-observation.v1` com `expectedPhase`, `kind`, `draftId` e `reservedDoi`. Para ausência, use `UNBOUND`, `ABSENT` e dois valores `null`. Consulte a fase e a próxima dependência no relatório antes de fornecer a próxima observação. Repita a última observação confirmada com a mesma aprovação para recuperar seu resultado. Preserve um lock retido para análise.

Os registros do ensaio incluem a fase esperada e o hash da aprovação dentro da cadeia C3. A cadeia legada e a cadeia vinculada são aceitas somente nos respectivos modos. Manifesto alterado, aprovação expirada, rascunho divergente ou observação ambígua bloqueiam a transição. A revisão do diretório e das ACLs da plataforma continua sob responsabilidade de quem fornece o journal. O modo `--simulate` grava somente o checkpoint sintético local e reporta autoridade de publicação falsa.

Acrescente `--platform-fixture FILE` ao ensaio para consolidar as observações depois de vincular o DOI no modelo. O envelope `bh.rpp.synthetic-platform-fixture.v1` contém `github` com `repository` e `ref`, `zenodo`, `datacite` e uma lista `orcid`. A conta do rascunho é fixa no modelo local. A saída discrimina cada verificação e conserva `externalVerification=NOT_EXECUTED`. Um relatório de ensaio válido mantém `operationalStatus=BLOCKED` até existir evidência operacional.

## Fronteiras de integração

| Plataforma | Contrato de qualificação |
| --- | --- |
| GitHub | Vincular repositório, ref e commit. Antes de entrega autorizada, conferir workflows, webhooks, visibilidade e inventário real de arquivos. Reconciliar ref e bytes após efeito incerto. |
| Zenodo | Usar a rota API exclusiva para a versão com DOI nos arquivos. Vincular ambiente, titular, rascunho e leitura do DOI de versão reservado. Reconciliar o mesmo rascunho antes de repetir uma operação ambígua. |
| DataCite | Conferir DOI resolvendo para o registro esperado, estado findable, criadores, ORCID e relações aplicáveis. Tratar atraso como pendência. |
| ORCID | Com consentimento do titular, conferir o DOI de versão como `self` no registro esperado. Documentar a origem DataCite e eventual dependência de visibilidade. |

A qualificação começa com mediação de leitura em sandbox, vinculada a uma decisão humana e a uma conta e destino aprovados. O mediador precisa limitar métodos, egress, artefatos, expiração e escopo de credenciais. Credenciais e execução dos efeitos permanecem fora da interface local do ensaio. A evidência de cada efeito autorizado exige leitura de retorno e recibos verificados.

## Mediador local do Zenodo Sandbox

`zenodo-sandbox-mediator.js` expõe `createFixtureHost(config)` e `createMediator(approval, host, options)` para ensaios em memória. O host aceita fixtures de resposta, conta e SHA-256 do manifesto e gera uma credencial fictícia efêmera quando `credentialAvailable` está habilitado. A credencial permanece no host. O mediador aceita somente um host construído por esse módulo. A CLI conserva os modos existentes e a interface local oferece somente transporte simulado.

A aprovação sintética contém `mode: 'SYNTHETIC_ONLY'`, `origin: 'https://sandbox.zenodo.org'`, `accountId`, `manifestSha256`, `validFrom` e `expiresAt` em ISO canônico, `operations` e `depositIds`. A consulta `read({method, url, accountId, manifestSha256})` exige `GET`, URL canônica e o mesmo vínculo da aprovação. A janela de validade é conferida antes do transporte e antes da entrega dos dados.

| Caminho exato | Operação aprovada | Dados admitidos |
| --- | --- | --- |
| `/api/deposit/depositions` | `LIST_DEPOSITIONS` | Registros do titular cujos IDs estejam no conjunto aprovado |
| `/api/deposit/depositions/{id}` | `READ_DEPOSITION` | ID da URL, titular aprovado, estado e indicador de submissão |
| `/api/deposit/depositions/{id}/files` | `LIST_FILES` | Array de arquivos vinculado a uma leitura de detalhe do mesmo depósito no mesmo mediador |

A interface recusa query string, porta explícita, URL alternativa, redirecionamento, ID ambíguo e caminhos de efeitos. A resposta JSON em UTF-8 tem teto de 64 KiB e 100 itens por coleção. O timeout padrão de 1 s tem teto configurável de 5 s e cancela a espera do transporte falso. O mediador descarta campos de autoridade, links e metadados brutos e devolve dados projetados ou um código fixo de bloqueio. Resultados válidos são `OBSERVED_IN_FIXTURE`, com `externalVerification=NOT_EXECUTED` e autoridade externa falsa.

O adaptador offline decodifica o JSON depois da validação do transporte simulado. Para ler o array de `/files`, faça primeiro um GET de detalhe autorizado para o mesmo ID, na mesma instância do mediador. A prova fica em memória e é invalidada quando uma nova leitura de detalhe começa. Cada arquivo projeta `id`, `filename`, `filesize` inteiro e `checksum` no formato MD5 modelado. O adaptador acrescenta `filesizeEncoding` e deriva `depositId` e `owner` da prova sintética, com `provenance=SYNTHETIC_HOST_BINDING_NOT_OFFICIAL_READBACK`. Tamanhos em string e formatos de checksum fora do modelo ficam bloqueados.

O envelope anterior de `/files` continua disponível para fixtures com `provenance=SYNTHETIC_ENVELOPE_ONLY`. Ele fornece uma observação sintética e é incapaz de emitir a prova de detalhe exigida para o array.

Para uma integração futura, o host deverá autenticar a decisão humana, resolver uma concessão opaca por conta e manifesto e aplicar o mesmo escopo em cada requisição. A qualificação deverá provar TLS, egress restrito, recusa de redirecionamentos, limite de bytes durante o recebimento, cancelamento de I/O e o vínculo autenticado entre detalhe e lista. O formato e os tipos observados na API real permanecem pendentes de comprovação. A criação de credenciais e o acesso autenticado dependem de uma autorização e qualificação próprias.

## Offline reservation recovery model / Modelo offline de recuperação

`reservation-model.js` models intent, draft binding, reservation intent and DOI binding against exclusively synthetic observations. It deliberately blocks ambiguous retries, unowned drafts, mismatched identities and production inputs. Proposed states are not persisted by this module; the JSON round-trip regression test is not durable journal qualification. No real remote identity, reservation, authorization, sandbox or recovery claim follows. A trusted durable journal, mediated adapters, concurrency control and physical account readback remain mandatory.

O modelo não executa efeitos nem persiste o journal. A retomada simulada é distinta da recuperação física; credenciais, adaptadores e qualificação externa permanecem pendentes.

## Local synthetic journal / Journal sintético local

`synthetic-journal.js` persists proposed synthetic transitions in a bounded append-only JSONL file, with exclusive local lock, file fsync, hash chaining, replay validation and readback. Corrupt or partial history and stale locks block further writes. The operator reviews retained locks and supplies a trusted, private directory. Hashes check consistency. Production concurrency, authenticated authority, trusted storage and directory durability across power loss require separate qualification.

O journal local é experimental: testa reabertura, integridade e recusa de ambiguidades sem efeitos externos. Não comprova recuperação real no Zenodo nem durabilidade em falha de energia.

Each append also syncs and verifies a separate `.witness` file containing the sequence and hash of each record. A missing or divergent counterpart leaves the lock in place, including when a journal has lost whole records at the end. Existing journals created before this change require operator review because they have no witness. The check assumes at least one file survives intact. On POSIX, the physical directory must belong to the effective user and deny all group and other permission bits. The caller remains responsible for the directory's trust and platform ACLs.

Cada acréscimo sincroniza e verifica também o arquivo `.witness`, que registra a sequência e o hash de cada registro. A falta ou divergência de um dos arquivos mantém o bloqueio, inclusive quando se perdem registros finais inteiros. Journals anteriores a esta alteração exigem revisão do operador por falta do testemunho. A verificação pressupõe a preservação de pelo menos um dos arquivos. Em POSIX, o diretório físico deve pertencer ao usuário efetivo e impedir acesso pelos bits de grupo e demais usuários. A confiança no diretório e as ACLs da plataforma permanecem sob responsabilidade de quem o fornece.

## Platform response model / Modelo de respostas externas

`platform-response-model.js` contains offline fixture validators for GitHub ref identity, Zenodo draft/reservation identity, DataCite findable state and creator ORCID, and ORCID self-related DOI visibility. Documentation references: https://developers.zenodo.org/ ; https://support.datacite.org/docs/api-get-doi ; https://info.orcid.org/documentation/api-tutorials/api-tutorial-read-data-on-a-record/ . The Zenodo test prefix is a deliberately narrow sandbox fixture assumption, not a qualified production DOI policy. The ORCID account envelope is synthetic, not a claim about the wire format. No validator authenticates the response or proves actual transport, file delivery, metadata equivalence, consent or publication. All successes are MATCH_IN_MODEL, never external PASS. A missing record is pending, not evidence of safe recreation.

Os validadores não acessam a rede. Ainda são necessários adaptadores mediados, qualificação de credenciais, verificação física de arquivos/metadados e ensaio sandbox.

### Publisher CLI • offline DOI pair integration

On this branch, every `--simulate` invocation verifies the protected v2.4 profile before opening a journal. The report includes the profile identity and digest. This local check grants no authority. Planning and approval requests do not perform the simulation.

For the single-author FP16 case, declare one entry such as `{"type":"IsVersionOf","doi":"10.5072/zenodo.16"}` in the approved source manifest's `metadata.relations`. This selects the pair model. Once the journal binds the version reservation, supply `--platform-fixture` with schema `bh.rpp.synthetic-platform-fixture.v2`. Keep the v1 fields, use `datacite` for the version and add `concept` for the concept DataCite record. See pairFixture in the operational tests. Manifests without this relation retain the v1 single-DOI check. That check provides no pair evidence.

The version comes from the journal and must match the draft reservation. The concept comes from the source covered by the approval. Both DataCite records must agree with the reciprocal links and the ORCID summaries in the same group. A missing observation represented by null (or an empty account list) stays pending. Contradictions block the check. A local checkpoint can already exist when observations are evaluated. A retry must keep the same reservation. MATCH_IN_MODEL describes synthetic inputs only. No transport, credential, publication, or live verification is enabled. The prior C4 dossier describes commit 0273b51f only.

### C2/C3 • Synthetic host decision

The CLI uses runWithHost for simulations. Only a complete platform match including a v2 pair can launch the single-use offline child in accelerator/adapters/bh-rpp-host-process.js. The child runs the existing adapter in accelerator/adapters/bh-rpp-synthetic-host.js. The synchronous run API retains its previous reporting scope. No additional CLI option or real transport is available.

The session consumes its first attempt, including a refusal. A serialized request must match all twelve expected fields. The earlier of the synthetic approval deadline and a one-minute limit applies. The host checks the v2.4 profile again before dispatch to the existing R6A fixture. A successful receipt records one observed fixture call, binding and policy digests, and no external verification. The receipt omits the session identifier, response body and fixture handle.

This test uses a fabricated response for sandbox account 1. The policy is local to the source tree. Digests correlate data within the simulation and provide no independent attestation. A fresh CLI process creates a fresh synthetic session. There is no durable cross-process read limit. The agent gateway, an externally administered policy and a real provider remain outside this path. C4 operational review and C5/C6 remain pending.

The parent sends the synthetic reservation identifiers, approval deadline, manifest and approval digests and a fresh correlation value through stdin. It checks the child PID, request digest, fixed receipt shape, profile and policy digests, and deadline. The first child attempt ends the decision. A missing adapter, invalid output, process failure or timeout blocks the simulation without fallback. A reservation already recorded in the journal is retained for reconciliation.

Process separation does not establish an OS sandbox or an independent policy administrator. The child runs as the same user and shares the checkout. The receipt contains a correlation digest, not a signature. The parent does not independently observe the fixture internals. No operational authority, durable consumption across launches, authenticated request or independent C4 review is claimed.

### Linux • external policy and persistent attempt record

The opt-in `--simulate-once` path accepts the same named parameters as `--simulate` and requires the v2 pair fixture and a bound reservation observation. The historical simulation remains independent. Neither path enables external requests. `--host-readiness` reads metadata without creating files, consuming an attempt or granting authority. A missing policy, unavailable state directory or mismatched identity blocks this path. A readiness result cannot reserve a slot.

The Linux adapter expects a pre-existing administrator-owned regular policy file at `/etc/bonushora/bh-rpp/read-once.json`. Ancestors must be owned by root without group or other write permissions. The separate existing directory `/var/lib/bonushora/bh-rpp` must be private to the non-root host user with mode 0700. No location override, automatic installation or reset is provided. The policy uses one compact JSON line terminated by LF with fields ordered as in parsePolicy. Scope is fixed to a fictional account, one synthetic deposit, the approved manifest and approval file hashes, v2.4 profile and a window of at most one hour. The earlier approval expiry applies. External egress is always false.

After the complete pair matches, the adapter exclusively creates a permanent marker for the contract, synchronizes file and directory via the existing durability adapter, then rechecks policy before the offline child. A competing attempt, existing partial marker or uncertain write blocks the call. Preserve the marker on failure. Before this point the journal may already contain the reservation. Reconcile uncertain outcomes separately. Changing approval, deposit or expiry does not reset the contract.

Tests use temporary files and independent processes. The integration test models administrator ownership. No external administrator, operational consent or protected service identity has been attested. The marker assumes trusted state storage and cannot resist deletion or rollback by its owner. The guarantee covers concurrent and later invocations of this guarded path while state is retained. It does not establish power-loss durability, general exactly-once effects or a system-wide read limit. C2/C3 operational, C4, C5 and C6 remain open.

### Linux • separate custody of an offline attempt

The opt-in `--simulate-custodied` path uses the same arguments as the v2 pair simulation. Its client checks the administrator-owned policy and the protected profile. Only a matched pair can request consumption through the local socket. A decision is required before the existing synthetic child can run. The older `--simulate-once` checks ownership by its own user, so it cannot claim this service's private state directory from the Publisher identity. The prior `--host-readiness` check applies only to that earlier layout.

The unit templates in custody/ are inactive by default. They describe a root-owned socket at /run/bh-rpp-custody.sock restricted to the bh-rpp-publisher group. Each accepted connection receives a fresh bh-rpp-custody process. The kernel supplies the connecting UID. The service requires a different non-root caller matching hostUid in the offline policy. The state directory must already exist, belong to the service UID and have mode 0700. Never repurpose or clear an existing consumption record. Deployment requires a separately administered read-only installation under /opt/bonushora/bh-rpp, including a trusted bin/node, and independent review. No installer or permanent configuration change is part of this branch.

The service verifies the binding against the same policy and flushes the existing contract marker before replying. If the reply is lost, the Publisher reports CUSTODY_UNCONFIRMED and stops. Reconcile the recorded state with its custodian. A later invocation must respect an existing marker even after the service restarts. A missing reply does not establish whether a claim occurred. No reset or fallback is provided.

The disposable Linux tests use real UIDs, local sockets and a fresh service worker per connection. A test listener substitutes for systemd activation. The tests cover ordinary delivery and deliberate loss of the response. They do not establish a live systemd installation, independent human administration, protection against a privileged rollback, cryptographic attestation, or authority to use Zenodo. This service only consumes a synthetic attempt. It never processes credentials or publishes content.
