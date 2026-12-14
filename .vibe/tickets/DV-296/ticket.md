---
schema_version: 1
id: DV-296
title: Choose a task type and an existing or new version in the local viewer
kind: task
type: feature
parent: null
depends_on:
- DV-209
- DV-231
- DV-232
- DV-003
- DV-285
- DV-295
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
  work_branch: dotvibe/DV-296
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-PLAN-001
- SPEC-REL-001
- SPEC-BLG-001
- SPEC-ROAD-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-PLAN-001: 2
  SPEC-REL-001: 2
  SPEC-BLG-001: 3
  SPEC-ROAD-001: 2
requirements:
- DV-TKT-01
- DV-TKT-05
- DV-UI-01
- REQ-PLAN-005
- REQ-REL-001
- REQ-REL-002
- REQ-BLG-001
- REQ-BLG-004
- REQ-ROAD-002
- REQ-ROAD-003
tests:
- AT-03
- AT-12
- MT-TKT-005
- MT-PLAN-002
- MT-REL-001
- MT-BLG-001
- MT-BLG-004
- MT-BLG-005
- MT-BLG-006
- MT-ROAD-002
- MT-ROAD-003
deliverable: A local user can create a typed task and select or define its target version without losing
  the draft or filling in assignment or decision scheduling fields.
agentic_tests:
- AG-296
execution: implement
---

# Choose a task type and an existing or new version in the local viewer

A local user can create a typed task and select or define its target version without losing the draft or filling in assignment or decision scheduling fields.

Follow the [owner-requested preview amendment](intake.md). It identifies the affected assignment and deadline expectations of earlier procedures. Preserve their historical results and the underlying records. Keep general release acceptance open.

## Acceptance criteria

New task offers the supported types and saves the selected type and workflow. Target version lists the available versions, Unscheduled and a final New version option even in an empty project. A successful creation selects the new version. Cancellation or an error preserves the original task draft and selection. Existing assignments and decision deadlines do not appear in local ticket controls, filters or inbox entries. Preserve stored values, deadline-independent artifact expiry and permissions. Version planning must leave Git targets and tested changes intact.

## Functional check

- Open a regular project with assigned and unassigned cards, a dated decision and a prototype. Check the board, backlog, task details and inbox on desktop and phone. Confirm old assignment and date data survive. Check the remaining filters and open a pending decision.
- Create a bug and a documentation task in Print Studio. Verify the supported types, workflow, priority, branch and persisted backlog cards after reload. Confirm a typed ticket can actually enter Spec without starting an agent. Check the regular project and the dedicated prototype path.
- Use the target version menu with no versions and with existing, unranked and frozen versions. Cancel, try a duplicate and then save a new version while retaining the task draft. Check the selected target, version record and task after reload. Confirm that editing a version suggestion never changes the chosen Git branch.
- In a disposable offline print project, verify that the version and its ranking stay outside the tested change. Exercise the local delivery checks with simulated owner events. Confirm unrelated files or requests still block unintended work.

Retain evidence as specified by [AG-296](../../tests/agentic/AG-296.yaml).
