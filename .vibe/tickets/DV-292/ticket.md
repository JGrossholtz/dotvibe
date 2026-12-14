---
schema_version: 1
id: DV-292
title: Keep ticket conversations open without a turn limit
kind: task
type: feature
parent: DV-039
depends_on:
- DV-278
- DV-291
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
  work_branch: dotvibe/DV-292
  pull_request: null
specs:
- SPEC-CHAT-001
- SPEC-DV-001
spec_revisions:
  SPEC-CHAT-001: 1
  SPEC-DV-001: 5
requirements:
- REQ-CHAT-001
- REQ-CHAT-003
- REQ-CHAT-004
- REQ-CHAT-005
- DV-TKT-07
- DV-AGT-02
- DV-WRK-02
tests:
- MT-CHAT-001
- MT-CHAT-003
- MT-CHAT-004
- MT-CHAT-005
- MT-CHAT-006
deliverable: Start the agent once, then keep chatting and reviewing a ticket without counting replies
  or renewing a call allowance.
agentic_tests:
- AG-292
execution: implement
---

# Keep ticket conversations open without a turn limit

Start the agent once, then keep chatting and reviewing a ticket without counting replies or renewing a call allowance.

On December 14 the owner withdrew the editable call limit. The earlier grant interrupted normal clarification and could stop an approved handoff between roles. Apply the [discussion policy](../../docs/arch/adr-30-discussion-access.md) to the [sample](../DV-288/ticket.md) and [ordinary Spec visits](../DV-278/ticket.md). The [conversation requirements](../../docs/specs/dialogue.md) already require a matching answer to wake a compatible conversation. No approved specification pin changes.

## Acceptance criteria

A confirmed discussion continues on new input without a numeric allowance. The ticket, CLI, review and new receipts show no remaining-turn counter. Idle visits, notes, stale requests and repeated confirmations never launch another call. Access, provider errors, stop, session isolation, explicit recovery, workflow transitions and approval remain enforced.

## Functional check

- In the sample project, compare the offline and Codex test modes. Check branch creation, owner confirmation, notes and the conversation controls on a phone and a desktop. Start once. Exchange at least eleven replies, interrupt or restart while idle, and verify one saved response per accepted message. Check the current diff and the separate approval action.
- On a normal project, inspect the Spec scope in the viewer and CLI. Deny a plain viewer, an old numeric request, a mismatched review and a duplicate launch. Use the same visit for more than ten messages with a restart and an internal comment. Compare the context, input deltas, replies, stop control, and current proposal or question.
- Exercise a previously limited discussion and an interrupted call. Preserve its records. Verify that opening the project does not expand old provider permission, and a reviewed continuation no longer needs periodic authorization. Check changed bindings, failed retries and manual revision or recovery. No added calls, commits or approvals on read.

Retain evidence as specified by [AG-292](../../tests/agentic/AG-292.yaml).
