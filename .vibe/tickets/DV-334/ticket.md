---
schema_version: 1
id: DV-334
title: Review and edit project analyst instructions in Project init
kind: task
type: feature
parent: null
depends_on:
- DV-331
- DV-332
- DV-333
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
  work_branch: dotvibe/DV-334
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
deliverable: Review and edit project analyst instructions in Project init.
agentic_tests:
- AG-334
execution: implement
---

# Review and edit project analyst instructions in Project init

The owner needs to see how discovery derives requirements and set project-specific instructions without disrupting an active analysis.

## Acceptance criteria

Project init shows the editable project brief and precise instructions for the analysis phases. A reviewed save affects later runs, including consolidation, while active or paused runs retain their own prompt. Show which completed units advance the counters.

## Functional check

Review the instructions, change the brief and start a synthetic analysis. Change the brief again while paused. Resume and compare the captured input with a separate consolidation. Verify that opening and saving do not send a turn.

See [AG-334](../../tests/agentic/AG-334.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
