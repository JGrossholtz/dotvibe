---
schema_version: 1
id: DV-248
title: Reconcile linked code and knowledge PRs
kind: task
type: feature
parent: DV-101
depends_on:
- DV-247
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
- SPEC-DV-001
requirements:
- DV-GH-03
- DV-GH-04
tests:
- AT-10
- MT-LOT-041
- MT-LOT-040
deliverable: 'Reproducible evidence: Pair of PR heads, synchronization journal and effect counts.'
agentic_tests:
- AG-248
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Reconcile linked code and knowledge PRs

Using two sandbox remotes, complete one side of an approved pair, interrupt synchronization and resume twice.

## Acceptance criteria

Partial completion remains visible until reconciliation. No duplicate merge or deployment occurs. Only durable messages reach Git.

## Evidence to retain

Pair of PR heads, synchronization journal and effect counts.
