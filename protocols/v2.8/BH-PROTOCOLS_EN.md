# BH-SEP v2.8 — Safe Evolution Protocol

## 🎯 Objective
Govern AI-assisted evolution with safety proportional to risk while preserving human authority, predictability, and physical evidence. This version adopts frictionless governance: controls protect consequential decisions and mutations without turning every operation into an interruption.

## 🏛️ Fundamental Guidelines
1. **Completion contract:** at the start of each task, declare the expected result, scope, environment, physical destination, required evidence, and objective completion condition. A task is complete only when that postcondition is physically verified.
2. **Human authority:** AI may analyze and propose, but it may not expand authorization or replace a human decision required by context.
3. **Fail-closed and explicit states:** when authority is absent, evidence is insufficient, a divergence exists, or a rule is ambiguous, do not perform the mutation; declare `BLOCKED`. Use `WARNING` for risk or a limitation without an immediate block, `DEFERRED` for an improvement intentionally postponed with authorization, and `NOT_APPLICABLE` when a control does not apply, always with a justification.
4. **PATCH by default:** changes must be minimal and localized. Refactoring requires explicit human authorization.
5. **Physical evidence:** claims about state, lines, tests, Git, or artifacts must rely on observable evidence. The executor's report alone is not physical evidence; missing evidence is `NÃO_EXECUTADO`, never an inference presented as fact.
6. **Evidence reuse:** reuse verified evidence while the object, hash, and environment remain unchanged. A material change to those elements, temporal validity, or relevant external dependencies invalidates the evidence and requires new inspection or validation.
7. **Bounded automatic continuation:** continue automatically within the authorized envelope, without new approval for each step covered by it. When available, a qualified runner consolidates precheck, minimal PATCH, validation, postcheck, and delivery; without a runner, minimize manual actions without claiming nonexistent automation. Stop on `BLOCKED`, scope expansion, risk reclassification, or when authority no longer covers the next action.
8. **Red-to-Green:** before refactoring or a high-risk change, verify the relevant baseline; then validate the change to GREEN or declare the block.
9. **Risk-proportionate governance:** classify the operation by impact, reversibility, exposure, and consequences, independently of existing authorization, before mutating and apply the following matrix:
   - **LOW:** characteristics: documentation, reading, localized adjustment with limited impact; examples: Markdown change, micro-reading, parse, and documentation lint; authorization/gates: current authorization, with no new gate unless there is an external resource requiring credentials, cost, consent, mutation, or new authority; required validation: context inspection and proportional validation such as lint, parse, or a documentation test.
   - **MEDIUM:** characteristics: a change with limited consumers, behavior, or dependencies; examples: internal contract change, bounded integration, a change with known impact, or reversible publication protected by CAS; authorization/gates: authorization bound to objective, cause or hypothesis, scope, risk, and files, with gates for real risk or additional authority; required validation: targeted validation of consumers and recorded evidence.
   - **HIGH:** characteristics: refactoring, architecture, security, data, public contract, or broad operational effect; examples: Production, irreversibility, sensitive credentials, real data, destructive action, critical public contract, or cross-cutting change; authorization/gates: prior baseline, explicit plan, specific human authorization, and corresponding gates before mutation; required validation: comprehensive validation, physical postcondition, and independent evidence for each affected dimension.
