# BH-ResearchPublisher — R2 local planning candidate

BH-RPP v1.1 / BH-SEP and BH-SDP v2.6. This standalone checkout tool is not included in the existing npm customer product.

Run from the repository checkout:

```sh
node tools/bh-research-publisher/bh-publish.js --manifest /path/to/publication.json
```

The command is read-only, offline, and reports PLAN_ONLY. It cannot reserve a DOI, publish, render PDF, access accounts, read tokens or perform network effects. No execution flag is accepted. A successful local plan does not verify Git identity, human scientific review, account consent, remote authority or any external publication.

The initial source manifest schema is validated by core.js. It names the work/version, environment, exclusive Zenodo API route, repository slug and source commit, resource type, license, author names and checksummed ORCIDs, a review reference and a list of files with relative paths, role, SHA-256 and number of exact `{{BH_DOI}}` slots. The manifest lives with its source files. For this initial boundary, paths are portable ASCII, source text is bounded UTF-8 Markdown/text/CFF/JSON, both PT-BR and EN must exist and each listed file declares one or more DOI slots. No arbitrary PDF editing is supported. Metadata completeness, actual scientific review, rendering, authorization, durable remote reconciliation and account integration remain mandatory subsequent work.

The pure text derivation helper is exercised using a synthetic DOI string only. It preserves other source bytes, emits final hashes and does not write files or claim reservation. The local reader rejects links and checks file identity; this is not a qualified hostile-concurrency sandbox or a production authorization gate.

## Português

Candidato local da R2, somente leitura e offline. O comando acima valida estrutura, hashes, presença das duas línguas e marcadores DOI. O resultado PLAN_ONLY não autoriza efeitos externos. A derivação textual é testada com DOI sintético, sem modificar fontes. PDF, metadados completos, autorização vinculada, recuperação durável, contas e publicação real permanecem pendentes. Nenhuma credencial deve constar no manifesto. O programa não integra o pacote comercial atual.

## Offline reservation recovery model / Modelo offline de recuperação

`reservation-model.js` models intent, draft binding, reservation intent and DOI binding against exclusively synthetic observations. It deliberately blocks ambiguous retries, unowned drafts, mismatched identities and production inputs. Proposed states are not persisted by this module; the JSON round-trip regression test is not durable journal qualification. No real remote identity, reservation, authorization, sandbox or recovery claim follows. A trusted durable journal, mediated adapters, concurrency control and physical account readback remain mandatory.

O modelo não executa efeitos nem persiste o journal. A retomada simulada é distinta da recuperação física; credenciais, adaptadores e qualificação externa permanecem pendentes.

## Local synthetic journal / Journal sintético local

`synthetic-journal.js` persists proposed synthetic transitions in a bounded append-only JSONL file, with exclusive local lock, file fsync, hash chaining, replay validation and readback. Corrupt/partial history or a stale lock blocks further writes; no automatic lock clearing. The directory must be trusted and private. Hashes provide consistency, not authenticity. File fsync does not establish directory durability across power loss; production concurrency, authorization, trusted storage and native durability remain unqualified. This module has no remote effects and is not wired into the read-only CLI.

O journal local é experimental: testa reabertura, integridade e recusa de ambiguidades sem efeitos externos. Não comprova recuperação real no Zenodo nem durabilidade em falha de energia.

## Platform response model / Modelo de respostas externas

`platform-response-model.js` contains offline fixture validators for GitHub ref identity, Zenodo draft/reservation identity, DataCite findable state and creator ORCID, and ORCID self-related DOI visibility. Documentation references: https://developers.zenodo.org/ ; https://support.datacite.org/docs/api-get-doi ; https://info.orcid.org/documentation/api-tutorials/api-tutorial-read-data-on-a-record/ . The Zenodo test prefix is a deliberately narrow sandbox fixture assumption, not a qualified production DOI policy. The ORCID account envelope is synthetic, not a claim about the wire format. No validator authenticates the response or proves actual transport, file delivery, metadata equivalence, consent or publication. All successes are MATCH_IN_MODEL, never external PASS. A missing record is pending, not evidence of safe recreation.

Os validadores não acessam a rede. Ainda são necessários adaptadores mediados, qualificação de credenciais, verificação física de arquivos/metadados e ensaio sandbox.

## Operator-only Zenodo Sandbox access probe

`zenodo-sandbox-probe.js` is a separate host-side candidate, not wired into the planning CLI. It performs one authenticated GET of the first deposition-list page at the fixed HTTPS sandbox endpoint, refuses redirects, bounds response and time, and emits only redacted access evidence. It cannot create, reserve, update or publish. API reference: https://developers.zenodo.org/ (deposition List; Bearer header). Use a dedicated sandbox token with minimum necessary permissions, never a production token, only from a trusted operator-controlled host after qualification. Token is passed through stdin, never a command argument, repository file or chat. No token storage is implemented. This is not a qualified protected-runtime broker or account-identity proof; native transport and credential mediation must still be qualified. Do not run it under an autonomous agent or a debug/instrumented Node process. The unit tests use synthetic HTTP callbacks only.

Português: a sondagem de acesso é somente leitura, restrita ao Sandbox; não prova identidade da conta, escopo de credencial, reserva, publicação ou contenção protegida. Não inserir tokens em chat, Git ou logs.
