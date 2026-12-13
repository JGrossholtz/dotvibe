---
schema_version: 1
id: DV-224
title: Validate proposed transitions and record attempts
kind: task
type: feature
parent: DV-030
depends_on:
- DV-221
- DV-215
target_version: VER-001
priority: P1
stage: spec
status: awaiting_review
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-224
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-05
tests:
- AT-06
- AT-11
- MT-LOT-042
deliverable: 'Reproducible evidence: Transition journal with duplicate and blocked outcomes.'
agentic_tests:
- AG-224
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Validate proposed transitions and record attempts

Submit a valid completion twice, a failed test and an attempted human approval from an agent.

## Acceptance criteria

One completion is applied. The failure follows its configured exit. The false approval is rejected. Each attempt identifies actor, run, time, revisions and evidence.

## Evidence to retain

Transition journal with duplicate and blocked outcomes.
