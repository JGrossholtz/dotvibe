---
schema_version: 1
id: DV-332
title: Separate project setup and agent settings in Configuration
kind: task
type: feature
parent: null
depends_on:
- DV-330
- DV-331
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
  work_branch: dotvibe/DV-332
  pull_request: null
specs:
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-TRC-003
- AT-05
- AT-01
deliverable: Separate project setup and agent settings in Configuration.
agentic_tests:
- AG-332
execution: implement
---

# Separate project setup and agent settings in Configuration

The owner needs direct access to initialization and agent settings from Configuration.

## Acceptance criteria

Project init includes the project scope, analyst model, effort and analysis progress per DV-335. Agents includes ticket sessions and Markdown editors. Switching tabs preserves pending edits and never starts a run.

## Functional check

Open Configuration, change the conversation language, navigate to Agents by keyboard and open Agent files. Return to General and check the pending value. Save analyst settings under Project init and reopen Configuration.

See [AG-332](../../tests/agentic/AG-332.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
