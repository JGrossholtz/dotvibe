---
schema_version: 1
id: DV-343
title: Prepare named worktrees and share the project commit guide
kind: task
type: feature
parent: null
depends_on:
- DV-342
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
  work_branch: dotvibe/DV-343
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
- REQ-WS-001
- REQ-WS-003
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-001
- MT-TRC-003
- AT-05
- AT-01
deliverable: Prepare named worktrees and share the project commit guide.
agentic_tests:
- AG-343
execution: implement
---

# Prepare named worktrees and share the project commit guide

Keep checkout names readable and provide the project commit rules to each agent.

## Acceptance criteria

Opening a ticket creates a safe title-based worktree. Repeat visits preserve its identity. The guide explains the language, message limits and links.

## Functional check

Open two same-title tickets, reopen the first and inspect the agent instructions.

See [AG-343](../../tests/agentic/AG-343.yaml) and [SPEC-WS-001](../../docs/specs/agent-workspaces.md).
