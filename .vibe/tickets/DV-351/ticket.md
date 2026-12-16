---
schema_version: 1
id: DV-351
title: Align the project analysis controls and show a distinct pause state
kind: task
type: bug
parent: null
depends_on:
- DV-345
- DV-346
- DV-350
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
  work_branch: dotvibe/DV-351
  pull_request: null
specs:
- SPEC-WS-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-WS-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-WS-002
- REQ-WS-004
- DV-UI-03
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-002
- MT-WS-003
- AT-12
- MT-TRC-003
- AT-05
- AT-01
deliverable: Align the project analysis controls and show a distinct pause state.
agentic_tests:
- AG-351
execution: implement
---

# Align the project analysis controls and show a distinct pause state

The review dialog centers the access checkbox above its caption. Long paths wrap awkwardly and a paused run shows the success icon.

## Acceptance criteria

Place each checkbox beside its clickable label. Keep prompts, paths and actions readable at desktop and mobile widths. Show a pause icon when the analyst is paused.

## Functional check

In Chromium open Review analysis, toggle the worktree label, expand a prompt and check the dialog at 1280 and 360 pixels. Cancel without starting an analysis. Verify the paused state with a fixture.

See [AG-351](../../tests/agentic/AG-351.yaml) and [ADR-37](../../docs/arch/adr-37-agent-workspaces.md).
