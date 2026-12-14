---
schema_version: 1
id: DV-315
title: Discuss an epic plan in Spec before reviewing it
kind: task
type: feature
parent: null
depends_on:
- DV-306
- DV-313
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
  work_branch: dotvibe/DV-315
  pull_request: null
specs:
- SPEC-PLAN-001
spec_revisions:
  SPEC-PLAN-001: 2
requirements:
- REQ-PLAN-002
- REQ-PLAN-003
- REQ-PLAN-004
tests:
- MT-PLAN-001
deliverable: Explain a proposed epic split and expose its child tickets in Spec chat before review.
agentic_tests:
- AG-315
execution: implement
---

# Discuss an epic plan in Spec before reviewing it

The user found that a short summary and the Review epic plan button did not explain the analyst's intended approach. A product analyst should describe plausible ways to divide or sequence broader work, explain the trade-off, recommend one, and invite questions or adjustments.

## Acceptance criteria

The Spec chat exposes the current recommendation and proposed ticket titles, goals, and prerequisites. The sample workflow accepts feedback in the same analyst session and the review dialog shows the revised draft. The review dialog remains the explicit point for approving conversion. A limited change follows the existing specification route.

## Functional check

Open a broad request. Read the proposed breakdown in the chat before opening review. Ask the analyst to prioritize a different child and drop an optional dependency. Open the review dialog and check the new order and prerequisites. Verify the parent remains a task and the backlog has no new children before explicit conversion.

Retain evidence as specified by [AG-315](../../tests/agentic/AG-315.yaml).
