---
schema_version: 1
id: DV-352
title: Verify analyst source citations against pinned Git files
kind: task
type: bug
parent: null
depends_on:
- DV-350
- DV-351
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
  work_branch: dotvibe/DV-352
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
deliverable: Verify analyst source citations against pinned Git files.
agentic_tests:
- AG-352
execution: implement
---

# Verify analyst source citations against pinned Git files

Full-worktree discovery rejected the first citation after 45 tool calls. The rejected answer was discarded. A local reproduction confirmed that the content filter also prevented line checks on eligible implementation files with credential-like expressions.

## Acceptance criteria

Check the exact Git object locally without sending its content. Keep scope and source filters intact, reject missing or invalid lines, normalize known worktree prefixes and give the analyst a location check before submission. Preserve the existing checkout and the explicit retry.

## Functional check

Run MT-WS-003 with an eligible file containing a credential-like variable. Verify the citation without revealing the file. Reject excluded paths and invalid lines. Resume on the same checkout.

See [AG-352](../../tests/agentic/AG-352.yaml) and [ADR-37](../../docs/arch/adr-37-agent-workspaces.md).
