---
schema_version: 1
id: DV-335
title: Keep project analyst settings in Project init
kind: task
type: feature
parent: null
depends_on:
- DV-332
- DV-334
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
  work_branch: dotvibe/DV-335
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-WRK-01
- DV-AGT-01
- DV-INIT-03
tests:
- AT-09
- AT-07
- AT-01
deliverable: Keep project analyst settings in Project init.
agentic_tests:
- AG-335
execution: implement
---

# Keep project analyst settings in Project init

The owner wants to choose the discovery model and effort next to the instructions and scope. This supersedes the earlier placement in Agents.

## Acceptance criteria

Only Project init contains the analyst connection, catalog, model, effort and save controls. The setup shortcut opens this tab. The selected defaults survive navigation and reload without starting an analysis. Agents keeps ticket sessions and files.

## Functional check

Start with no model and choose Set up analysis. Enable a fixture model. With two declared models, change the selection and effort, visit Agents and return. Save, reload and inspect the analysis review before starting.

See [AG-335](../../tests/agentic/AG-335.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
