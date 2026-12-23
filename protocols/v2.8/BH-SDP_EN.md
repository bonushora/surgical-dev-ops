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
