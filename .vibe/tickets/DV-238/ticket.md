---
schema_version: 1
id: DV-238
title: Track squash and backport identities
kind: task
type: feature
parent: DV-031
depends_on:
- DV-237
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
- SPEC-TRC-001
requirements:
- REQ-TRC-003
tests:
- MT-TRC-002
deliverable: 'Reproducible evidence: Mapping table and unresolved matches.'
agentic_tests:
- AG-238
spec_revisions:
  SPEC-TRC-001: 2
execution: implement
---

# Track squash and backport identities

Squash two local fixture commits, backport the result and introduce an ambiguous mapping.

## Acceptance criteria

Source, integrated and backported revisions stay distinct. Ambiguity prompts review and no deployment is inferred.

## Evidence to retain

Mapping table and unresolved matches.
