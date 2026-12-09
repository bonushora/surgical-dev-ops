# Quickstart

Requires Node.js 24.18 or newer and Git. The command below is intended only
for users who have separately received and verified the qualified beta archive
`surgical-dev-ops-2.6.0-rc.6.tgz` in their current directory. This document
provides no public archive download or npm-registry installation path; do not
substitute another release candidate. A source checkout is not required once
the qualified archive has been supplied.

```text
npm install --global ./surgical-dev-ops-2.6.0-rc.6.tgz
surgical init --profile developer
surgical doctor
surgical start
surgical demo
```

The demo asks for an exact, disposable authorization and never touches a real
repository. Afterward, enroll a project with `surgical open /absolute/project`.
Enrollment grants no mutation authority. Stop with `surgical stop`.
