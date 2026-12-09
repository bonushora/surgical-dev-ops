'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT =
  path.resolve(__dirname, '../..');

const WORKFLOW =
  path.join(
    ROOT,
    '.github/workflows/accelerator-conformance.yml'
  );

function source() {
  return fs.readFileSync(
    WORKFLOW,
    'utf8'
  );
}

test(
  'canonical CI uses Node 24 actions and the declared runtime floor',
  () => {
    const workflow = source();

    assert.match(
      workflow,
      /uses: actions\/checkout@d23441a48e516b6c34aea4fa41551a30e30af803/
    );
    assert.match(
      workflow,
      /uses: actions\/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38/
    );
    assert.match(
      workflow,
      /node-version: '24\.18\.0'/
    );
    assert.doesNotMatch(
      workflow,
      /actions\/(?:checkout|setup-node)@v4/
    );
  }
);

test(
  'workflow preserves read-only token permissions and three native jobs',
  () => {
    const workflow = source();

    assert.match(
      workflow,
      /permissions:\s*\n\s+contents: read/
    );

    for (const platform of [
      'ubuntu-latest',
      'windows-latest',
      'macos-15'
    ]) {
      assert.match(
        workflow,
        new RegExp(
          `- ${platform}`
        )
      );
    }
  }
);

test(
  'Ubuntu installs and attests qualified Bubblewrap before conformance',
  () => {
    const workflow = source();
    const bubblewrapStep = workflow.indexOf(
      '- name: Install and attest qualified Linux Bubblewrap'
    );
    const conformanceStep = workflow.indexOf(
      '- name: Run canonical conformance suite'
    );

    assert.notEqual(bubblewrapStep, -1);
    assert.ok(bubblewrapStep < conformanceStep);

    const step = workflow.slice(bubblewrapStep, conformanceStep);
    assert.match(step, /if: matrix\.os == 'ubuntu-latest'/);
    assert.match(step, /set -euo pipefail/);
    assert.match(
      step,
      /sudo apt-get update[\s\S]+Dir::Etc::sourcelist="sources\.list\.d\/ubuntu\.sources"/
    );
    assert.match(step, /Dir::Etc::sourceparts="-"/);
    assert.match(
      step,
      /sudo apt-get install --yes --no-install-recommends \\\r?\n\s+apparmor apparmor-profiles apparmor-utils bubblewrap/
    );
    assert.match(
      step,
      /\/usr\/share\/apparmor\/extra-profiles\/bwrap-userns-restrict/
    );
    // Both distribution-owned layouts must preserve provenance and fail closed.
    assert.match(step, /profile=\/etc\/apparmor\.d\/bwrap-userns-restrict/);
    assert.match(step, /legacy_profile=\/usr\/share\/apparmor\/extra-profiles\/bwrap-userns-restrict/);
    assert.match(step, /if dpkg-query -L apparmor \| grep -Fx "\$profile" >\/dev\/null; then\s+test -f "\$profile"\s+test ! -L "\$profile"/);
    assert.match(step, /elif dpkg-query -L apparmor-profiles \| grep -Fx "\$legacy_profile" >\/dev\/null; then\s+test -f "\$legacy_profile"\s+test ! -L "\$legacy_profile"\s+sudo install -m 0644 "\$legacy_profile" "\$profile"/);
    assert.match(step, /else\s+echo "BLOCKED: packaged Bubblewrap AppArmor profile unavailable" >&2\s+false\s+fi\s+sudo apparmor_parser -r "\$profile"/);
    assert.doesNotMatch(step, /sudo apparmor_parser -r[^\n]*(?:\|\| true)/);
    assert.doesNotMatch(step, /apparmor_restrict_unprivileged_userns=0/);
    assert.match(step, /bwrap_path="\$\(command -v bwrap\)"/);
    assert.match(step, /test "\$bwrap_path" = "\/usr\/bin\/bwrap"/);
    assert.match(step, /test -x "\$bwrap_path"/);
    assert.match(step, /"\$bwrap_path" --version/);
    assert.match(step, /"\$bwrap_path" --unshare-user --uid 0 --gid 0/);
    assert.match(step, /--unshare-pid --unshare-net/);
    assert.doesNotMatch(step, /unshare_path|\/usr\/bin\/unshare/);
    assert.doesNotMatch(step, /continue-on-error/);
  }
);

test('workflow captures bounded macOS Node abort evidence only for manual diagnosis', () => {
  const workflow = source();
  assert.match(
    workflow,
    /Observe macOS Node abort boundary[\s\S]+steps\.conformance\.outcome == 'failure'[\s\S]+matrix\.os == 'macos-15'[\s\S]+github\.event_name == 'workflow_dispatch'[\s\S]+continue-on-error: true[\s\S]+report-macos-node-abort\.js/
  );
});

