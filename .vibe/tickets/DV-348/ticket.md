---
schema_version: 1
id: DV-348
title: Explore and review documentation with the project analyst
kind: task
type: feature
parent: null
depends_on:
- DV-347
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
  work_branch: dotvibe/DV-348
  pull_request: null
specs:
- SPEC-DOCREV-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOCREV-001: 2
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-DOCREV-001
- REQ-DOCREV-002
- REQ-DOCREV-003
- REQ-DOCREV-004
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-DOCREV-001
- MT-TRC-003
- AT-05
- AT-01
deliverable: Explore and review documentation with the project analyst.
agentic_tests:
- AG-348
execution: implement
---

# Explore and review documentation with the project analyst

The analyst uses documentation tools to author and check changes. The owner explores both trees and decides in Project init.

## Acceptance criteria

A clean private candidate can be corrected in the same session and validated by its SHA without touching the target.

## Functional check

Follow MT-DOCREV-001 in a disposable project. Verify that only the owner may decide and the old commit cannot be approved after a correction.

See [AG-348](../../tests/agentic/AG-348.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
