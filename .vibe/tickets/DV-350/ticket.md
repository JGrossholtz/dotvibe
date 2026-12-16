---
schema_version: 1
id: DV-350
title: Restore Codex tool access for project analysis
kind: task
type: bug
parent: null
depends_on:
- DV-349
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
  work_branch: dotvibe/DV-350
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
- DV-AGT-01
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-002
- MT-WS-003
- AT-07
- MT-TRC-003
- AT-05
- AT-01
deliverable: Restore Codex tool access for project analysis.
agentic_tests:
- AG-350
execution: implement
---

# Restore Codex tool access for project analysis

The full-worktree analyst paused with no main goals after one model call and no tool calls. The installed Codex CLI routes Sol calls through its companion executable. Disabling it prevents the call from reaching the worker.

## Acceptance criteria

Let the bundled bridge forward approved tools without enabling a native shell. Check helper identity and preserve explicit resume on the original worktree. Never accept an empty overview.

## Functional check

Verify MT-WS-003 with an offline tool bridge. Reject a changed helper. Resume a paused overview and verify the original branch, scope and evidence.

See [AG-350](../../tests/agentic/AG-350.yaml) and [ADR-37](../../docs/arch/adr-37-agent-workspaces.md).
