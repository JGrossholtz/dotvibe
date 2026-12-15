---
schema_version: 1
id: DV-333
title: Provide editable project agent and stage instructions
kind: task
type: feature
parent: null
depends_on:
- DV-329
- DV-330
- DV-332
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
  work_branch: dotvibe/DV-333
  pull_request: null
specs:
- SPEC-AGP-001
- SPEC-DV-001
spec_revisions:
  SPEC-AGP-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-AGP-001
- REQ-AGP-002
- REQ-AGP-004
- DV-INIT-03
tests:
- MT-AGP-001
- MT-AGP-002
- MT-AGP-004
- AT-01
deliverable: Provide editable project agent and stage instructions.
agentic_tests:
- AG-333
execution: implement
---

# Provide editable project agent and stage instructions

The owner needs consistent instructions across new projects and separate controls for shared guidance, agent roles and stage tasks.

## Acceptance criteria

Initialize four neutral profiles, a shared dotvibe guide and Markdown stage instructions. Edit the guide and roles in Configuration and stage instructions from the Kanban column. Keep custom settings and active sessions intact. Do not grant execution rights.

## Functional check

Initialize a disposable project twice. Edit the common guide and one role in Configuration, then edit Spec and an unassigned stage from Kanban. Reopen and verify the selected instructions on a fresh conversation and an existing conversation.

See [AG-333](../../tests/agentic/AG-333.yaml) and [ADR-33](../../docs/arch/adr-33-stage-settings.md).