test(
  'diagnostic continuation cannot hide canonical conformance failure',
  () => {
    const workflow = source();

    assert.match(
      workflow,
      /id: conformance\s*\n\s+shell: bash\s*\n\s+continue-on-error: true/
    );
    assert.match(workflow, /canonical_test_exit_code=\$\?/);
    assert.match(workflow, /exit_code=\$canonical_test_exit_code.*GITHUB_OUTPUT/);
    assert.match(workflow, /exit "\$canonical_test_exit_code"/);
    assert.match(
      workflow,
      /name: Enforce canonical conformance result/
    );
    assert.match(
      workflow,
      /if: steps\.conformance\.outcome == 'failure'/
    );
    assert.match(
      workflow,
      /run: node -e "process\.exit\(1\)"/
    );
  }
);

test('machine-readable evidence retention is non-authoritative and cannot hide failure', () => {
  const workflow = source();
  const conformance = workflow.indexOf('- name: Run canonical conformance suite');
  const produce = workflow.indexOf('- name: Produce machine-readable qualification evidence');
  const upload = workflow.indexOf('- name: Retain machine-readable qualification evidence');
  const enforce = workflow.indexOf('- name: Enforce canonical conformance result');

  assert.ok(conformance >= 0 && conformance < produce);
  assert.ok(produce < upload && upload < enforce);
  assert.match(workflow.slice(produce, upload), /if: always\(\)/);
  assert.match(workflow.slice(upload, enforce), /if: always\(\)/);
  assert.match(workflow.slice(upload, enforce), /actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/);
  assert.match(workflow.slice(upload, enforce), /qualification-evidence\.json/);
  assert.match(workflow.slice(upload, enforce), /retention-days:/);
  assert.match(workflow, /CANONICAL_TEST_EXIT_CODE: \$\{\{ steps\.conformance\.outputs\.exit_code \}\}/);
  assert.match(workflow, /name: Enforce canonical conformance result/);
  assert.doesNotMatch(workflow, /permissions:[\s\S]{0,120}(?:contents|actions): write/);
});

test('canonical conformance serializes process-heavy test files', () => {
  const packageJson = JSON.parse(fs.readFileSync(
    require.resolve('../../package.json'), 'utf8'
  ));

  assert.match(packageJson.scripts.test, /--test-concurrency=1/);
});


test(
  'pull-request merge checkout receives deterministic physical branch identity',
  () => {
    const workflow = source();

    assert.match(
      workflow,
      /name: Materialize deterministic pull-request merge branch/
    );

    assert.match(
      workflow,
      /if: github\.event_name == 'pull_request'/
    );

    assert.match(
      workflow,
      /git switch -c sdo-ci-pr-merge/
    );

    assert.match(
      workflow,
      /test "\$\(git branch --show-current\)" = "sdo-ci-pr-merge"/
    );

    assert.doesNotMatch(
      workflow,
      /ref:\s*\$\{\{\s*github\.(?:head_ref|event\.pull_request\.head\.sha)/
    );
  }
);

test(
  'prerelease publication is isolated from the stable latest channel',
  () => {
    const workflow = source();

    assert.match(
      workflow,
      /npm publish --access public --provenance --tag next/
    );

    assert.doesNotMatch(
      workflow,
      /npm publish --access public --provenance\s*$/
    );
  }
);

test('every workflow action is pinned and checkout credentials are not retained', () => {
  const workflow = source();
  const actions = [...workflow.matchAll(/^\s*uses:\s*(\S+)/gm)].map((entry) => entry[1]);
  assert.equal(actions.length, 6);
  assert.ok(actions.every((entry) => /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(entry)));
  const checkouts = [...workflow.matchAll(/uses: actions\/checkout@[0-9a-f]{40}[^\n]*\r?\n\s+with:\r?\n\s+persist-credentials: false/g)];
  assert.equal(checkouts.length, 2);
});

test('qualification evidence uses observed checkout SHA rather than a second copy of expected SHA', () => {
  const workflow = source();
  const observation = workflow.indexOf('- name: Observe physical qualification checkout');
  const producer = workflow.indexOf('- name: Produce machine-readable qualification evidence');
  assert.ok(observation >= 0 && observation < producer);
  const step = workflow.slice(observation, producer);
  assert.match(step, /id: observed_checkout/);
  assert.match(step, /if: always\(\)/);
  assert.match(step, /git rev-parse --verify 'HEAD\^\{commit\}'/);
  assert.match(step, /test "\$checked_out_sha" = "\$EXPECTED_TARGET_SHA"/);
  assert.match(step, /echo "sha=\$checked_out_sha" >> "\$GITHUB_OUTPUT"/);
  assert.match(workflow, /CHECKED_OUT_SHA: \$\{\{ steps\.observed_checkout\.outputs\.sha \}\}/);
});

test('known high and critical npm vulnerabilities block the Linux security gate', () => {
  const workflow = source();
  const start = workflow.indexOf('- name: Audit locked npm dependency vulnerabilities');
  const end = workflow.indexOf('- name: Observe physical qualification checkout');
  assert.ok(start >= 0 && start < end);
  const step = workflow.slice(start, end);
  assert.match(step, /if: always\(\) && matrix\.os == 'ubuntu-latest'/);
  assert.match(step, /run: npm audit --omit=dev --audit-level=high --json/);
  assert.doesNotMatch(step, /continue-on-error|\|\| true/);
});