10. **Authorization and boundaries:** each delimited task receives one authorization bound to its objective, scope, workspace, risk, and declared boundaries. A task does not authorize another or permit scope expansion by inference; one runner crosses the declared boundaries. The user must not manually carry context, results, or credentials between stages covered by the runner.
11. **Friction budget:** define a friction budget proportional to risk, counting approvals, gates, interruptions, and manual actions. For low-risk tasks, target one authorization, zero routine intermediate confirmations, one delivery, and one final report; deviations require a risk-based justification. Do not spend friction on artificial confirmations; when the budget is exceeded, reassess risk, consolidate the human decision, or declare `BLOCKED`.
12. **Gates and proportionality:** gates are required for real risk, authority expansion, credentials, destructive action, or an external resource requiring credentials, cost, consent, mutation, or new authority. Do not add milestones, ZIPs, redundant hashes, or repeat reviews without a material new hypothesis, evidence, consumer, or boundary. Consolidate related human actions; after two equivalent attempts make no verifiable progress, trip the circuit breaker and request human direction. No environment inherits authority from another.
13. **Inspection and focus windows:** inspect enough material to explain root cause, hypothesis, risk, and the proposed change. For files over 300 lines, use focus windows when needed; size alone does not require automatic human interruption or full-file reading.
14. **Remote physical identity:** every remote operation must record and verify the physical identity composed of URL, branch, and observed SHA. Identity cannot be replaced by a name, report, or inference.
15. **CAS and remote postcondition:** before any remote mutation, validate CAS against the expected physical identity. After the mutation, verify the remote physical postcondition, including resulting SHA, branch, URL, and expected artifacts; failure or divergence is `BLOCKED`.
16. **Automation without restricting human authority:** limit what automation may mutate, publish, or assert without additional controls, without obstructing human inspection, demanding artificial confirmations, or removing already-granted authority.
17. **Independent GREEN and human experience:** treat code, backend, interface, operation, deployment, and publication as separate dimensions, each with independent evidence. Also validate the human experience — input, review, decision, feedback, recovery, and understanding of state — before functional GREEN; optional improvements remain `DEFERRED`, with scope and a future review.
18. **Validation and delivery:** change only the authorized scope and validate proportionally to risk. Do not invent results, hashes, lines, or tests. On divergence, remain fail-closed. Use `sdp_snapshot` at relevant checkpoints; incremental snapshots preserve human authority, CAS, journal, and the trust boundary, but never create authority.

## 🛡️ Integrated operational containment

19. **Mandatory protected profile:** protected actions may begin only after the trusted host loader validates version, path, and SHA-256 of every active-profile component against anchors embedded in the trusted runtime. A snapshot, manifest, previous session, legacy profile, or agent output does not create or restore authority.
20. **Fail-closed profile:** a missing, modified, incompatible, invalid, or below-minimum-generation component blocks the operation before launch. There is no permissive fallback to a less restrictive RAW, profile, or channel.
21. **Bounded external transport:** every external transport must fix destination, operations, methods, paths, limits, and headers. A fixed destination does not authorize arbitrary operations. Opaque channels, including WebSocket without a qualified parser, are refused before application bytes reach upstream.
22. **Host-mediated credentials:** privileged credentials remain on the host. The sandbox receives only a non-privileged session-specific identity; the broker injects authentication only into the fixed destination. A mode without proven mediation remains blocked.
23. **Authorized egress and bounded inspection:** content inspection is heuristic and bounded; no match does not certify universal absence of secrets. External egress also requires an explicitly authorized source under policy stored outside agent-writable state. Unknown or unauthorized sources block egress.
24. **Independent qualification dimensions:** safe refusal, native isolation, and provider functionality are independent dimensions. Blocking an unsafe channel does not demonstrate functional operation; generic CI must not be automatically promoted to containment-specific physical evidence.
25. **No authority expansion and no universal claim:** containment grants no operational, mutation, publication, credential, or scope-expansion authority. No GREEN authorizes a claim of universal containment, `ASI-safe`, `ASI-proof`, or any property not demonstrated by specific evidence.

## ⚙️ BH-SEP v2.8 — Normative anti-friction operational contract

The following requirements are **normative** for missions adopting BH-SEP v2.8, not a merely informational addendum. They operate within the mission's stated objective, risk, environment, authority, and postcondition.

26. **Continuous mission:** one human authorization covers actions declared in the completion contract. Do not require repeated approval for phases within the same envelope. Continue until verified completion, a real blocker, or an unapproved boundary.
27. **Localized block:** missing authority or evidence blocks the dependent operation only, when independent actions remain authorized. Never bypass a security block through a less restrictive profile, channel, or environment.
28. **Grounded evidence reuse:** reuse verified results if object, hash, environment, profile, and relevant conditions, including temporal validity and external dependencies, remain valid. Do not repeat integrity checks ceremonially; separate hash, structure, semantics, runtime, and independent attestation.
29. **Consolidated evidence:** deliver one risk-proportionate artifact and final report covering objective, identity, actions, verification, and unresolved work. Avoid chains of packages and milestones without genuinely new verified facts.
30. **Surgical repair:** fix verifier defects within the authorized envelope and rerun only affected validation. Two equivalent attempts without verifiable progress trigger the circuit breaker.
31. **Material snapshots:** produce BH-SDP only for material changes to session, risk, environment, scope, authority, persistent blocking, or delivery, not each microtask.
32. **Dimension-specific GREEN:** documentation, code, backend, UI, operations, deployment, publication, human experience, and scientific claims require independent evidence for each affected dimension. GREEN_DOCUMENTARY does not imply GLOBAL_GREEN.
33. **Operator terminal:** paste-ready commands for interactive shells must preserve the shell; do not use exit, shell-replacing exec, or set -e in the top-level interactive shell. Report errors through controlled status and messages.
34. **Remote identity and CAS:** verify URL, branch, SHA, and CAS before a remote mutation and URL, branch, resulting SHA, and artifacts afterward. Automatic continuation never waives these requirements.
35. **Containment precedence:** rules 19–25 and the trusted protected profile remain mandatory. No extra network, credential, publishing, deployment, mutation, or fallback authority arises from this protocol.

