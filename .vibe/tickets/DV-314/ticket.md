---
schema_version: 1
id: DV-314
title: Name ticket branches from the first Spec response
kind: task
type: feature
parent: null
depends_on:
- DV-201
- DV-308
- DV-313
target_version: VER-001
priority: P0
stage: dev
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-314
  pull_request: null
specs:
- SPEC-PLAN-001
- SPEC-WTC-001
spec_revisions:
  SPEC-PLAN-001: 2
  SPEC-WTC-001: 1
requirements:
- REQ-PLAN-006
- REQ-WTC-001
tests:
- MT-PLAN-002
- MT-WTC-001
deliverable: The Spec analyst chooses a readable work branch during its first response, with a 30-character
  maximum including the namespace.
agentic_tests:
- AG-314
execution: implement
---

# Name ticket branches from the first Spec response

The Spec analyst chooses a readable work branch during its first response, with a 30-character maximum including the namespace.

Create a short title-derived work branch before provider access. Apply the first validated analyst name locally. Preserve the target, checkout registration, branch history and active session across restore. Leave older worktrees on their registered branches.

## Acceptance criteria

The first successful analyst response names the branch. Both Git and the portable record agree across restart and existing siblings keep their refs. Repeated turns preserve the final name.

## Functional check

- Start Spec and observe a short provisional branch and a valid first analyst name.
- Verify the checked-out branch, max length, unchanged target and checkout identity, and collision handling.
- Restart and send a clarification to confirm the same branch and conversation continue.

Retain evidence as specified by [AG-314](../../tests/agentic/AG-314.yaml).
