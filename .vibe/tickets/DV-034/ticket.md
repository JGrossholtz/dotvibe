---
schema_version: 1
id: DV-034
title: Keep useful agent context across steps
kind: epic
type: feature
parent: null
depends_on: []
target_version: VER-001
priority: P1
stage: backlog
status: planned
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
- SPEC-CTX-001
requirements:
- REQ-CTX-001
- REQ-CTX-002
- REQ-CTX-003
- REQ-CTX-004
tests:
- MT-CTX-001
- MT-CTX-002
- MT-CTX-003
- MT-CTX-004
deliverable: Session policies, scoped handoffs and a comparison of rework and cost
children:
- DV-212
- DV-213
- DV-214
agentic_tests:
- AG-212
- AG-213
- AG-214
spec_revisions:
  SPEC-CTX-001: 3
execution: track
---

# Keep useful agent context across steps

Preserve compatible implementation sessions across test failures. Use independent review, a portable handoff and a measured fallback when the original session cannot resume.

## Acceptance criteria

Use the same implementation session for a compatible fix. Repeat after changing worker and after a material spec edit. Verify a fresh independent reviewer receives only relevant evidence. Compare both approaches on dotvibe changes.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
