---
schema_version: 1
id: DV-345
title: Build functional requirements from the project architecture
kind: task
type: feature
parent: null
depends_on:
- DV-344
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
  work_branch: dotvibe/DV-345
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
- REQ-WS-004
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-003
- MT-TRC-003
- AT-05
- AT-01
deliverable: Build functional requirements from the project architecture.
agentic_tests:
- AG-345
execution: implement
---

# Build functional requirements from the project architecture

Start with technical blocks and main user outcomes. Expand each into child requirements and documented interfaces.

## Acceptance criteria

Generated documents link an architecture overview, UML, protocols and functional parents to child requirements with evidence.

## Functional check

Analyze a fixture, inspect links and reject an empty result.

See [AG-345](../../tests/agentic/AG-345.yaml) and [SPEC-WS-001](../../docs/specs/agent-workspaces.md).