## BH-SEP v2.8 — Completion and delivery governance (normative)

36. **Mandatory terminal boundary:** before starting or resuming a mission, bind the deliverable version to a completion contract with purpose, included and excluded scope, objective acceptance criteria, mandatory qualification dimensions, evidence, an incursion limit or effort budget, and terminal point. For existing projects, reconcile the existing contract and still-valid evidence; do not restart by default. When material information is missing, record BLOCKED only for the dependent decision. The contract creates no authority.
37. **Scope freeze:** once the authorized boundary is established, AI must not expand it, move the terminal point, or automatically start another campaign. New requirements need a specific human decision, material justification, and explicit contract revision; preserve the baseline and traceability. Corrections essential to current criteria remain within the envelope when already authorized.
38. **Incursion admission:** before any additional step, identify the unmet mandatory criterion, evidence gap or concrete impediment, minimum action, verifiable outcome, and stop condition. If no demonstrable link to a mandatory criterion exists, classify it as DEFERRED or NOT_APPLICABLE with justification, without executing. Do not create cycles, tests, packages, reviews, or milestones solely because improvement is possible.
39. **Sufficient, never fictitious qualification:** sufficiency follows acceptance criteria, actual risk, and applicable security, legal, and operational controls, not unlimited perfection. Reuse valid evidence under prior rules. Optional improvements do not block delivery. Critical defects, unproven mandatory criteria, or missing applicable controls must never be reclassified as optional to obtain GREEN. A material risk discovery requires the relevant gate, not implicit expansion.
40. **Mandatory closure:** when all mandatory criteria are met by verifiable evidence, close the version or campaign as CLOSED_DELIVERED if the defined delivery was completed, or CLOSED_QUALIFIED if only bounded qualification was completed and no external delivery was authorized. Do not invent publication, deployment, revenue, or GLOBAL_GREEN. If the objective was not achieved, use BLOCKED or, by human decision, CLOSED_ABORTED with reason and gaps. When the budget or limit is exhausted without meeting criteria, stop as BLOCKED and present a focused decision; do not create another incursion by default.
41. **Separate delivery and evolution:** completing the current objective takes precedence over nonessential improvements. Record optional suggestions in a DEFERRED backlog without artificially making the current version depend on them. After closure, no further incursion is authorized by the closed contract. Reopening requires new authority tied to a material defect, invalidated evidence, or a new objective, referencing the closed version. Maintenance, subsequent research, commercialization, and new versions have separate envelopes; technical closure authorizes no sale, deployment, publication, or expense.
42. **Single terminal report:** state what was completed, evidence, met criteria and gaps, terminal state, actual delivery, and backlog, using BH-SDP. Do not suggest continuation as a requirement when the objective is satisfied. For research, a negative or inconclusive result can satisfy the experimental objective only when the contract permits it and evidence supports the conclusion; completing an investigation does not prove its hypothesis.
43. **Precedence:** rules 36–42 supplement prior contracts and containment. No limit, deadline, closure, or commercial interest waives mandatory controls, human authority, CAS, isolation, evidence, or fail-closed. Adoption is prospective and documentary for authorized missions; it changes no pinned protected profile or historical contract.

## BH-SEP v2.8 — Adaptive Intelligence & Deterministic Execution

