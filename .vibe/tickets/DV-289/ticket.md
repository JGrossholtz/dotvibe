---
schema_version: 1
id: DV-289
title: Keep ticket replies intact during live updates
kind: task
type: bug
parent: null
depends_on:
- DV-287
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
  work_branch: dotvibe/DV-289
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-CHAT-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-CHAT-001: 1
requirements:
- DV-TKT-02
- DV-TKT-07
- DV-UI-03
- REQ-CHAT-001
- REQ-CHAT-002
- REQ-CHAT-003
- REQ-CHAT-005
tests:
- AT-04
- AT-12
- MT-CHAT-001
- MT-CHAT-002
- MT-CHAT-003
- MT-CHAT-005
deliverable: Type through a ticket refresh and send one reply without losing text or addressing a different
  conversation.
agentic_tests:
- AG-289
execution: implement
---

# Keep ticket replies intact during live updates

Type through a ticket refresh and send one reply without losing text or addressing a different conversation.

While checking [DV-288](../DV-288/ticket.md), the independent tester and developer each observed a read-only composer and a swallowed Enter when a second tab posted a note. The same issue affects the offline route. Apply [viewer draft preservation](../../docs/specs/viewer.md) and [local message delivery](../../docs/detailed_design/dialogue.md) on the existing conversation view. Do not alter the provider, stage permissions, or Git targets.

## Acceptance criteria

An incoming update never silently consumes text or Enter. A single explicit send during a harmless update waits for the current snapshot and posts once. Further edits can cancel that pending send. A changed question, recipient or decision keeps the text for review without an automatic post. A failed refresh preserves the draft and requires a deliberate retry. No note, stale change or refresh grants a turn or approves a revision.

## Functional check

- Open the ticket in Chromium at 881 px. Hold one pushed ticket read after a note from a second tab. Type the end of the draft, press Enter twice and release the read. Check the exact text, one post, one additional attempt and the existing Spec stage. Repeat on the offline route and with the networkless Codex transport.
- While a draft is waiting, change the proposal or stage from a separate session. Verify that the draft and a clear notice remain. Compare posts, attempts, stage and Git refs. An edited draft must not be sent automatically when the read finishes.
- Fail one background read. Recover without posting, explicitly resend, and observe a single reply. Check keyboard focus, a separate diff, stale decisions, phone layout and the activity indication.

Retain the observations listed in [AG-289](../../tests/agentic/AG-289.yaml).
