# Protocol Preservation and Versioning

## Immutable normative RAW artifacts

The Portuguese v2.2 artifacts are the historical normative originals. Their
repository paths, RAW URLs, LF termination and SHA-256 values remain frozen:

| Artifact | Stable path | SHA-256 |
| --- | --- | --- |
| BH-SEP v2.2 | `protocols/BH-SEP.md` | `f4e8639163b0321fff86133a69ec59c2822ccdebcd24d2ccb459b5bc1c3b35cb` |
| BH-SDP v2.2 | `protocols/BH-SDP.md` | `04ea782ada1abf7fb959329054c57f87a0e86fca99a31d2e37751d3bdf7d47bc` |

Stable RAW URLs:

- `https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SEP.md`
- `https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/BH-SDP.md`

Internationalization does not authorize modifying, translating in place,
renaming, deleting, or repurposing those artifacts.

The Portuguese v2.3 artifacts are preserved normative originals from the prior active version. They use
versioned stable paths and the same byte-level SHA-256 and LF gate:

| Artifact | Stable path | SHA-256 |
| --- | --- | --- |
| BH-SEP v2.3 | `protocols/v2.3/BH-SEP.md` | `0360b145b4f1ba8cb211ffdb16cf5d70d47c7dc55a11395bd2afb9d5241eb4ee` |
| BH-SDP v2.3 | `protocols/v2.3/BH-SDP.md` | `413b3613c75ce89defae4d49ad0b21d92f56519c14f5b32c8e8e152997887f47` |

Stable versioned RAW URLs:

- `https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/v2.3/BH-SEP.md`
- `https://raw.githubusercontent.com/bonushora/surgical-dev-ops/main/protocols/v2.3/BH-SDP.md`

## Translations and combined artifacts

Translations and combined copies remain separate derived artifacts. Their
hashes and composition are verified, but they are not described as original
normative RAW documents:

| Artifact | Kind | SHA-256 |
| --- | --- | --- |
| `protocols/v2.3/BH-SEP_EN.md` | English translation | `64bc602ea0556eb1819daf5ebd6aa07ff36c00f8a3443205f9035a93b02fdc13` |
| `protocols/v2.3/BH-SDP_EN.md` | English translation | `49f5ba8a8be6d075f41b299b69ebffa1cf6a3018f1d93bf373c4c2d0ec9ae222` |
| `protocols/v2.3/BH-PROTOCOLS.md` | Combined PT-BR copy | `d877a7bd876ee37df2378476150827e20a7e2437b8e8ee313f06b7992396f1bb` |
| `protocols/v2.3/BH-PROTOCOLS_EN.md` | Combined English translation | `fdfa13cc39eb36a7f07129398d8600887babf6535d0292bc561e960d0792055e` |

Translations improve accessibility but do not silently redefine the original
normative Portuguese text.

## Protocol sequence

v2.8 guides newly authorized missions. The active protected profile remains v2.4.

### v2.2 — Historical — preserved

- [BH-SEP v2.2 — normative original PT-BR](./BH-SEP.md)
- [BH-SDP v2.2 — normative original PT-BR](./BH-SDP.md)
- [BH-SEP v2.2 — EN translation](./BH-SEP_EN.md)
- [BH-SDP v2.2 — EN translation](./BH-SDP_EN.md)

### v2.3 — Historical — preserved

- [BH-SEP v2.3 — normative original PT-BR](./v2.3/BH-SEP.md)
- [BH-SDP v2.3 — normative original PT-BR](./v2.3/BH-SDP.md)
- [BH-SEP v2.3 — EN translation](./v2.3/BH-SEP_EN.md)
- [BH-SDP v2.3 — EN translation](./v2.3/BH-SDP_EN.md)

#### Derived combined copies

- [BH-SEP + BH-SDP v2.3 — combined PT-BR copy](./v2.3/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.3 — combined EN copy](./v2.3/BH-PROTOCOLS_EN.md)

#### BH-CONTAINMENT additive profile

The containment extension is additive and does not modify the v2.3 RAW or
derived copies above. Protected runtime sessions use the bilingual versioned
entry points and reject a legacy-only fallback:

