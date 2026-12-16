---
schema_version: 1
id: DV-349
title: Run documentation commands from a sandboxed worktree
kind: task
type: feature
parent: null
depends_on:
- DV-348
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
  work_branch: dotvibe/DV-349
  pull_request: null
specs:
- SPEC-SBOXCLI-001
- SPEC-DOCREV-001
- SPEC-WS-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-SBOXCLI-001: 1
  SPEC-DOCREV-001: 3
  SPEC-WS-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-SBOXCLI-001
- REQ-SBOXCLI-002
- REQ-SBOXCLI-003
- REQ-WS-002
- REQ-DOCREV-001
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-SBOXCLI-001
- MT-WS-002
- MT-DOCREV-001
- MT-TRC-003
- AT-05
- AT-01
deliverable: Run documentation commands from a sandboxed worktree.
agentic_tests:
- AG-349
execution: implement
---

# Run documentation commands from a sandboxed worktree

The host CLI symlink can point outside the sandbox. Supply the executable and teach agents to navigate the checkout documentation.

## Acceptance criteria

All four queries use the granted checkout without granting host CLI control or changing approved provider permissions.

## Functional check

Follow MT-SBOXCLI-001. Verify prompts, packaged executables and permissions offline.

See [AG-349](../../tests/agentic/AG-349.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
