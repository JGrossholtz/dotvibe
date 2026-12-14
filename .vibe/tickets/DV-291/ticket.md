---
schema_version: 1
id: DV-291
title: Keep focus on Review diff across background reads
kind: task
type: bug
parent: null
depends_on:
- DV-289
target_version: VER-001
priority: P2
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
  work_branch: dotvibe/DV-291
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
requirements:
- DV-UI-03
- DV-NFR-07
- REQ-CHAT-005
tests:
- AT-12
- MT-CHAT-005
deliverable: A person can return from a diff and use the same keyboard control while the ticket updates.
agentic_tests:
- AG-291
execution: implement
---

# Keep focus on Review diff across background reads

A person can return from a diff and use the same keyboard control while the ticket updates.

The [DV-289](../DV-289/ticket.md) fallback handles an opener that is already missing when a dialog closes. On 59dc186c83a7 the [DV-288](../DV-288/ticket.md) tester observed a different race. Review diff regained focus, then a later read disabled it and moved focus to the document. Four of ten immediate closes reproduced the problem, including a run without a simulated delay. Enter then targeted the page instead of the current proposal. A note from a second tab also reproduces it after a settled close. Preserve the [decision contract](../../docs/specs/dialogue.md) and [ticket view](../DV-287/ticket.md). Keep the provider, approval logic and Git operations unchanged.

## Acceptance criteria

When the review button has focus, a later read keeps it there while that control remains present. Enter can open the displayed diff during the read. Approval stays disabled until the worker verifies the current proposal. A later update never steals focus from another control. Changed proposals keep the previous review read-only.

## Functional check

- Open the current proposal from the keyboard, close it with Escape, and confirm the focus target. Post a note after the review control has regained focus. Inspect the active element during the incoming read and after completion. Repeat with a replaced proposal and close it as soon as the replacement is visible, without another action. Allow History as a fallback if no review control is available.
- Reopen the diff with Enter during the read and compare its content. Check that approval stays disabled until the refresh completes. Check that the stale proposal cannot be approved after a second view changes it. Verify the turn count, stage, requests and Git refs.
- While another update is in progress, tab to the composer and type. Confirm that the late read never moves focus back to the review button or loses the draft. Check the visible phone and desktop controls.

Retain the observations listed in [AG-291](../../tests/agentic/AG-291.yaml).
