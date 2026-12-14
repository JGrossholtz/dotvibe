---
schema_version: 1
id: DV-290
title: Verify generated test results on Node 22 and 24
kind: task
type: bug
parent: null
depends_on:
- DV-250
- DV-282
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
  work_branch: dotvibe/DV-290
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-02
- DV-NFR-05
- REQ-TRC-004
tests:
- AT-06
- AT-11
- MT-TRC-003
deliverable: A user on Node 22 or 24 can follow a sample ticket from generated tests to review without
  losing a valid result.
agentic_tests:
- AG-290
execution: implement
---

# Verify generated test results on Node 22 and 24

A user on Node 22 or 24 can follow a sample ticket from generated tests to review without losing a valid result.

The same isolated module on [DV-289](../DV-289/ticket.md) passed under Node 22.22.1 and stopped under Node 24.22.3. The second runtime returned a human-readable report while the worker required TAP. The package supports both runtimes. Keep the [DV-288 execution boundary](../../docs/arch/adr-29-workflow-agents.md) and the existing [Git gates](../DV-280/route.md). This correction needs only the offline test transport. The real provider exercise remains separate.

## Acceptance criteria

A valid focused or global run has a verifiable report on either runtime. Record the command used, runtime, counts, tree and outcome. A failed assertion stays a failure. Missing, incomplete or skipped checks cannot advance a ticket. Keep the original isolation limits and the command for unrelated checks.

## Functional check

- Under each runtime, exercise a proposed change with unit, integration and system checks. Verify the reported command and runtime for a failing baseline, a passing candidate and a full run with compatibility checks. Compare the observed names, totals, tree and result.
- Try an incomplete or skipped check. Verify that missing evidence never passes. Check the restricted process and compare an ordinary project check with its previous command and access restrictions.
- Work through a change and independent correction on the networkless test transport. Verify that only current evidence opens Merge. Compare revisions and local refs before and after the exercise. Distinguish the simulated roles from the real Node test processes.

Retain the observations listed in [AG-290](../../tests/agentic/AG-290.yaml).
