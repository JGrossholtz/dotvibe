---
schema_version: 1
id: DV-317
title: Review technical prerequisites before creating epic tickets
kind: task
type: feature
parent: null
depends_on:
- DV-315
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
  work_branch: dotvibe/DV-317
  pull_request: null
specs:
- SPEC-PLAN-001
spec_revisions:
  SPEC-PLAN-001: 2
requirements:
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
- REQ-PLAN-005
- REQ-PLAN-006
tests:
- MT-PLAN-001
- MT-PLAN-002
deliverable: Review the functional split in Architecture, approve technical tasks and dependencies, and start ready children.
agentic_tests:
- AG-317
execution: implement
---

# Review technical prerequisites before creating epic tickets

The owner needs to distinguish user outcomes from shared implementation prerequisites. Keep limited requests in the regular Spec flow. For a broad request, review functional scope in Spec, then review the whole plan in Architecture before creating any tickets.

## Acceptance criteria

- The owner can revise functional tickets before sending them to Architecture. No children or implementation commits exist yet.
- The configured architect explains any shared technical work and its consumers in chat. The owner can discuss, edit, add or remove technical tasks and review dependencies. A manual Architecture stage remains manual.
- Only a current, acyclic, complete plan can convert the parent and create linked backlog tickets. An exact retry is safe. Preserve the thread, epic color, target versions and functional scope.
- A reviewed technical child can start directly in Architecture with its approved goal and acceptance criteria. Functional children start in Spec. Verify each integration against the actual target before starting dependents.

See [AG-317](../../tests/agentic/AG-317.yaml). DV-219 retains broader planning, CLI parity and workflow coverage.
