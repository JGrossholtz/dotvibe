---
schema_version: 1
id: DV-269
title: Evaluate structured runner requests
kind: task
type: feature
parent: DV-104
depends_on:
- DV-228
target_version: VER-004
priority: P3
stage: backlog
status: exploratory
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-AGT-06
tests:
- MT-LOT-044
deliverable: 'Reproducible evidence: Adapter capability table and request outcomes.'
agentic_tests:
- AG-269
spec_revisions:
  SPEC-DV-001: 5
execution: investigate
---

# Evaluate structured runner requests

Compare a supported native approval prompt and the CLI fallback. Refuse once, then disconnect before confirming a new request.

## Acceptance criteria

No implicit authorization occurs. Report supported capabilities and the effect of disconnecting. Keep ordinary replies distinct from grants.

## Evidence to retain

Adapter capability table and request outcomes.
