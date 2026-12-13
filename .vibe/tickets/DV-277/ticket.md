---
schema_version: 1
id: DV-277
title: Clarify correction after a candidate approval expires in Merge
kind: task
type: documentation
parent: null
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
  work_branch: dotvibe/DV-277
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-UI-001
requirements:
- DV-GH-02
- DV-FLOW-05
- DV-FLOW-06
- REQ-GRAPH-003
tests:
- AT-06
- AT-10
- MT-GRAPH-003
deliverable: A reviewed return rule that prevents both stale integration and accidental repetition of an external effect
agentic_tests:
- AG-277
spec_revisions:
  SPEC-DV-001: 5
  SPEC-UI-001: 5
execution: review
---

# Clarify correction after a candidate approval expires in Merge

The [standard workflow](../../workflow.yaml) provides a return to Fix from Review and Validation. Once the person approves a change, Merge has only `merged → done`. [DV-249](../DV-249/ticket.md) must invalidate an affected approval on drift. The pinned graph cannot then reach fresh checks through a declared exit. The issue is visible from the graph alone. It does not depend on executing an integration.

## Proposed addition to DV-GH-02 and DV-FLOW-05

When a reviewed candidate or required evidence changes before integration, keep the old decision for audit and make it unusable. If no external effect is pending or uncertain, offer the person a reasoned `candidate_changed → fix` return from Merge. Start a new visit within both retry limits. Preserve the worktree and evidence. Require a current check, fresh review and new explicit human approval before another manual integration request.

If a target has moved, reconcile the target and resulting diff before checking a replacement candidate. A temporary checkout alone may delay the action without invalidating the decision. If any write may already have occurred, require reconciliation first. A verified completed effect can finish recording its original receipt. Neither retry nor return may undo that effect or perform another write automatically. See [DV-248](../DV-248/ticket.md) for paired repositories.

## Acceptance criteria

Compare the proposed exit with [the pinned graph rules](../../docs/specs/viewer.md#req-graph-003--model-returns-and-abandonment). Exercise changed code, missing evidence, temporary occupancy, an ambiguous write and a visit ceiling. Confirm that none can authorize a write to an unreviewed candidate. Record the owner's disposition against this exact proposal before revising requirements or publishing a workflow. Preserve active pins until an explicit migration. [DV-218](../DV-218/ticket.md) can simulate any accepted graph revision without touching Git.
