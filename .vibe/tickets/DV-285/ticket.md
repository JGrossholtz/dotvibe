---
schema_version: 1
id: DV-285
title: Keep the current print specification and the next task visible
kind: task
type: bug
parent: null
depends_on:
- DV-284
- DV-233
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
  work_branch: dotvibe/DV-285
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-DOC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-DOC-001: 2
requirements:
- DV-TKT-01
- DV-FLOW-03
- DV-UI-02
- REQ-DOC-002
- REQ-DOC-003
tests:
- AT-03
- AT-06
- AT-12
- MT-DOC-001
- MT-DOC-002
deliverable: A person can inspect the reviewed files, follow local integration from an open Specs view
  and find a task created from that view.
agentic_tests:
- AG-285
execution: implement
---

# Keep the current print specification and the next task visible

A person can inspect the reviewed files, follow local integration from an open Specs view and find a task created from that view.

The owner wants feedback without a page refresh. An open Specs tab on f50eb884 kept showing Letter and 20 mm after merging A4 and 13 mm in the other tab. Reopening Specs showed the right revision. Saving a new task from Specs gave no route to the created card. The narrow Design view also put changes below the visible controls. Extend only the [print exercise](../DV-280/route.md) with the following proposed behavior.

## Acceptance criteria

An explicit revision stays pinned. The current reader follows local main and related records without reloading. A reviewer can reach the proposed diff and inspect both approved commits directly in the ticket. A new task becomes visible on save, independently of priority and previous filters.

## Functional check

- Open the print project in separate tabs. Keep the current Markdown open in one and a pinned revision in another. Observe the original text while a ticket changes its own branch. Confirm the working view changes only after local integration and the page remains on Markdown. Check the pinned version, comparison and related ticket.
- At 881 pixels and a narrow mobile width, reveal the proposed changes before both decisions. Inspect the exact Spec and Design commits from the ticket after both decisions. Opening a diff cannot authorize any transition.
- From Specs, create a P0 change with existing cards and a previous search. Verify its complete title, focus, stage and priority in the visible Backlog. Reopen it with the keyboard. Check that the ordinary viewer and existing projects retain their permissions and behavior.

Retain the observations listed in [AG-285](../../tests/agentic/AG-285.yaml).
