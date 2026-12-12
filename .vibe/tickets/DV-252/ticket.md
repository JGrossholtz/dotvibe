---
schema_version: 1
id: DV-252
title: Enforce approval, delegation and revocation
kind: task
type: feature
parent: DV-005
depends_on:
- DV-251
- DV-249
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
deliverable: 'Reproducible evidence: Actor, role, delegation scope and decision timeline.'
agentic_tests:
- AG-252
spec_revisions:
  SPEC-ROAD-001: 2
execution: implement
---

# Enforce approval, delegation and revocation

Delegate review on one ticket, attempt it on a second, revoke the grant and repeat via CLI and viewer. Try to act as the reviewer from an agent.

## Acceptance criteria

The authorized review is attributed to the actual delegate. Other attempts are denied and recorded. Revocation preserves history.

## Evidence to retain

Actor, role, delegation scope and decision timeline.
