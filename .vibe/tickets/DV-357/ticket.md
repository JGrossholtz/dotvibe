---
schema_version: 1
id: DV-357
title: Validate reviewed drafts unchanged and discuss targeted updates
kind: task
type: feature
parent: null
depends_on:
- DV-356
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
  work_branch: dotvibe/DV-357
  pull_request: null
specs:
- SPEC-DOCREV-001
- SPEC-TRC-001
- SPEC-DV-001
spec_revisions:
  SPEC-DOCREV-001: 3
  SPEC-TRC-001: 2
  SPEC-DV-001: 5
requirements:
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
deliverable: Validate reviewed drafts unchanged and discuss targeted updates.
agentic_tests:
- AG-357
execution: implement
---

# Validate reviewed drafts unchanged and discuss targeted updates

An owner who already read the discovery draft should never need to authorize another model pass to approve it. Let the owner discuss a question or explicitly request a focused change independently.

## Acceptance criteria

The owner can validate the exact saved draft without a provider call. Stale or dirty work is rejected. Questions cannot change files. Only requested updates can produce a new candidate, which requires fresh validation. Preserve the thread and private revision history.

## Functional check

Read the draft and validate it. Compare each committed blob with the original file and check the provider call count. In another trial ask a question, request a targeted correction, reopen the chat, inspect the new candidate and validate it.

See [AG-357](../../tests/agentic/AG-357.yaml) and [ADR-35](../../docs/arch/adr-35-project-discovery.md).
