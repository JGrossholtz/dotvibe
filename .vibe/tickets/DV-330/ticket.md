---
schema_version: 1
id: DV-330
title: Assign any project agent to any stage
kind: task
type: feature
parent: null
depends_on:
- DV-329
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
  work_branch: dotvibe/DV-330
  pull_request: null
specs:
- SPEC-AGP-001
- SPEC-CTX-001
spec_revisions:
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
requirements:
- REQ-AGP-001
- REQ-AGP-002
- REQ-AGP-003
- REQ-AGP-004
- REQ-CTX-001
- REQ-CTX-002
tests:
- MT-AGP-001
- MT-AGP-002
- MT-AGP-003
- MT-AGP-004
- MT-CTX-001
- MT-CTX-002
deliverable: Assign any project agent to any stage.
agentic_tests:
- AG-330
execution: implement
---

# Assign any project agent to any stage

The owner needs the Spec analyst on Validation to assess the candidate and wants to choose any agent for any stage.

## Acceptance criteria

Every standard project stage accepts any registered agent through the editor and session board. Non-executing assignments provide advice only. Validation can reuse the verified Spec conversation on the same ticket. Independent review, human decisions, scripts and terminal states retain their authority.

## Functional check

Assign Validation to the Spec analyst from the session board. Save a validation prompt and request advice on a disposable candidate. Verify session continuity and the unchanged human gate. Move another stage using its editor and remove its advisor.

See [AG-330](../../tests/agentic/AG-330.yaml) and [ADR-33](../../docs/arch/adr-33-stage-settings.md).
