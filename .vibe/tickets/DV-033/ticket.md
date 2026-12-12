---
schema_version: 1
id: DV-033
title: Explore the product and its architecture
kind: epic
type: feature
parent: null
depends_on: []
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
- SPEC-DOC-001
- SPEC-DV-001
- SPEC-ARC-001
requirements:
- REQ-DOC-001
- REQ-DOC-002
- DV-SDD-01
- REQ-ARC-001
- REQ-ARC-002
- REQ-ARC-003
- REQ-DOC-003
- REQ-DOC-004
- DV-SDD-04
- REQ-ARC-004
- REQ-ARC-005
tests:
- AT-05
- MT-DOC-001
- MT-DOC-002
- MT-ARC-001
- MT-ARC-002
deliverable: Kanban, ticket threads and linked architecture explorer
children:
- DV-233
- DV-234
- DV-235
- DV-236
agentic_tests:
- AG-233
- AG-234
- AG-235
- AG-236
spec_revisions:
  SPEC-DOC-001: 2
  SPEC-DV-001: 5
  SPEC-ARC-001: 2
execution: track
---

# Explore the product and its architecture

Read the spec tree, ticket conversations, components, interfaces and test procedures in the same project viewer.

## Acceptance criteria

Navigate by keyboard from a nested block to its contract, requirement and test. Open a related conversation and inspect a review attachment.

## Tracking only

Review the linked tasks separately. Never start a runner for this parent or count it as extra delivery. Close it only when each child has a recorded outcome and the required evidence.
