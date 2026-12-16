---
schema_version: 1
id: DV-344
title: Choose the agent sandbox during project setup
kind: task
type: feature
parent: null
depends_on:
- DV-343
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
  work_branch: dotvibe/DV-344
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
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-002
- MT-TRC-003
- AT-05
- AT-01
deliverable: Choose the agent sandbox during project setup.
agentic_tests:
- AG-344
execution: implement
---

# Choose the agent sandbox during project setup

Use one owner-controlled sandbox editor at setup and under Agents.

## Acceptance criteria

Selected tools, additional directories, the checkout, main Git directory and private temporary space are accessible to the agent.

## Functional check

Configure a disposable project, reopen settings, verify shell access and isolation.

See [AG-344](../../tests/agentic/AG-344.yaml) and [SPEC-WS-001](../../docs/specs/agent-workspaces.md).
