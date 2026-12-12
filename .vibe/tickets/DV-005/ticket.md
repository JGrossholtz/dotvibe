---
schema_version: 1
id: DV-005
title: Manage users, roles and permissions
kind: epic
type: feature
parent: null
depends_on: []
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
deliverable: Identity registry, role policies and auditable reviews
children:
- DV-251
- DV-252
agentic_tests:
- AG-251
- AG-252
spec_revisions:
  SPEC-ROAD-001: 2
execution: track
---

# Manage users, roles and permissions

Define local and linked identities, project memberships, role grants and per-transition authorization. Support independent review, revocation and recorded delegation.

## Acceptance criteria

Revoke a reviewer’s grant. Reject a subsequent approval and an agent claiming the same identity. Preserve earlier decisions and require fresh approval after a relevant change.

## Scheduling decision

R1 supports a configured local identity. R2 adds project membership, roles and enforceable permissions. Keep the assigned person separate from the selected worker.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
