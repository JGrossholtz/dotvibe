---
schema_version: 1
id: DV-276
title: Clarify completion and reopening for manual workflows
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
  work_branch: dotvibe/DV-276
  pull_request: null
specs:
- SPEC-UI-001
- SPEC-PROTO-001
requirements:
- REQ-GRAPH-003
- REQ-GRAPH-004
- REQ-PROTO-005
- REQ-PROTO-006
tests:
- MT-GRAPH-003
- MT-GRAPH-004
- MT-PROTO-004
- MT-PROTO-005
deliverable: A reviewed rule for reopening and an explicit completion path across workflow boundaries
agentic_tests:
- AG-276
spec_revisions:
  SPEC-UI-001: 5
  SPEC-PROTO-001: 2
execution: review
---

# Clarify completion and reopening for manual workflows

The [prototype workflow](../../workflows/prototype.yaml) can reopen from abandonment and migrate to standard-sdd. It has no terminal stage or retry limits. [The editor rules](../../docs/specs/viewer.md#req-graph-003--model-returns-and-abandonment) require terminal abandonment, bounded loops and a reachable completion. Resolve this before DV-218 validates the prototype route. Related work includes DV-202 and DV-205.

## Proposed clarification for review

For REQ-GRAPH-003, end the current visit on abandonment. Preserve the reason, evidence and files. Only a separate, explicit reopen command may start a new manual visit on the same ID. Apply finite transition limits within a visit. Reopening confers no delivery credit.

For REQ-GRAPH-004, count a reachable, explicitly confirmed handoff as a route to completion only if its pinned destination workflow has a verified path to completion with the required gates. Reject missing destinations, cycles with no exit and implicit approval. Handoff alone cannot mark work done.

## Acceptance criteria

Compare both proposed rules with REQ-PROTO-005 and REQ-PROTO-006. Record the human decision and exact revisions. On approval, update the affected pins, graph checks and prototype definition through a reviewed revision. Keep active tickets pinned until explicit migration. On rejection, keep the baseline unchanged and record the remaining conflict. A pending decision leaves activation of the conflicting draft unresolved.

## Revision prepared

The project owner [selected the rule](messages/msg-276-rule-decision.md) on the original proposal. The [proposed wording, graph and acceptance exercises](revision.md) remain open for review. Keep the current files and activation gates in effect. DV-218 will exercise the graph validator. DV-204 covers selective integration and DV-205 covers workflow restoration.
