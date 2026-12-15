---
schema_version: 1
id: DV-336
title: Browse the discovery draft in Specs without adopting it
kind: task
type: feature
parent: null
depends_on:
- DV-233
- DV-331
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
  work_branch: dotvibe/DV-336
  pull_request: null
specs:
- SPEC-DOC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-DOC-001: 2
requirements:
- REQ-DOC-001
- REQ-DOC-002
- DV-SDD-01
tests:
- MT-DOC-001
- AT-05
deliverable: Browse the discovery draft in Specs without adopting it.
agentic_tests:
- AG-336
execution: implement
---

# Browse the discovery draft in Specs without adopting it

After analysis, the project owner sees an empty Specs screen even though the worktree contains a draft. Large flat lists of implementation observations hide the scope of each feature.

## Acceptance criteria

Specs opens the draft when the project tree is empty and keeps existing project links separate. Group earlier observations by source path and consolidated outcomes by area. Show counts, citations, original markers, revision and branch. Search and page through large groups. Opening Specs cannot approve, modify or send the draft. Reject a mismatched checkout or unsafe file.

## Functional check

Open Specs after an older audit. Expand a folder and find an observation by ID, text and file. Check a consolidated draft and switch to an existing project specification. Check a narrow viewport and a replaced draft file. Verify no provider call or project edit.

See [AG-336](../../tests/agentic/AG-336.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