- [Ponto de entrada operacional — PT-BR](./v2.3/BH-CONTAINMENT-PROFILE.md)
- [Operational entry point — English](./v2.3/BH-CONTAINMENT-PROFILE_EN.md)
- [Extensão BH-CONTAINMENT — PT-BR](./v2.3/BH-CONTAINMENT.md)
- [BH-CONTAINMENT extension — English](./v2.3/BH-CONTAINMENT_EN.md)

The trusted host loader pins these paths and SHA-256 values independently of
agent-writable state. A snapshot or manifest records state but creates no
authority and cannot restore an earlier authorization.

### v2.4 — Active protected runtime — integrated containment

BH-SEP v2.4 and BH-SDP v2.4 are new versioned normative RAW artifacts. They do not overwrite or redirect v2.2 or v2.3. The active profile is `BH-SEP-v2.4+BH-SDP-v2.4+BH-CONTAINMENT-integrated-v1`.

- [BH-SEP v2.4 — normative original PT-BR](./v2.4/BH-SEP.md)
- [BH-SDP v2.4 — normative original PT-BR](./v2.4/BH-SDP.md)
- [BH-SEP v2.4 — EN translation](./v2.4/BH-SEP_EN.md)
- [BH-SDP v2.4 — EN translation](./v2.4/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.4 — combined PT-BR copy](./v2.4/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.4 — combined EN copy](./v2.4/BH-PROTOCOLS_EN.md)
- [Integrated containment profile — PT-BR](./v2.4/BH-CONTAINMENT-PROFILE.md)
- [Integrated containment profile — EN](./v2.4/BH-CONTAINMENT-PROFILE_EN.md)

#### Ratified anti-friction addendum — 23/11/2026

- [BH-SEP/BH-SDP v2.4 — anti-friction addendum (PT-BR)](./v2.4/BH-ANTI-FRICTION-ADDENDUM.md)

The addendum specifies proportionate evidence reuse, one authorized mission envelope, consolidated verification, and material-only snapshots. It does not change pinned normative RAW, trusted-host containment, credential mediation, CAS, or authorization boundaries. This is documentation-only adoption, not runtime qualification or deployment.

### v2.5 — Previous documentary version — integrated anti-friction

The following versioned documents integrate the anti-friction rules **into the BH-SEP and BH-SDP protocols**, instead of relying on an external addendum.

- [BH-SEP v2.5 — normative original PT-BR](./v2.5/BH-SEP.md)
- [BH-SDP v2.5 — normative original PT-BR](./v2.5/BH-SDP.md)
- [BH-SEP v2.5 — EN translation](./v2.5/BH-SEP_EN.md)
- [BH-SDP v2.5 — EN translation](./v2.5/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.5 — combined PT-BR copy](./v2.5/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.5 — combined EN copy](./v2.5/BH-PROTOCOLS_EN.md)

Combined v2.5 copies are exact concatenations of the corresponding individual normative SEP and SDP texts, separated only by a Markdown divider. They are derived convenience copies, not new independent norms.

v2.5 governs newly authorized assistant missions that select this normative version. This does **not** rewrite immutably preserved v2.2/v2.3/v2.4 RAW files, update the host-pinned v2.4 containment manifest, or qualify a protected runtime migration. The existing v2.4 loader and protected operational profile remain unchanged, fail-closed, and separately qualified.

### v2.6 — Completion and delivery

- [BH-SEP v2.6 — normative original PT-BR](./v2.6/BH-SEP.md)
- [BH-SDP v2.6 — normative original PT-BR](./v2.6/BH-SDP.md)
- [BH-SEP v2.6 — EN translation](./v2.6/BH-SEP_EN.md)
- [BH-SDP v2.6 — EN translation](./v2.6/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.6 — combined PT-BR copy](./v2.6/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.6 — combined EN copy](./v2.6/BH-PROTOCOLS_EN.md)

v2.6 integrates terminal boundaries, scope freeze, incursion admission, mandatory closure, and terminal continuity into the protocols. Prospective documentary application to authorized missions only; the protected v2.4 profile remains unchanged. This is not runtime activation.

