---
schema_version: 1
id: DV-300
title: Organize stages into agent sessions and create agent profiles
kind: task
type: feature
parent: null
depends_on:
- DV-297
- DV-299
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
  work_branch: dotvibe/DV-300
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
- SPEC-CTX-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
requirements:
- DV-AGT-01
- DV-NFR-04
- REQ-AGP-002
- REQ-CTX-003
tests:
- AT-07
- AT-11
- MT-AGP-002
- MT-CTX-003
deliverable: Organize stage assignments by agent and session, choose effort per stage and create reusable
  agents from Agent files.
agentic_tests:
- AG-300
execution: implement
---

# Organize stages into agent sessions and create agent profiles

Organize stage assignments by agent and session, choose effort per stage and create reusable agents from Agent files.

The existing workflow keeps its role permissions, independent review and developer continuity. Manual stages do not own an agent session.

## Acceptance criteria

The owner can create an unused compatible profile above the agent table, add an empty session, move an eligible stage by dragging or keyboard, and choose effort independently. Changes survive reload and apply to new work.

## Functional check

- Create an agent from a compatible role in Agent files and verify its Markdown and model.
- Create a session, move an eligible stage and adjust its effort. Verify the assignment after reload and restart.
- Confirm that independent review starts fresh and Human validation continues the same developer. Inspect the requested effort on a fixture turn.

Retain evidence as specified by [AG-300](../../tests/agentic/AG-300.yaml).
