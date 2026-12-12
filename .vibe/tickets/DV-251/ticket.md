---
schema_version: 1
id: DV-251
title: Resolve membership and role grants
kind: task
type: feature
parent: DV-005
depends_on:
- DV-224
target_version: VER-002
priority: P0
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
- SPEC-ROAD-001
requirements:
- REQ-ROAD-005
tests:
- MT-ROAD-005
deliverable: 'Reproducible evidence: Redacted membership and authorization matrix.'
agentic_tests:
- AG-251
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Resolve membership and role grants

Register an administrator, contributor and reviewer with distinct local and linked identities. Give two members the same display name.

## Acceptance criteria

Assignments resolve by stable identity. The contributor cannot grant roles or inherit another member's permissions by name.

## Evidence to retain

Redacted membership and authorization matrix.
