---
schema_version: 1
id: DV-331
title: Consolidate source observations into functional requirements
kind: task
type: feature
parent: null
depends_on:
- DV-322
- DV-326
target_version: VER-001
priority: P1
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
  work_branch: dotvibe/DV-331
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-TRC-003
- AT-05
- AT-01
deliverable: Consolidate source observations into functional requirements.
agentic_tests:
- AG-331
execution: implement
---

# Consolidate source observations into functional requirements

A product owner needs a readable set of functional outcomes while retaining detailed observations for technical review. Reuse an existing completed analysis without scanning the code again.

## Acceptance criteria

Only independently verifiable user or external system outcomes with in-range implementation evidence receive draft IDs. Keep all observations and architecture links. Reuse a completed checkpoint after explicit review in a new worktree. Preserve old prompt bindings, progress and cancellation.

## Functional check

Analyze a feature with duplicate observations, internal details and bad citations. Compare the draft with the trace. Consolidate a saved analysis after the checkout advances. Verify the frozen revision, calls and prior files.

See [AG-331](../../tests/agentic/AG-331.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
