---
schema_version: 1
id: DV-209
title: Create typed cards with explicit Git targets
kind: task
type: feature
parent: DV-107
depends_on:
- DV-207
target_version: VER-001
priority: P1
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-209
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-TKT-01
- DV-TKT-06
- DV-UI-01
tests:
- AT-03
- AT-12
- MT-LOT-047
deliverable: 'Reproducible evidence: Per-platform board snapshot, ticket fields and ref check.'
agentic_tests:
- AG-209
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Create typed cards with explicit Git targets

On each supported OS create a feature on origin/release and a bug on origin/main. Remove the release ref before starting work.

## Acceptance criteria

Both cards keep their type, version and priority after reload. The missing target blocks branch creation. Report any untested OS as blocked.

## Evidence to retain

Per-platform board snapshot, ticket fields and ref check.
