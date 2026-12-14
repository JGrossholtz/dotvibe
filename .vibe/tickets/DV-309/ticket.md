---
schema_version: 1
id: DV-309
title: Show approved decisions and their commits in the ticket discussion
kind: task
type: feature
parent: null
depends_on:
- DV-304
- DV-305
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
  work_branch: dotvibe/DV-309
  pull_request: null
specs:
- SPEC-DV-001
spec_revisions:
  SPEC-DV-001: 5
requirements:
- DV-UI-01
tests:
- AT-12
deliverable: Show approved decisions as distinct messages and open their verified commits directly from
  the chat.
agentic_tests:
- AG-309
execution: implement
---

# Show approved decisions and their commits in the ticket discussion

Show approved decisions as distinct messages and open their verified commits directly from the chat.

For specification and design, the agent proposes changes and the worker commits only after the owner confirms the exact reviewed diff.

## Acceptance criteria

Decision messages remain distinguishable after restart and open the correct commit. Existing approval messages retain access to their verified history.

## Functional check

- Approve the Spec and Design proposals from the ticket workflow.
- Open each commit from its decision in chat and compare the displayed SHA and patch with Git.
- Reload the ticket and inspect an earlier decision.

Retain evidence as specified by [AG-309](../../tests/agentic/AG-309.yaml).
