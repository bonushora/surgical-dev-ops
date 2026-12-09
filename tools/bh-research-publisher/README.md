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
