---
schema_version: 1
id: DV-245
title: Assemble a bounded ticket context
kind: task
type: feature
parent: DV-030
depends_on:
- DV-221
- DV-233
target_version: VER-001
priority: P1
stage: backlog
status: planned
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: null
  target_branch: main
  work_branch: null
  pull_request: null
specs:
- SPEC-DV-001
requirements:
- DV-SDD-03
tests:
- AT-05
deliverable: 'Reproducible evidence: Sanitized manifest of included and omitted paths.'
agentic_tests:
- AG-245
spec_revisions:
  SPEC-DV-001: 5
execution: implement
---

# Assemble a bounded ticket context

Select one ticket with a linked spec, test and architecture block. Include an unrelated sibling ticket and private session fixture.

## Acceptance criteria

The input includes project, role, ticket editing instructions and relevant source references. It excludes unrelated messages and private handles.

## Evidence to retain

Sanitized manifest of included and omitted paths.
