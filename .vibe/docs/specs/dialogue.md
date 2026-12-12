---
id: SPEC-CHAT-001
parent: SPEC-UI-001
title: Clarify a specification in the ticket
revision: 1
status: draft
locale: en-US
---

# Clarify a specification in the ticket

A product owner opens a ticket and sees a question from the spec agent. A short reply updates the draft and prompts the next useful question. The timeline remains readable the next day, even if the runner has stopped.

## REQ-CHAT-001 — Keep the conversation inside the current visit

Start the Spec visit with an isolated context. A single visit can include multiple turns. Present the request, questions, answers, comments, corrections and decisions in one chronological thread. Mark the current question, identify the intended respondent and provide a free-text reply alongside optional suggestions. A comment updates the ticket without waking the agent. A correction links to the answer it replaces. Keep prior versions readable.

## REQ-CHAT-002 — Publish locally before synchronizing

The worker persists an authenticated message, assigns a ticket-local sequence and acknowledges it. Notify open local viewers immediately through a pushed event. Display the question on the card and in My decisions. Never wait for a Git push or for the model to respond before showing an accepted answer. Report pending synchronization separately. The proposed local target is p95 below 250 ms from receipt to a second open viewer displaying a saved message on a development laptop. Measure model delay separately.

## REQ-CHAT-003 — Wake the right conversation once

A blocking question records the ticket, visit, logical context, question ID and revision. End the current turn and release its execution slot. Wait without polling the model. A matching answer queues a new turn on that context. Deduplicate retries by request ID. Reject a second conflicting answer to the same resolved question and offer a correction. While an agent is working, queue authorized new input for the next turn. Never open a second writer or wake a closed visit.

## REQ-CHAT-004 — Deliver only changes on a compatible resume

Use the [context binding](worktree-context.md) and approved instructions. On a verified resume, send the human answer, question reference and any relevant changes since the last confirmed cursor. Keep attachments as references unless requested and permitted. On missing state or a material revision change, recheck the checkpoint, current ticket and governing specs before starting fresh. A cursor belongs to one context and visit. Another expert or reviewer cannot inherit it blindly.

## REQ-CHAT-005 — Separate clarification from approval

After each answer, update the proposed criteria, identify the remaining ambiguity or return a reviewable diff. A changed answer marks affected proposals and approvals stale. Only a separate human approval on the exact proposal allows the workflow to leave Spec. If the person replies later, show the open question and resume the same visit if it is still current.

See [message delivery](../detailed_design/dialogue.md) and [acceptance procedures](../../tests/manual/dialogue.md).