### v2.7 — Adaptive Intelligence & Deterministic Execution

- [BH-SEP v2.7 — normative original PT-BR](./v2.7/BH-SEP.md)
- [BH-SDP v2.7 — normative original PT-BR](./v2.7/BH-SDP.md)
- [BH-SEP v2.7 — EN translation](./v2.7/BH-SEP_EN.md)
- [BH-SDP v2.7 — EN translation](./v2.7/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.7 — combined PT-BR copy](./v2.7/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.7 — combined EN copy](./v2.7/BH-PROTOCOLS_EN.md)

BH-SEP 44–48 and BH-SDP 19–21 govern task effort, handoff and resumption. All mandatory validation remains in force.

### v2.8 — Sufficiency, recovery and utility

- [BH-SEP v2.8 — normative original PT-BR](./v2.8/BH-SEP.md)
- [BH-SDP v2.8 — normative original PT-BR](./v2.8/BH-SDP.md)
- [BH-SEP v2.8 — EN translation](./v2.8/BH-SEP_EN.md)
- [BH-SDP v2.8 — EN translation](./v2.8/BH-SDP_EN.md)
- [BH-SEP + BH-SDP v2.8 — combined PT-BR copy](./v2.8/BH-PROTOCOLS.md)
- [BH-SEP + BH-SDP v2.8 — combined EN copy](./v2.8/BH-PROTOCOLS_EN.md)

Documentary ratification on 22 December 2026. The original proposal wording is preserved; this record documents its ratification. Structural schema preservation does not establish operational compatibility with actual consumers, as specified by BH-SDP 22. BH-SEP 49–54 and BH-SDP 22–26 govern sufficiency, scientific qualification, recovery, utility, and evidence validity. The protected v2.4 profile remains unchanged. This is not runtime activation.

**v2.8 qualification limitations.** Portuguese is the normative source. The English translation received author review but no independent review. Documentary publication with this limitation was authorized by the responsible human on 22 December 2026. Regression recorded 1,730 passes, seven failures and nine skipped tests. All seven failures were reproduced on the v2.7 baseline; no new failure was identified in the comparison. Full operational qualification remains unproven. GLOBAL_GREEN=false.

## Specialized profiles — separate versioning

BH-RPP v1.0 specializes BH-SEP/BH-SDP v2.6 for bounded scientific publication. It is documentary only; it does not migrate the protected runtime or authorize actual publication.

- [BH-RPP v1.0 — normative original PT-BR](./profiles/bh-rpp/v1.0/BH-RPP.md)
- [BH-RPP v1.0 — EN translation](./profiles/bh-rpp/v1.0/BH-RPP_EN.md)
- [BH-ResearchPublisher v1 — bounded campaign contract](./profiles/bh-rpp/v1.0/CAMPAIGN.json)

### BH-RPP v1.1 — DOI pre-reservation and bounded derivation

The v1.0 originals and campaign baseline remain preserved. v1.1 adds mandatory DOI pre-reservation and controlled insertion for the bilingual DOI-bearing workflow, without expanding the four-frontier campaign or authorizing production publication.

- [BH-RPP v1.1 — normative original PT-BR](./profiles/bh-rpp/v1.1/BH-RPP.md)
- [BH-RPP v1.1 — EN translation](./profiles/bh-rpp/v1.1/BH-RPP_EN.md)
- [BH-ResearchPublisher v1 — revised campaign contract](./profiles/bh-rpp/v1.1/CAMPAIGN.json)

## Future protocol versions

Future versions must be introduced at new versioned paths, for example:

```text
protocols/v2.3/BH-SEP.md
protocols/v2.3/BH-SDP.md
protocols/v2.3/BH-SEP_EN.md
protocols/v2.3/BH-SDP_EN.md
```

A future index may identify a later active version. It must not make an old RAW
URL serve different normative content.

This policy is approved and frozen by
[ADR-018](../docs/adr/ADR-018-immutable-protocol-raw-and-international-documentation.md).
