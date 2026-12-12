# BH-RPP R6B-P3 — One-shot process boundary, offline synthetic credential only

**Status:** `OFFLINE_PROTOTYPE`, requires local Node.js 24.18.0 regression and separate native Linux/Windows/macOS qualification before `NATIVE_QUALIFIED_SCOPED`. Parent baseline: `c42cbfb7ee4bb193605be5fb3ecae051fb8ac1c8` (R6B-P2). No other qualified historical branch is changed.

## The precise boundary being qualified

This increment adds four files: a parent-side offline process bridge, a single-use Node.js worker, adversarial contract tests, and this document. The child process creates, uses and disposes **only a generated synthetic fixture key** through the previously qualified P2 module; the parent sends a synthetic `grant` and `request`, never a real credential, and receives a fixed `BLOCKED` receipt. The parent has no method that reads the Linux keyring or accepts a real token. `--plan` has no worker, credential or network effects. The worker CLI accepts only `--one-shot`, a canonical single input envelope on stdin and no caller-supplied executable, selector, endpoint or adapter.

The parent pins the expected source digest of the worker and P2 fixture, accepts only canonical grant/request objects, checks grant time and scope, binds account and manifest, consumes request IDs to reject replay, imposes an eight-request budget, and spawns an exact local path using `spawnSync` with `shell:false`, an explicit minimal environment, one-shot lifetime, 15-second timeout and 1024-byte output limit. Its response parser rejects extra fields, raw error text, spoofed success, mismatched counts and arbitrary output. No raw worker stderr or stdout is forwarded to the caller. A denied or malformed child always results in a sanitized blocked parent receipt. **All worker responses, including synthetically successful HMAC exercises, are `status=BLOCKED`.**

The worker only requires the P2 synthetic broker, generates the fixture key **inside its own process**, exercises only the approved synthetic read intent, immediately disposes its fixture, and emits a fixed schema with counts and reason code. It has no Secret Service, Linux D-Bus, `secret-tool`, host network, HTTP or real token implementation. Its executable name is not caller-controlled. The process environment does not forward `NODE_OPTIONS`, `NODE_PATH`, `DBUS_SESSION_BUS_ADDRESS`, `ZENODO_TOKEN`, `GH_TOKEN` or `GITHUB_TOKEN`. A direct worker invocation with these injected variables is denied by its own guard. The process is not reused after a transaction.

## Mandatory limitation — do not imply an OS security sandbox

A child process is a *separate address space* but **not an OS-level security or confidentiality boundary against code executing under the same user**. It has the same user identity and may be able to reconstruct filesystem, D-Bus or network access if the code is compromised. Removing environment variables and excluding APIs from our source code does **not** enforce deny-by-kernel network or Secret Service controls. In-memory fixture zeroization is best effort. The `spawnSync` deadline bounds the direct worker, not necessarily arbitrary grandchildren of compromised code. Source SHA-256 checks provide deterministic drift detection in this harness but are **not a cryptographic proof against a malicious parent or writable checkout**.

This prototype therefore does **not** constitute a secure physical secret broker, a real token retrieval, a Secret Service approval, an authenticated Zenodo read, TLS qualification, a macOS/Windows equivalent of the Linux keyring, or a permission grant. Real isolation would require a separately reviewed OS confinement policy, egress mediation, process-identity and file-integrity controls, and a human-approved narrow capability that excludes Codex, the terminal, Github Actions and logs from observing the token.

## Scope and qualification gates

- Run targeted P3 and P2 tests and all relevant R6B-P1/P0, R6A, R5, R4 regressions using the operator's Node.js 24.18.0.
- Invoke the new CLI solely with `--plan`. No file needs to be added to the runtime entrypoint or `package.json`.
- Require a clean, fixed R6B-P2 commit and apply only the four new files. No modifications to `main`, historical protected runtimes, CLI, Zenodo, tokens, DOI reservations, publication permissions or SDO orchestration.
- If local validation succeeds, register an isolated P3 commit and qualify the **exact SHA** in the existing GitHub Actions Linux/Windows/macOS matrix. No native PASS is inferred from this offline prototype.
- Keep Windows AppContainer `win32Error=203` recorded as `UNRESOLVED` independently of P3; canonical suite success does not override that separate diagnostic limitation.
- A genuine OS-isolated physical broker, live Secret Service retrieval and authenticated Sandbox GET require separately scoped review and approval.

```text
R6B_P3_MODE=OFFLINE_ONE_SHOT_SYNTHETIC
WORKER_KEY=GENERATED_IN_CHILD_ONLY
OS_SANDBOX=NOT_IMPLEMENTED
REAL_KEYRING_ACCESS=NOT_IMPLEMENTED
REAL_SECRET_READS=ZERO
ZENODO_NETWORK=ABSENT
ZENODO_AUTHENTICATED_READ=BLOCKED
PUBLICATION=NOT_AUTHORIZED
BH_RPP_GLOBAL_GREEN=FALSE
```
