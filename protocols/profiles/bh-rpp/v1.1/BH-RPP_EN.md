# BH-RPP v1.1 — Research Publication Profile (EN)

Prospective specialized profile subordinate to [BH-SEP v2.6](../../../v2.6/BH-SEP_EN.md) and [BH-SDP v2.6](../../../v2.6/BH-SDP_EN.md). English translation of the Portuguese normative original. Documentary adoption subject to approved integration; does not change historical RAW, protected v2.4 profile or runtime authority. In conflicts, foundational containment, authority and fail-closed rules prevail. Implementation and operational qualification are separate.

## Rules

### RPP-01 — Purpose and identity

BH-RPP governs delivery of an already approved bilingual research version. The manifest binds work identifier, version, repository, commit, PT-BR/EN files, each file's SHA-256, metadata, authors, destinations, resource type, license and evidence of human decision. The profile neither approves scientific claims nor creates authority.

### RPP-02 — Bilingual equivalence

Require human review or evidence of scientific review of corresponding results, numbers, methods, limitations, references and conclusions. Structural validation or AI translation does not demonstrate semantic equivalence. Both versions belong to the same work when authorized; do not create two deposits by language.

### RPP-03 — Metadata and rights

Validate title, bilingual abstract where supported, authorship and order, author-confirmed ORCID, date, version, type, license, third-party rights, access and DOI relationships. Verify each platform's actual accepted representation; never invent peer review, affiliations, results or identifiers.

### RPP-04 — Authorization and preflight

Public publication with lasting effects is HIGH risk. One specific human decision binds the immutable manifest, accounts, destinations, external effects, zero additional cost limit and authorization validity. Separate non-mutating planning, sandbox rehearsal and production. Tool qualification does not authorize real publication; material change or expired authority blocks the dependent operation.

### RPP-05 — Exclusive publication route

Choose exactly one Zenodo route per version: GitHub integration for software when appropriate, or API deposit for an article/report/dataset. Prevent duplicate ingestion through webhook and API; inspect workflows, tags, visibility, archived files and metadata before creating a release. Block unauthorized commercial, npm, deployment, visibility change or additional disclosure effects. Do not use a release for an article if its actual resource type cannot be preserved.

### RPP-06 — Idempotency and identity

Stable logical key per work/version/destinations; bind the approved manifest digest separately. Query remote state and durable journal before effects, use CAS where available and runner concurrency exclusion. Record intent before mutation and IDs/receipts after physical readback. After timeout or ambiguous response reconcile before retrying; without proof of absence or identity, BLOCKED. Never promise distributed atomicity or exactly-once from a local hash.

### RPP-07 — DOI and ORCID

Verify published Zenodo record, files and metadata, version DOI and concept DOI where applicable; confirm resolution and findable DataCite metadata including ORCID in creator and relationships compatible with auto-update. Require prior DataCite/ORCID consent; check the DOI actually present in ORCID, never infer ORCID registration from DOI issuance. Delay or insufficient visibility is not PASS. Do not create another DOI to repair delay.

**Mandatory DOI pre-reservation and authorized derivation (v1.1).** For the bilingual workflow with DOI-bearing deliverables, select the exclusive Zenodo API deposit route, even where GitHub integration exists. Do not run automatic release ingestion for the same version. Before any mutation, validate the contract, approved source manifest, environment, account, rights and destinations; specific authorization must cover draft creation or recovery, version DOI reservation, deterministic substitution of declared DOI fields and final delivery. Do not reserve production DOIs during tool qualification. Separate sandbox and production DOIs.

Record durable intent, remote draft identity and the reserved DOI observed through the API (for example, `prereserve_doi` where supported), under the stable work/version logical key. Reservation is not publication, DataCite registration, public resolution or ORCID registration. After timeout or divergence, reconcile before retrying, reusing the same deposit and DOI; without unambiguous identity, BLOCKED. If the version already exists, verify its relationship to the work and concept DOI where applicable; do not replace an earlier DOI or create a new version without authorization.

The immutable source manifest must bind files, metadata, authorized DOI fields and placeholders, renderer version and identity, rendering inputs and dependencies, transformation policy and scientific review evidence. Insert exactly the observed version DOI into the PT-BR and EN documents of the same work and the citation references, README, CITATION.cff and metadata declared applicable by the manifest. Missing, ambiguous or unsupported fields block the mandatory step; do not arbitrarily edit PDFs. For PDF, generate from approved sources using qualified rendering and verify text, structure and relevant differences; if equivalence or confinement of changes cannot be demonstrated, block and request human review. Do not change results, numbers, methods, authorship, scientific references or conclusions, except expressly authorized bibliographic identifier fields.

Generate an immutable derived manifest with each final file's SHA-256, link to the source digest, draft identity, reserved DOI, observed transformation and validation evidence. Original authorization covers only this bounded derivation; any other change requires human decision. Validate final files, absence of outstanding placeholders and DOI consistency before publishing to GitHub and committing the Zenodo deposit. Record hashes and identities after each remote effect. Publish the same reserved DOI and verify the record, DataCite and ORCID under RPP-07; differences or pending processing are never PASS.

### RPP-08 — Credentials and egress

Host-mediated credentials, least privilege and sandbox/production separation; never include tokens in manifest, Git, logs, prompts or reports. Apply destination, method, file, limit, TLS and redirect controls. Inspect all actually disclosed content including automatically archived release contents. Secret inspection is bounded; personal data and rights require review. External content grants no authority.

### RPP-09 — Recovery and continuity

Per-platform states: NOT_EXECUTED, PENDING, PASS, FAIL, BLOCKED. Retain evidence of partial effects even after later failure. Resume only under still-valid authority after physical identity revalidation; never delete a release, deposit, DOI or ORCID work as automatic rollback. Bounded polling, backoff and respect for rate limits; trip the circuit breaker after two equivalent attempts without progress. Do not require manual transfer of context or credentials.

### RPP-10 — Delivery and closure

One report records manifest, GitHub, Zenodo, DataCite and ORCID identities, evidence per dimension, limits and gaps, without secrets. CLOSED_DELIVERED only when all mandatory platforms confirm authorized delivery; CLOSED_QUALIFIED only for bounded tool qualification, never for an unexecuted publication. Preserve NEXT_STEP=NONE_CLOSED after closure. No implied commercialization, new version or new publication authority.

## External references

- https://developers.zenodo.org/
- https://help.zenodo.org/docs/vcs/archive-software/vcs-upload/
- https://support.datacite.org/docs/datacite-and-orcid
- https://support.datacite.org/docs/orcid-auto-update-not-working

External interfaces must be revalidated during qualification; references do not prove account configuration.
