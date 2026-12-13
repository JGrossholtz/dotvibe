---
schema_version: 1
id: DV-284
title: Follow a second print request through every available control
kind: task
type: bug
parent: null
depends_on:
- DV-283
- DV-242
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
  work_branch: dotvibe/DV-284
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-I18N-001
- SPEC-CHAT-001
- SPEC-ARC-001
- SPEC-CTX-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-I18N-001: 1
  SPEC-CHAT-001: 1
  SPEC-ARC-001: 2
  SPEC-CTX-001: 3
requirements:
- DV-FLOW-03
- DV-FLOW-05
- DV-NFR-07
- REQ-I18N-001
- REQ-CHAT-001
- REQ-ARC-003
- REQ-CTX-003
tests:
- AT-06
- AT-12
- MT-I18N-001
- MT-CHAT-001
- MT-ARC-001
- MT-CTX-003
deliverable: A user can find a new print ticket, discuss the requested change without repeating an unambiguous
  title and return an implementation for a concrete revision before local integration.
agentic_tests:
- AG-284
execution: implement
---

# Follow a second print request through every available control

A user can find a new print ticket, discuss the requested change without repeating an unambiguous title and return an implementation for a concrete revision before local integration.

The complete regression run on ecd19677 exposed missing catalog checks for dynamic print labels. The print Backlog also offers release commands the scoped viewer cannot execute. The fixed route advertises a revise exit from Merge without a matching control. Complete these gaps in the [same exercise](../DV-280/route.md). Keep other projects and the configurable editor out of scope.

## Acceptance criteria

Every available action has an accurate label and a usable destination. An ambiguous request stays open for clarification. Retain unaffected interface descriptions across tickets. An explicit revision returns to the same developer and requires fresh evidence before either Git decision. Never perform a local Git action without the corresponding current decision.

## Functional check

- Check individual catalog omissions for a practice case, a test level, an editable design block and a print stage. Confirm that all shipped keys are covered and no unknown display ID appears.
- Deliver a change with a custom interface description. Create a P0 task for a new margin. Open it in Backlog and Kanban. Check the baseline and absence of unusable planning controls.
- Start the discussion on that task. Inspect the proposal and correct it in chat. Check an ambiguous request separately. Verify that unrelated user edits to the interface contract survive the second ticket.
- At Merge, request simpler layout code before any integration. Inspect the actual code change, role continuity, new checks and fresh review. Challenge a stale decision. Deliver only after separate synthetic confirmations and a verified local push.

Retain the observations listed in [AG-284](../../tests/agentic/AG-284.yaml).
