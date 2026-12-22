# Surgical DevOps

[![Accelerator Conformance](https://github.com/bonushora/surgical-dev-ops/actions/workflows/accelerator-conformance.yml/badge.svg)](https://github.com/bonushora/surgical-dev-ops/actions/workflows/accelerator-conformance.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

> A deterministic operational boundary for probabilistic AI engineering agents.

Português: [README_PT-BR.md](./README_PT-BR.md)

Surgical DevOps is an open-source development orchestrator that keeps AI models
outside the operational trust boundary. Models may reason, explain, and propose.
Human authority, scope, execution, evidence, mutation, and failure handling remain
governed by deterministic contracts.

The project does **not** claim to make a language model deterministic. It makes the
operational system around the model explicit, bounded, auditable, and fail-closed.

## Current qualified baseline

| Evidence | Value |
| --- | --- |
| Release line | Surgical AI Control Plane product v0.1.0-beta.1 on Surgical DevOps v2.6.0-rc.6 |
| Qualified architectural parent | `ecc87210f0ab3aee93064bba917d859e7028e706` |
| Historical release-candidate baseline | `24f0f1946eb795b3464b2846953e191755b9c8c3`; preserved for the rc.6 evidence chain |
| Historical exact-ref qualification | Accelerator Conformance `34860826996`; Ubuntu, macOS, and Windows: **PASS** |
| Historical main-push qualification | Accelerator Conformance `34862373028`; same SHA and native matrix: **PASS** |
| Review binding policy | `RUNTIME_EXACT_SHA_EVIDENCE`; CI produces the exact SHA/run/artifact tuple |
| Product qualification | Exact feature-branch SHA, native runs, and artifact hashes are recorded by CI; no public release is authorized |
| Active normative protocols | BH-SEP v2.4 + BH-SDP v2.4; containment integrated in RAW |

The complete trail, including runs that failed before the green baseline, is in
[Engineering Evidence](./docs/ENGINEERING_EVIDENCE.md).
Independent reviewers can start with the
[External Engineering Review Package](./docs/EXTERNAL_ENGINEERING_REVIEW.md).

## Why this project exists

AI engineering tools are probabilistic, but filesystem writes, process execution,
Git state, credentials, and production mutation require deterministic authority:

```text
Human objective
      |
      v
Probabilistic cognition (no operational authority)
      |
      v
Deterministic admission and authority contracts
      |
      v
Canonical Orchestrator
      |
      v
Governed adapter -> bound evidence or fail-closed result
```

The AI provider never becomes an authority provider. A useful answer, a plan, or a
confident model output does not authorize a physical operation.

## Core invariants

- **Human sovereignty:** critical authority originates from verified human intent.
- **Intent is not authority:** natural language does not create capabilities.
- **Inspect first:** mutation requires declarative inspection and bounded scope.
- **PATCH by default:** minimal changes take precedence over broad rewrites.
- **Exact grants:** operations bind action, target, workspace, lifecycle, risk, and identity.
- **No direct model execution:** cognitive providers receive no filesystem, shell,
  process, network, credential, or mutation authority.
- **Durable mutation state:** locking, journal, commit authority, recovery, and
  replay remain explicit.
- **Fail-closed:** missing, invalid, expired, ambiguous, or unqualified evidence
  cannot become success.

## Platform qualification

| Platform | Qualified mechanism | Evidence status |
| --- | --- | --- |
| Linux | Bubblewrap deny-default containment and POSIX primitives | Historical exact-ref baseline: PASS; final EER-1 artifact pending authorized CI |
| macOS | Seatbelt deny-default profile applied by fixed native helper | Historical exact-ref baseline: PASS; final EER-1 artifact pending authorized CI |
| Windows | Fixed Win32 security/durability helper and governed adapters | Historical exact-ref baseline: PASS; final EER-1 artifact pending authorized CI |

These mechanisms are not presented as identical sandboxes. They are different
native implementations evaluated against common bounded contracts. See
[Engineering Evidence](./docs/ENGINEERING_EVIDENCE.md).

## Governed AI and interaction modes

- **NATURAL:** outcome-oriented language and progressive disclosure.
- **ENGINEER:** natural language with relevant technical evidence.
- **EXPERT:** deterministic command-oriented control.

NATURAL may automatically discover and activate only a qualified local Ollama
model already installed behind the canonical loopback transport; it never
downloads a model. External providers are explicit opt-in only, and an explicit
human selection is never silently replaced. No selection grants operational
authority. Providers are replaceable and remain outside operational authority.
Broad analyses in NATURAL
mode cross human authorization, bind a deterministic physical workspace session,
open a governed discovery index, inspect sensitive content before provider
exposure, evaluate micro-reads against a bounded task envelope, and record an
audit without content.

For advanced repository engineering, OpenAI Codex is the recommended reference
agent and the closest target to the complete conversational development loop.
This recommendation grants no privileged authority and claims no universal
comparative superiority. See the
[bilingual AI provider selection guide](./docs/AI_PROVIDER_SELECTION_PT-BR.md).

ENGINEER mode adds an immutable proposal bound to the observed READ_FILE target
and the actual BEFORE SHA-256. The flow must stop at
`HUMAN_AUTHORITY_REQUIRED`; physical mutation remains a separate explicit R3
operation.

## Quick start

Declared runtime: Node.js `>=24.18.0`.

Install the supplied beta artifact; no development source checkout is required:

```bash
npm install -g ./surgical-dev-ops-2.6.0-rc.6.tgz
surgical init --profile developer
surgical doctor
surgical start
surgical demo
```

See the [customer documentation](./docs/customer/README.md) for repository
onboarding, authority, evidence, recovery, upgrade, and removal.

To run the governed Codex SDK integration with the same command on Linux,
macOS, and Windows:

```bash
npm run start:codex
```

This path uses the local Codex authentication already configured on the machine.
Codex remains cognitive-only and read-only; physical mutations continue through
the governed Surgical DevOps adapters.

The compatibility executable `surgical` is also provided. To run the suite:

On first launch in a human terminal, bilingual onboarding selects one of the
three experiences provided by the same installation: `NATURAL`, `ENGINEER`, or
`EXPERT`. To redo the interface preference:

```bash
surgical-devops --configure
```

To use a profile only for the current invocation, without changing the saved preference:

```bash
surgical-devops --interaction NATURAL
surgical-devops --interaction ENGINEER
surgical-devops --interaction EXPERT
```

To select the complete human-facing language only for the current invocation,
without rewriting the saved preference:

```bash
surgical-devops --language pt-BR
surgical-devops --language en
```

The preference contains no operational authority. All profiles use the same
Orchestrator and the same BH-SEP/BH-SDP, R3, journal, Manifest CAS, and anti-replay contracts.

To run the suite:

```bash
npm ci
npm test
```

## Normative protocols and immutable RAW artifacts

Protocol versions are independent from the Surgical DevOps software release;
`v2.6.0-rc.6` identifies the Surgical runtime and product v0.1.0-beta.1
identifies the customer surface. The documented active normative profile is
BH-SEP/BH-SDP v2.4 with integrated containment. Updating documentation alone
does not qualify or switch a deployed runtime.

v2.8 guides newly authorized missions. The active protected profile remains v2.4.

### v2.2 — Historical — preserved

- [BH-SEP v2.2 — original RAW](https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SEP.md)
- [BH-SDP v2.2 — original RAW](https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SDP.md)
- [BH-SEP v2.2 — normative original PT-BR](./protocols/BH-SEP.md)
- [BH-SDP v2.2 — normative original PT-BR](./protocols/BH-SDP.md)
- [BH-SEP v2.2 — EN translation](./protocols/BH-SEP_EN.md)
- [BH-SDP v2.2 — EN translation](./protocols/BH-SDP_EN.md)

### v2.3 — Historical — preserved

- [BH-SEP v2.3 — normative original PT-BR](./protocols/v2.3/BH-SEP.md)
- [BH-SDP v2.3 — normative original PT-BR](./protocols/v2.3/BH-SDP.md)
- [BH-SEP v2.3 — EN translation](./protocols/v2.3/BH-SEP_EN.md)
- [BH-SDP v2.3 — EN translation](./protocols/v2.3/BH-SDP_EN.md)

#### Derived combined copies

- [BH-SEP + BH-SDP v2.3 — combined PT-BR copy](./protocols/v2.3/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.3 — combined EN copy](./protocols/v2.3/BH-PROTOCOLS_EN.md)

#### Historical v2.3 BH-CONTAINMENT operational profile

- [Operational entry point — English](./protocols/v2.3/BH-CONTAINMENT-PROFILE_EN.md)
- [Ponto de entrada operacional — PT-BR](./protocols/v2.3/BH-CONTAINMENT-PROFILE.md)
- [BH-CONTAINMENT extension — English](./protocols/v2.3/BH-CONTAINMENT_EN.md)
- [Extensão BH-CONTAINMENT — PT-BR](./protocols/v2.3/BH-CONTAINMENT.md)

The historical v2.3 protected profile is BH-SEP v2.3 + BH-SDP v2.3 +
BH-CONTAINMENT. It remains preserved as immutable historical evidence and must
not be used as a less restrictive fallback for the active v2.4 contained
profile.

### v2.4 — Active protected runtime — integrated containment

- [BH-SEP v2.4 — normative original PT-BR](./protocols/v2.4/BH-SEP.md)
- [BH-SDP v2.4 — normative original PT-BR](./protocols/v2.4/BH-SDP.md)
- [BH-SEP/BH-SDP v2.4 — ratified anti-friction addendum (PT-BR)](./protocols/v2.4/BH-ANTI-FRICTION-ADDENDUM.md)
- [BH-SEP v2.4 — EN translation](./protocols/v2.4/BH-SEP_EN.md)
- [BH-SDP v2.4 — EN translation](./protocols/v2.4/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.4 — combined PT-BR copy](./protocols/v2.4/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.4 — combined EN copy](./protocols/v2.4/BH-PROTOCOLS_EN.md)
- [Integrated containment profile — PT-BR](./protocols/v2.4/BH-CONTAINMENT-PROFILE.md)
- [Integrated containment profile — English](./protocols/v2.4/BH-CONTAINMENT-PROFILE_EN.md)

The active protected profile is BH-SEP v2.4 + BH-SDP v2.4 with containment integrated directly into the normative RAW. v2.3 remains immutable historical evidence.

### v2.5 — Previous documentary version — integrated anti-friction

- [BH-SEP v2.5 — normative original PT-BR](./protocols/v2.5/BH-SEP.md)
- [BH-SDP v2.5 — normative original PT-BR](./protocols/v2.5/BH-SDP.md)
- [BH-SEP v2.5 — EN translation](./protocols/v2.5/BH-SEP_EN.md)
- [BH-SDP v2.5 — EN translation](./protocols/v2.5/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.5 — combined PT-BR copy](./protocols/v2.5/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.5 — combined EN copy](./protocols/v2.5/BH-PROTOCOLS_EN.md)

v2.5 integrates anti-friction requirements into the protocol texts themselves. This is a normative documentation update for newly authorized missions, **not** a runtime migration or qualification. The trusted containment loader remains pinned to the v2.4 profile until separately qualified.

### v2.6 — Completion and delivery

- [BH-SEP v2.6 — normative original PT-BR](./protocols/v2.6/BH-SEP.md)
- [BH-SDP v2.6 — normative original PT-BR](./protocols/v2.6/BH-SDP.md)
- [BH-SEP v2.6 — EN translation](./protocols/v2.6/BH-SEP_EN.md)
- [BH-SDP v2.6 — EN translation](./protocols/v2.6/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.6 — combined PT-BR copy](./protocols/v2.6/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.6 — combined EN copy](./protocols/v2.6/BH-PROTOCOLS_EN.md)

v2.6 integrates terminal boundaries, scope freeze, incursion admission, mandatory closure, and terminal continuity into the protocols. Prospective documentary application to authorized missions only; the protected v2.4 profile remains unchanged. This is not runtime activation.

### v2.7 — Adaptive Intelligence & Deterministic Execution

- [BH-SEP v2.7 — normative original PT-BR](./protocols/v2.7/BH-SEP.md)
- [BH-SDP v2.7 — normative original PT-BR](./protocols/v2.7/BH-SDP.md)
- [BH-SEP v2.7 — EN translation](./protocols/v2.7/BH-SEP_EN.md)
- [BH-SDP v2.7 — EN translation](./protocols/v2.7/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.7 — combined PT-BR copy](./protocols/v2.7/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.7 — combined EN copy](./protocols/v2.7/BH-PROTOCOLS_EN.md)

BH-SEP 44–48 and BH-SDP 19–21 govern task effort, handoff and resumption. All mandatory validation remains in force.

### v2.8 — Sufficiency, recovery and utility

- [BH-SEP v2.8 — normative original PT-BR](./protocols/v2.8/BH-SEP.md)
- [BH-SDP v2.8 — normative original PT-BR](./protocols/v2.8/BH-SDP.md)
- [BH-SEP v2.8 — EN translation](./protocols/v2.8/BH-SEP_EN.md)
- [BH-SDP v2.8 — EN translation](./protocols/v2.8/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.8 — combined PT-BR copy](./protocols/v2.8/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.8 — combined EN copy](./protocols/v2.8/BH-PROTOCOLS_EN.md)

Documentary ratification on 22 December 2026. The original proposal wording is preserved; this record documents its ratification. Structural schema preservation does not establish operational compatibility with actual consumers, as specified by BH-SDP 22. BH-SEP 49–54 and BH-SDP 22–26 govern sufficiency, scientific qualification, recovery, utility, and evidence validity. The protected v2.4 profile remains unchanged. This is not runtime activation.

**v2.8 qualification limitations.** Portuguese is the normative source. The English translation received author review but no independent review. Documentary publication with this limitation was authorized by the responsible human on 22 December 2026. Regression recorded 1,730 passes, seven failures and nine skipped tests. All seven failures were reproduced on the v2.7 baseline; no new failure was identified in the comparison. Full operational qualification remains unproven. GLOBAL_GREEN=false.

Future versions must use new versioned paths and must not overwrite or redirect
the original RAW artifacts. See [Protocol Preservation](./protocols/README.md)
and [ADR-018](./docs/adr/ADR-018-immutable-protocol-raw-and-international-documentation.md).

## Architecture and evidence

- [Engineering Evidence Trail](./docs/ENGINEERING_EVIDENCE.md)
- [Documentation Map](./docs/DOCUMENTATION.md)
- [Trust Boundary — ADR-004](./docs/adr/ADR-004-surgical-devops-orchestrator-trust-boundary.md)
- [Human Authority — ADR-006](./docs/adr/ADR-006-authenticated-human-authority-boundary.md)
- [Journal and Recovery — ADR-007](./docs/adr/ADR-007-governed-mutation-transaction-recovery.md)
- [Windows Adapter — ADR-008](./docs/adr/ADR-008-windows-native-filesystem-safety-durability.md)
- [Content-Addressed Authority — ADR-010](./docs/adr/ADR-010-governed-content-addressed-workspace-authority.md)
- [Interaction Modes — ADR-011](./docs/adr/ADR-011-intent-driven-orchestration-user-modes.md)
- [Governed AI Behavior — ADR-014](./docs/adr/ADR-014-governed-ai-behavior-contract.md)
- [Complete Bilingual Human Experience — ADR-031](./docs/adr/ADR-031-complete-bilingual-human-experience_PT-BR.md)
- [Deterministic Governed Workspace Experience — ADR-034](./docs/adr/ADR-034-deterministic-governed-workspace-experience.md)
- [NATURAL Governed Agentic Experience — ADR-036](./docs/adr/ADR-036-natural-agentic-governed-experience.md)
- [Integrated Governed Agent Gateway — ADR-037](./docs/adr/ADR-037-integrated-governed-agent-gateway-and-conversational-control-surface.md)
- [Governed Control Plane Physical Execution — ADR-042](./docs/adr/ADR-042-governed-control-plane-physical-execution-bridge.md)
- [Commercial Beta Production Gate and Writer Recovery — ADR-043](./docs/adr/ADR-043-commercial-beta-production-enablement-and-writer-recovery.md)
- [Physical Execution Operator Contract](./docs/operations/control-plane-production-readiness-v2.md)
- [Commercial Beta Engineering Checklist](./docs/operations/commercial-beta-checklist.md)

## What green CI does not claim

- It is not proof of absolute security.
- It does not make probabilistic model reasoning deterministic.
- It does not claim universal durability against physical power loss.
- `POWER_LOSS_VALIDATED` remains false until specific physical qualification.
- Strict pathname CAS remains unqualified according to ADR-009.
- Windows, Linux, and macOS do not have identical isolation primitives.
- External adversarial review remains a separate qualification.
- The reproducible external challenge is available at
  [`docs/review/TRY_TO_BREAK_IT.md`](docs/review/TRY_TO_BREAK_IT.md).

Unsupported claims remain unqualified rather than becoming green.

## Contributing and license

Read [CONTRIBUTING.md](./CONTRIBUTING.md). Changes must preserve the authority
model, bilingual parity, stable RAW artifacts, and fail-closed behavior.

[MIT](./LICENSE) © 2026 Thales Rangel.
