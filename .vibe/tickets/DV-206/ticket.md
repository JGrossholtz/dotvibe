---
schema_version: 1
id: DV-206
title: Preview initialization and diagnose missing tools
kind: task
type: feature
parent: DV-028
depends_on: []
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
  work_branch: dotvibe/DV-206
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-INIT-01
- DV-INIT-02
- DV-INIT-03
tests:
- AT-01
deliverable: 'Reproducible evidence: Setup plan, diagnostic codes and before and after hashes.'
agentic_tests:
- AG-206
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Preview initialization and diagnose missing tools

Use a disposable home with a missing optional runner, decline its installation, initialize twice and run Doctor.

## Acceptance criteria

The preview names the base branch and missing dependency. Declining installs nothing. The second run preserves customized files and usable tools.

## Evidence to retain

Setup plan, diagnostic codes and before and after hashes.
