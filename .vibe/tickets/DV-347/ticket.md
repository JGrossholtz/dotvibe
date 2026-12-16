---
schema_version: 1
id: DV-347
title: Isolate Linux project data and reset a local trial safely
kind: task
type: feature
parent: null
depends_on:
- DV-346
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
  work_branch: dotvibe/DV-347
  pull_request: null
specs:
- SPEC-XDG-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-XDG-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-XDG-001
- REQ-XDG-002
- REQ-XDG-003
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-XDG-001
- MT-TRC-003
- AT-05
- AT-01
deliverable: Isolate Linux project data and reset a local trial safely.
agentic_tests:
- AG-347
execution: implement
---

# Isolate Linux project data and reset a local trial safely

Resolve standard Linux storage paths from the current project. Keep the existing worker override for isolated setups.

## Acceptance criteria

Configuration, persistent data and transient connections are separate. One project can restart from a clean setup without changing another repository or discarding source work.

## Functional check

Use a disposable home and two repositories with the same name. Inspect paths, restart, verify overrides and repeat the reset.

See [AG-347](../../tests/agentic/AG-347.yaml) and [SPEC-XDG-001](../../docs/specs/linux-storage.md).