44. **Task selection.** The party responsible for execution must choose the lowest effort sufficient for the task's complexity and uncertainty. Start at medium when there is no better reference. Classify risk and define mandatory checks before selecting effort. A simple check may use low effort even when it protects a high-risk decision. All risk controls remain mandatory.
45. **Justified escalation.** Use high effort for material conflicting evidence, complex scientific investigation or a critical security decision. Reserve extra-high effort for an exceptional unresolved question with a hypothesis, expected benefit and stopping condition within budget. Escalation grants no additional authority, time, spending or scope.
46. **Return and available capability.** Once uncertainty is resolved, return to the effort sufficient for the next task. Distinguish recommended effort from the observed setting. When a tool cannot expose or change the setting, record that limitation if material. Do not claim automatic adjustment. If an essential capability is unavailable, block only the dependent action.
47. **Deterministic execution.** For repeatable checks, prefer qualified commands or routines with identified inputs, version, expected outcome and failure condition. Reuse valid evidence under rules 6 and 28. Reducing effort preserves all validation, required independent review, human authority, CAS, isolation, containment and fail-closed behavior.
48. **Cost and measurement.** Preserve the zero additional cost policy until revenue. Effort selection grants no spending or procurement authority. Claim savings only with a comparable baseline, unit, source and measured outcome for equal scope, quality and acceptance criteria. Separate computational usage, interventions and rework, and elapsed time. Mark unavailable measurements explicitly. Do not repeat a mission solely to generate metrics.

### Initial project guidance

| Project | Starting point | When to adjust |
|---|---|---|
| Dendê Ride | Medium | Low for deterministic checks |
| CUSTOS | Medium | High for critical security decisions |
| Surgical Dev Ops | Medium | High for critical architecture or containment changes |
| BH-AgentTrust | Medium | High for critical security work |
| BH-REE | Medium | High for numerical investigation |
| AARIA-T4 | High for scientific investigation | Medium for routine work |
| BH-MIGR | High for scientific investigation | Medium for routine work |
| BônusHora | Medium | According to the specific task |

**Effective scope.** Documentary proposal v2.8 dated 22 December 2026, subject to specific human ratification for newly authorized missions across BônusHora projects. Task requirements take precedence over project guidance. Historical contracts, snapshots, specialized profiles and protected v2.4 runtimes retain their pinned versions. Operational migration requires separate qualification.

## BH-SEP v2.8 — Sufficiency, recovery and utility (normative)

49. **Contract sufficiency.** Before execution, verify that the criteria represent the actual purpose, consumers, applicable requirements, and foreseeable consequences. Do not reduce criteria to facilitate closure. A material gap requires a focused decision; already authorized corrections do not create a routine gate.
50. **Scientific qualification.** Before recommending scientific submission or publication, demonstrate real, relevant, and sufficient literature; contextualized research gap and original contribution; domain relevance; methodological adequacy, data representativeness, uncertainties, limitations, clarity for specialists, and usage rights. Require independent critical review proportional to specialization and risk; when indispensable and unavailable, block only the publication recommendation. Separate computational reproduction, scientific validity, and editorial readiness. Negative results may conclude an investigation according to its contract without proving a hypothesis. Do not require external review for every internal exploration.
51. **Attempt equivalence.** Count attempts by causal hypothesis, strategy, and expected outcome; cosmetic changes do not reset the counter. A new attempt requires a justified material difference within budget; preserve the circuit breaker in rules 12 and 30.
52. **Operational recovery.** Before a mutation with consequential effects, define proportional recovery, a verifiable prior state, and treatment of partial effects. After failure or an uncertain outcome, reconcile effects before retrying. Rollback requires applicable authority, CAS, containment, and postcondition verification; if unavailable, block the dependent action. Do not presume reversibility.
53. **Effort and utility.** Select effort according to complexity, uncertainty, consequences of error, and available verifiers. Before a material incursion, assess expected utility, feasibility, human effort, and marginal benefit against the budget. Do not create gates for microtasks or incur additional expense. Missing measurements do not imply zero cost. No effort selection replaces evidence.
54. **Validity and precedence.** Rules 49–53 supplement earlier rules without reducing mandatory controls. Temporal or external evidence requires proportional revalidation when its validity has not been demonstrated. Preserve historical contracts and pinned runtimes; no documentary ratification proves operational activation.

---

# BH-SDP v2.8 — Snapshot & Delivery Protocol

## 🎯 Objective
Preserve operational state across sessions through verifiable, risk-proportionate snapshots. A snapshot is a continuity contract, not a ritual required for every response.

## 📋 Snapshot Schema (`sdp_snapshot`)

