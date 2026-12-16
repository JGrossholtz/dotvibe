---
schema_version: 1
id: DV-353
title: Keep accepted groups when an analyst proposes an invalid name
kind: task
type: feature
parent: null
depends_on:
- DV-352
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
  work_branch: dotvibe/DV-353
  pull_request: null
specs:
- SPEC-WS-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-WS-001: 1
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
- REQ-WS-004
- REQ-TRC-005
- DV-SDD-01
- DV-INIT-03
tests:
- MT-WS-003
- MT-TRC-003
- AT-05
- AT-01
deliverable: Keep accepted groups when an analyst proposes an invalid name.
agentic_tests:
- AG-353
execution: implement
---

# Keep accepted groups when an analyst proposes an invalid name

Project discovery paused on item two of the fourth child group with an ambiguous name error. The interface reported zero requirements despite completed groups. The rejected name was discarded.

## Acceptance criteria

Explain the remaining name length after the parent prefix and let the analyst check uniqueness and format before submission. Distinguish invalid, overlong and duplicate names without disclosing rejected text. Show saved draft progress. On explicit retry reuse the overview and completed groups. Preserve scope, prompts and stable marker rules.

## Functional check

Use a long parent path and a second child exceeding its remaining length. Check normalized duplicates and malformed names. Reopen an earlier pause with accepted groups, then resume in Chromium. Verify the original branch, saved counts and provider requests.

See [AG-353](../../tests/agentic/AG-353.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
