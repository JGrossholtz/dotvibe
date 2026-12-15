---
schema_version: 1
id: DV-342
title: Give specification markers stable numbers and readable paths
kind: task
type: feature
parent: null
depends_on:
- DV-340
- DV-341
- DV-327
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
  work_branch: dotvibe/DV-342
  pull_request: null
specs:
- SPEC-DOC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-DOC-001
- REQ-DOC-002
- DV-SDD-04
- DV-SDD-02
- DV-SDD-01
- DV-SDD-03
tests:
- MT-DOC-001
- AT-05
deliverable: Give specification markers stable numbers and readable paths.
agentic_tests:
- AG-342
execution: implement
---

# Give specification markers stable numbers and readable paths

The owner accepted separate automatic SPEC and REQ sequences, at least four digits, with readable hierarchical English names inside brackets. Keep the numeric key across renames and moves.

## Acceptance criteria

Generate unique project numbers without recycling removed numbers. Support specification, subspecification, requirement and subrequirement paths. Display complete bracketed markers in Markdown and keep links, repeated references, searches and prior drafts usable. The agent proposes names and the worker assigns numbers.

## Functional check

Consolidate a fixture, inspect its Markdown and architecture references, change a path and repeat. Check independent numbering, overflow beyond 9999, duplicate rejection and a legacy draft.

See [AG-342](../../tests/agentic/AG-342.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
