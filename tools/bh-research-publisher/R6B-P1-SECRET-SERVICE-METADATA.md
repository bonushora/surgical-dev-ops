# R6B-P1 — Linux Secret Service fixed collection+label metadata locator

**Status:** `LOCAL_METADATA_IDENTIFIED`, code revision `v0.2` pending local
qualification and three-platform CI; **not** an authenticated credential broker.
Historical R6B-P0 and protected runtimes remain unchanged.

## Grounded local observation (operator, 2026-12-12)

- Collection `BH-RPP`: exactly one match.
- Item label `BH-RPP-SANDBOX-v1.1`: exactly one match in that collection.
- Item `Locked=false` at observation time.
- Item had just one attribute key, `xdg:schema`; it had **no `service` key**.
- No secret values were read or disclosed, and the observed item has not been
  authenticated against Zenodo.

Thus the former `SearchItems(service=zenodo-sandbox)` hypothesis was falsified
for this item. The code now fixes a **collection+label** metadata locator rather
than modifying the keyring or creating new credentials.

## Execution / trust boundary

- `--plan`: no D-Bus or secret access.
- `--search-metadata`: Linux-only, non-root, explicit operator action; fixed
  child `/usr/bin/python3 -I -B` with an allowlisted local helper (not a caller-
  supplied command), fixed process environment, timeout and bounded outputs.
- Helper first resolves a **unique bus name owner** using
  `org.freedesktop.DBus.GetNameOwner` and directs subsequent requests to that
  unique owner. It calls only `org.freedesktop.DBus.Properties.Get` for
  `Service.Collections`, `Collection.Label`, `Collection.Items`, `Item.Label`
  and `Item.Locked`. It never calls `GetSecret`, `GetSecrets`, `Unlock`,
  `OpenSession`, `SearchItems`, `secret-tool`, HTTP, token or write APIs.
- Only sanitized status, bounded match counts and lock state cross the helper
  boundary. No object paths, labels, attributes, raw errors or token bytes are
  emitted by the code. Unknown/malformed/duplicate paths, labels, bus failure,
  multiple matching labels and timeouts are `BLOCKED`.
- A unique unlocked item is still `BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH`;
  `credentialLocator=UNRESOLVED`, `secretReads=0`, `networkRequests=0`,
  `authenticatedAccount=false`, `publicationAuthorityGranted=false`.

## Explicit exclusions

No secret retrieval, no unlock, no credential migration, no authenticated
Zenodo GET, no publication, no DOI, no GitHub `main` mutation. Runtime
protection against compromised same-user processes remains unverified; neither
Seahorse labels nor a D-Bus name owner establish the token's authenticity.

## Verification contract

Local regression of both the JavaScript projection and the isolated Python
selection logic is required, followed by native Windows/Linux/macOS CI for a
new Git SHA. Linux keyring observation is operator-only; Windows/macOS must
report `BLOCKED_UNSUPPORTED_OPERATOR` if invoked, not fake a Linux PASS.

`R6B_P1_NATIVE_QUALIFIED_SCOPED` requires genuine CI evidence. Neither offline
tests nor a matching label can set `BH_RPP_GLOBAL_GREEN=true`.