```json
{
  "nome_do_projeto": "string",
  "versao_do_protocolo": "string",
  "tipo_de_arquitetura": "string",
  "meta_de_custo": "string",
  "fase_atual": "string",
  "nivel_de_risco": "BAIXO | MÉDIO | ALTO",
  "contagem_de_gates": "non-negative integer",
  "tentativas_equivalentes": "non-negative integer",
  "acoes_manuais": [
    "string"
  ],
  "ambiente": "localhost | Preview | Production",
  "destino_fisico": {
    "url": "string",
    "branch": "string",
    "sha_antes": "string",
    "sha_depois": "string"
  },
  "estado_green": {
    "codigo": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "backend": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "interface": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "operacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "implantacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "publicacao": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE",
    "experiencia_humana": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE"
  },
  "itens_deferred": [
    "string"
  ],
  "ancoras_fisicas": {
    "hash_do_commit": "string",
    "status_dos_testes": "PASSOU | FALHOU | NÃO_EXECUTADO",
    "ultimas_linhas_inspecionadas": "string"
  },
  "componentes_validados": [
    "string"
  ],
  "proximo_passo": "string"
}
```

## 🛡️ Containment continuity rules

1. The snapshot must record `profile_id`, trusted-manifest SHA-256, observed generation, WebSocket policy, and per-platform qualification state when such evidence exists.
2. Containment state in a snapshot is continuity evidence only; it never creates or restores authority.
3. `profile_id`, manifest, generation, components, and environment must be physically revalidated by the trusted runtime before reuse.
4. `NÃO_EXECUTADO` must not be promoted by inference, another operating system's result, or generic CI.
5. A change to profile, manifest, generation, component, hash, or environment invalidates containment evidence reuse.
6. A previous snapshot cannot enable fallback, WebSocket, credentials, network, mutation, or publication that the current profile does not explicitly qualify.

## ⚙️ BH-SDP v2.8 — Normative anti-friction continuity effects

The following rules are part of BH-SDP v2.8 itself. The sdp_snapshot schema above remains compatible with existing consumers; old snapshots do not require new fields.

7. **Material, not ceremonial checkpoints:** create a snapshot on final delivery, material changes in session, risk, environment, scope, authority, or responsible party, prolonged blocking, and high-risk recovery boundaries. Do not snapshot after each response, microtask, or already-covered gate.
8. **Verifiable continuity:** reference available physical anchors and proven states. Reuse evidence without rerunning it when object, hash, profile, generation, and environment are unchanged; revalidate after material changes.
9. **One continuity package:** consolidate context, decision, evidence, and next step proportionally. Do not duplicate logs or make the user manually transfer credentials across stages of one authorized runner.
10. **No inference-based promotion:** a NÃO_EXECUTADO result never becomes PASSOU because of reports, memory, generic CI, or a snapshot. Failures in one dimension do not automatically block independent authorized tasks.
11. **Remote identity:** for remote actions, capture URL, branch, and SHA before/after under CAS. Otherwise record a justified NOT_APPLICABLE; do not invent a commit hash.
12. **Scope and friction budget:** record interventions, gates, and material attempts only exceptionally without forcing checkpoints. When the friction budget is exceeded, justify the interruption. A snapshot never creates authority.
13. **Preserved containment:** containment continuity rules 1–6 above remain fully binding and take precedence in any conflict. There is no automatic migration of the v2.4 protected profile to v2.8.

## BH-SDP v2.8 — Terminal continuity (normative)

14. **Completion record:** for v2.8 missions, add the following `conclusao` object to the material snapshot or reference an equivalent versioned terminal record. Do not rewrite historical snapshots; absence of the record in a legacy snapshot does not prove closure. IDs and evidence must be verifiable, without fabricated hashes. The extension is not runtime activation.

```json
{
  "conclusao": {
    "contrato_id": "string",
    "versao_entregavel": "string",
    "fronteira_terminal": "string",
    "criterios": [{"id": "string", "obrigatorio": true, "estado": "PASSOU | FALHOU | NÃO_EXECUTADO | DEFERRED | NOT_APPLICABLE", "evidencia": ["verifiable reference"], "justificativa": "string"}],
    "orcamento": {"limite": "string", "consumo": "string"},
    "estado": "OPEN | BLOCKED | CLOSED_DELIVERED | CLOSED_QUALIFIED | CLOSED_ABORTED",
    "entrega_efetiva": ["verifiable reference"],
    "backlog_deferred": ["string"],
    "motivo": "string",
    "proximo_passo": null
  }
}
```

