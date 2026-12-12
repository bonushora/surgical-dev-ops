# BH-RPP R6B-P2 — Synthetic-only credential broker boundary

**State:** `OFFLINE_PROTOTYPE_TO_QUALIFY`; not a credential reader, authenticated
host, production broker, approval token, or Zenodo client. Parent baseline:
`f9fe2a2e99d47480b7f7bc62a3c251d3aeb5396b` (R6B-P1).

## Scope and physical separation

This increment **adds three files only**. It does not touch R6B-P1, previous
qualified evidence, protected SDO runtimes, GitHub main, Zenodo, Linux Secret
Service, the operator's actual token, or a credential store.

`zenodo-credential-broker-offline.js` creates a private in-memory **synthetic**
random 32-byte credential. No caller can supply a token. The fixture handle is
an opaque WeakMap key; its only methods report bounded synthetic-use counts
and dispose the fixture, overwriting its mock key with zeros. No MAC, key,
header, body, digest, token or plaintext is returned. The broker exercises
internal keyed material on **synthetic** read-operation intent, then returns a
fixed `BLOCKED_SYNTHETIC_CREDENTIAL_ONLY` response, never real authority.

Even a successful *synthetic* exercise has `status=BLOCKED`, `secretReads=0`,
`networkRequests=0`, `authenticatedAccount=false`,
`publicationAuthorityGranted=false`. `syntheticSecretUses` counts only mock
operations. It must never be construed as actual Keyring retrieval.

The exposed CLI accepts `--plan` only; no keyring/network subprocess or
HTTP libraries exist in the module. The user must not run `secret-tool lookup`
or paste the stored token. R6B-P1's metadata-only locator remains the sole
physical observation already performed by the operator.

## Scope admission and denials

Only exact synthetic Sandbox origin, item (`BH-RPP/BH-RPP-SANDBOX-v1.1`),
account ID, manifest SHA-256 and canonical one-hour-or-shorter time window are
accepted. The operations are enumerated (`LIST_DEPOSITIONS`,
`READ_DEPOSITION`, `LIST_FILES`), with exact deposit IDs. Unknown request
fields (especially tokens/URLs/headers/transports), arbitrary HTTP verbs,
duplicate operations/IDs, accessors, symbols, non-plain objects, sparse arrays,
replayed request IDs, expired grants, ambiguous or locked mock items, and use
after disposal are rejected without propagating raw request fields.

16 requests is a hard per-broker budget. Replays are consumed before any mock
secret use. There is no retry, network, HTTP, publication, DOI reservation,
secret store write, GitHub mutation, or background task.

## Limitations — mandatory fail-closed

An in-process JavaScript fixture is **not** process isolation: a same-user or
compromised runtime may inspect memory, call methods or read files. `Buffer`
zeroization is best effort and not a verified physical guarantee. Offline tests
cannot prove actual Secret Service retrieval, Linux D-Bus authorization,
account ownership, sandbox token validity, TLS egress, or Windows/macOS keyring
interoperability. P2 cannot inherit a real authorization from P1 metadata.

Any later physical broker must be a separately reviewed and explicitly
authorized boundary, must not expose secrets to Codex, shell argv, GitHub
logs, child stdout or the model, and must be qualified independently before
any authenticated Zenodo Sandbox GET. No `GLOBAL_GREEN` until real evidence.

## Verification contract

- Run the new Node test, and R6B-P1 regression tests with Node.js 24.18.0.
- Exercise `node .../zenodo-credential-broker-offline.js --plan`.
- Use an immutable new SHA and Linux/Windows/macOS native matrix only after
  local tests; no inferred native PASS from local execution.
- Stop on divergences and preserve the local worktree. The previous P1
  qualified branch remains unchanged.

```text
R6B_P2_MODE=SYNTHETIC_ONLY
REAL_KEYRING_ACCESS=NOT_IMPLEMENTED
REAL_SECRET_READS=ZERO
ZENODO_NETWORK=ABSENT
ZENODO_AUTHENTICATED_READ=BLOCKED
PUBLICATION=NOT_AUTHORIZED
BH_RPP_GLOBAL_GREEN=FALSE
```
