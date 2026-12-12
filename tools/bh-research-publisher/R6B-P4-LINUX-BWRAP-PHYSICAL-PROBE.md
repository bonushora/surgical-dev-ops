# BH-RPP R6B-P4 — Linux Bubblewrap physical namespace probe (synthetic only)

**Authority:** Local, explicit, offline **synthetic** Linux qualification only. No real credential read, no HTTP, no Zenodo authentication, no GitHub write, no DOI reservation/publication, no migration of protected protocols/runtimes.

**Exact baseline:** R6B-P3 commit `3082389da8306898539660a2aff1819104e5f431`, `qualify/bh-rpp-keyring-r6b-p3-native` (native qualified scoped). This change adds **four** files and does not edit P0/P1/P2/P3.

## One-shot Linux physical probe

- Parent `linux-zenodo-bwrap-physical-probe.js --probe` operates only on Linux under an unprivileged operator; Linux-only `/usr/bin/bwrap` must be a root-owned nonwritable executable. Existing P3 worker/P2 broker and the new child are checked against exact SHA-256 before execution. The local Node executable is checked for unsafe mode/symlinks.
- Bubblewrap is executed with a fixed argv and a sanitized environment, no shell, no arbitrary files, no client-supplied token, URL, command or callback. The **new user, mount, PID, network, IPC and UTS namespaces** are required, with `--cap-drop ALL`, `--new-session`, `--die-with-parent`, an empty environment (`--clearenv`) and short timeout. Fallbacks such as `--unshare-user-try` or `--share-net` are prohibited.
- The only readonly host mount is `/usr` (plus three pinned code files and one Node executable); only new `/proc`, `/dev` and a private sandbox root exist. Neither `/home`, `/root`, `/mnt/data`, nor `/run/user` is mounted. In particular, **no session D-Bus socket** or Linux Secret Service access is possible through this fixture design. Nothing writes to host files; no network request is attempted.
- The child receives only six parent namespace identifiers (kernel-generated strings) via bounded stdin. It verifies that **all six namespace IDs differ**, that `/usr` is read-only, effective capabilities are zero, and that the host home and bus are not visible. It invokes the **existing R6B-P3 one-shot worker** using internally generated synthetic, short-lived grant/request objects and verifies that it returns only `BLOCKED_SYNTHETIC_CHILD_ONLY`.
- Both child and parent emit canonical, fixed-schema **BLOCKED** receipts without filenames, D-Bus object paths, tokens, stdout/stderr from bwrap or confidential environment variables.

## v0.2 — PWD exception in Bubblewrap environment handling

The Linux Mint physical diagnostic on 2026-12-12 observed six of seven sandbox checks
as `PASS`, with only `environmentRestricted=FAIL`. Bubblewrap's `--clearenv`
does not clear `PWD` by design (see its official manual). The original P4 child
allowlist correctly rejects `PWD`. This bounded correction inserts
`--unsetenv PWD` immediately after `--clearenv` in the fixed Bubblewrap argv,
without broadening the allowlist or weakening any namespace, bind mount, or
capability restriction. Regression tests assert both adjacency and uniqueness.

**Evidence boundary:** this patch is offline-testable; the physical check must
be rerun on the target Linux host. Retain `BLOCKED_UNQUALIFIED` unless the
real one-shot synthetic probe returns
`BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE`. It does not authorize real tokens.

## Qualification gates and limitations

`--plan` is side-effect-free and reports `physicalExecution=NOT_EXECUTED`. `--probe` can report `reason=BLOCKED_VERIFIED_SYNTHETIC_NAMESPACE_PROBE`, `isolation=OBSERVED_SCOPED_BWRAP_NAMESPACE_WORKLOAD` only if the physical probe passes. **Status remains BLOCKED even after proof**; the capability is not wired to any production mediation path.

`BLOCKED_PHYSICAL_PREREQUISITES` or `BLOCKED_PHYSICAL_PROBE_FAILED` is a valid fail-closed host result. Do **not** disable AppArmor, relax user namespace sysctls, install host packages, use sudo, grant permissions, or rerun automatically to overcome it. If Linux kernel/LSM policy denies bwrap, preserve the evidence and investigate separately.

This probe demonstrates a **single physical synthetic workload**, not a general threat-model sign-off. A readonly `/usr` bind exposes host system code, kernel/namespace vulnerabilities and TOCTOU during path-based mounts remain out of scope; there is **no seccomp syscall profile** and no verified high-assurance mandatory access control policy here. Absence of mounted host resources is not equivalent to formal security assurance against hostile privileged processes or same-user tampering before execution. Windows/macOS qualify portable tests and must never present a Linux physical pass.

A future real-token broker requires its own design, fresh independent security review, exact process authority, key custody/egress controls, and separate human authorization. It must not reclassify a synthetic fixture as authenticated.

```text
R6B_P4_OFFLINE_TESTS=PENDING_HOST_VALIDATION
R6B_P4_LINUX_BWRAP=PHYSICAL_PROBE_PENDING
R6B_P4_OS_SANDBOX=NOT_FULLY_QUALIFIED
R6B_P4_REAL_TOKEN=NOT_ACCESSED
ZENODO_AUTHENTICATED_READ=BLOCKED
R6B_P4_GITHUB_COMMIT=NOT_EXECUTED
BH_RPP_GLOBAL_GREEN=FALSE
```

## Public technical references

- https://github.com/containers/bubblewrap — namespaces and sandbox security limitations.
- https://manpages.debian.org/bookworm/bubblewrap/bwrap.1.en.html — `--unshare-*`, `--ro-bind`, `--clearenv`, `--new-session`, `--die-with-parent` and capability drops.

## v0.3 — Remove PWD at worker launch

On Mint with bwrap 0.6.1, v0.2 reported pwdAbsent=FAIL and
noOtherUnexpectedKeys=PASS. Run /usr/bin/env --unset=PWD inside the existing
sandbox immediately before Node. Preserve all other keys for strict validation.
The worker, its allowlist and all mounts remain unchanged. Offline tests do
not qualify the physical sandbox. Only the exact verified synthetic receipt
counts for P4. Authentication and publication remain blocked.