15. **No implicit continuation:** in a CLOSED_* state, the normative next step is null; for compatibility with the earlier schema, the legacy `proximo_passo` field must be the string `NONE_CLOSED`. In OPEN or BLOCKED, record only the next minimum action covered by authority or the required human decision; do not automatically generate another campaign. The backlog is not an authorized execution queue.
16. **Closure invariants:** CLOSED_DELIVERED and CLOSED_QUALIFIED require mandatory criteria to be PASSOU or justified NOT_APPLICABLE when genuinely inapplicable; DEFERRED, FALHOU, and NÃO_EXECUTADO on mandatory criteria prevent successful closure. CLOSED_DELIVERED requires evidence of contracted delivery; CLOSED_QUALIFIED proves no publication, deployment, or commercial readiness. CLOSED_ABORTED requires human decision and documented gaps. No terminal state replaces independent dimension-specific evidence.
17. **Resumption and preservation:** when recovering context, first identify the contract and terminal state. Preserve closed versions, evidence, identity, and boundaries. Do not routinely reopen a closed mission through a snapshot or memory; reference new authority and a new contract or explicit authorized revision. Do not repeat unchanged validation simply to create another incursion.
18. **Consolidation:** produce one verifiable, proportionate closure report referencing the contract, criteria, evidence, delivery, risks, and backlog. Do not create an additional package without material need. This extension remains subordinate to prior containment, authority, and CAS rules; it neither activates nor migrates the protected runtime.

**Transition:** normative publication is not evidence of runtime activation and changes no historical contracts or files, credentials, network privileges, or permissions.

## BH-SDP v2.8 — Adaptive Intelligence & Deterministic Execution

19. **Computational continuity.** An effort change is material when it affects the feasibility of a criterion, available capability, remaining budget or resumption procedure. In the next relevant record, document the task, reason, recommendation, observed setting when available and impact. Routine effort changes do not require a snapshot. Reference an existing sufficient record.
20. **Agent handoff.** When transferring authorized work, provide only the current goal and scope, verifiable version and identity, authority limits, pending criteria, references to valid evidence, completed effects and the next minimal action with its stopping condition. Omit credentials, protected content and unnecessary personal data. The recipient must check provenance, access and validity before reusing results. Handoff grants no permissions. If a reference is inaccessible, record the gap and preserve other valid conclusions.
21. **Consumption and resumption.** Before a predictable interruption due to limits, preserve the last confirmed point and identify ongoing operations, uncertain outcomes and known budget. On resumption, reconcile identity, authority, environment, profile and pending effects before repeating an action. Resume at the first mandatory criterion lacking valid evidence. A session limit neither invalidates progress nor renews the mission budget. If the contractual budget is exhausted, apply BH-SEP 40. Closed missions remain subject to rules 15–17.

### Compatibility and example

Preserve existing fields and states. When needed, use a supplementary record linked to the mission without requiring new snapshot keys or rewriting historical snapshots. Record only available measurements with unit, source and interval. Missing measurements do not imply zero consumption.

For example, after an interrupted status check, reference the verified run and commit, record that completion is pending and consult the existing result. A new run requires a documented reason. This record does not change the protected runtime.

## BH-SDP v2.8 — Sufficiency and recovery extension (normative)

22. **Conditional compatibility.** Preserve the legacy schema and use a versioned supplementary record when needed. Compatibility with actual consumers remains NÃO_EXECUTADO until specifically tested; do not migrate automatically. Distinguish normative version from structural version.
23. **Evidence and environment.** In the supplementary record, identify source, location, object, verifiable identity, actual environment, and relevant validity conditions. Represent absence as NÃO_EXECUTADO and inapplicability as justified NOT_APPLICABLE; do not fabricate physical values. For LAB, VM, sandbox, or environments not representable in the legacy schema, record the actual environment in the supplementary record; do not assign a false environment to satisfy an incompatible consumer.
24. **Additional dimensions.** Record scientific qualification and editorial readiness separately when applicable, including criteria, states, and evidence. Do not promote computational results to these dimensions. Preserve mandatory criteria and closure invariants.
25. **Effect reconciliation.** Record interrupted or uncertain operations, known effects, prior and observed identity, authority, authorized recovery, and stopping condition. Block repetition or dependent mutation until verifiable reconciliation; preserve independent authorized actions.
26. **Supplementary record.** Use a structure identified by its own version, linked to the contract and material snapshot. Relevant fields include actual environment, evidence, additional dimensions, and recovery. Unknown fields may be null with a state and justification; do not change legacy types or require supplementary records for historical snapshots. The record neither creates authority nor activates a runtime.
