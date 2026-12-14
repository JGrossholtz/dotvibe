---
schema_version: 1
id: DV-294
title: Review and run a project deployment script with ordered steps
kind: task
type: feature
parent: null
depends_on:
- DV-221
- DV-283
- DV-293
target_version: VER-001
priority: P0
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
  work_branch: dotvibe/DV-294
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-01
- DV-FLOW-02
- DV-FLOW-03
- DV-FLOW-05
- DV-FLOW-06
- DV-UI-03
- DV-WRK-02
- DV-NFR-02
- DV-NFR-04
- DV-NFR-05
- REQ-TRC-003
- REQ-TRC-004
tests:
- AT-06
- AT-09
- AT-11
- AT-12
- MT-TRC-002
- MT-TRC-003
deliverable: A project owner can edit the local deployment plan, review the steps and scripts before authorizing
  them and see the result of each action on the ticket.
agentic_tests:
- AG-294
execution: implement
---

# Review and run a project deployment script with ordered steps

A project owner can edit the local deployment plan, review the steps and scripts before authorizing them and see the result of each action on the ticket.

Implement the [controlled deployment proposal](deployment.md) in the [print project](../DV-280/route.md). Keep the existing route and checks through Human validation. Allow edits in a local project folder without changing the product or the reviewed code. No network target, account or release service is in scope.

## Acceptance criteria

The owner can see what deployment will do, in what order and where. An explicit decision on the exact plan, scripts and integrated revision runs the scripts in isolation, stops on failure, performs at most one local push and verifies the delivered commit before Done. Record the steps and their outcomes. A changed input, duplicate command or worker restart cannot cause an unreviewed delivery. Older projects keep their reviewed route.

## Functional check

- Initialize a disposable project. Inspect the plan, location, ordered steps, scripts and effects from the board. Have the synthetic owner reach Human validation and Merge. Confirm that deployment waits for its own decision and that the destination remains empty. Review the same plan on a narrow screen.
- Add a check to the plan, exercise stale approval after editing the YAML or a script and run a failing step. Observe the status of every step and the unchanged destination. Change the script and confirm the revised plan. Verify the local commit against the target, receipt, branch history and ticket after restarting. Challenge repeated and concurrent commands.
- Use controlled failure fixtures. Try an unapproved caller, unexpected fields, an invalid destination and linked or missing inputs. Test isolated execution without worker credentials or a shell. Confirm no automatic retry after interruption. Check a pending Git write and a lost receipt. Existing projects must retain their route.

Retain evidence as specified by [AG-294](../../tests/agentic/AG-294.yaml).
