---
schema_version: 1
id: DV-293
title: Validate the working change with its developer before merging
kind: task
type: feature
parent: null
depends_on:
- DV-282
- DV-283
- DV-292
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
  work_branch: dotvibe/DV-293
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
- SPEC-CTX-001
- SPEC-ART-001
- SPEC-TRC-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
  SPEC-ART-001: 2
  SPEC-TRC-001: 2
requirements:
- DV-FLOW-01
- DV-FLOW-02
- DV-FLOW-03
- DV-FLOW-05
- DV-FLOW-06
- DV-AGT-02
- DV-UI-03
- DV-NFR-04
- DV-NFR-05
- REQ-AGP-003
- REQ-CTX-001
- REQ-CTX-002
- REQ-CTX-003
- REQ-ART-001
- REQ-ART-002
- REQ-ART-003
- REQ-ART-004
- REQ-ART-005
- REQ-TRC-003
- REQ-TRC-004
tests:
- AT-06
- AT-07
- AT-11
- AT-12
- MT-AGP-003
- MT-CTX-001
- MT-CTX-002
- MT-CTX-003
- MT-ART-001
- MT-ART-002
- MT-ART-003
- MT-ART-004
- MT-TRC-002
- MT-TRC-003
deliverable: A product manager can compare authentic output, try the exact candidate, ask the returning
  developer a question and decide whether the feature works.
agentic_tests:
- AG-293
execution: implement
---

# Validate the working change with its developer before merging

A product manager can compare authentic output, try the exact candidate, ask the returning developer a question and decide whether the feature works.

Apply the [proposed functional review](validation.md) to the [print route](../DV-280/route.md) in both practice and Codex mode. Keep earlier pinned projects and ordinary workflows unchanged. This vertical slice uses static print images. General attachment and video management remain with [DV-240](../DV-240/ticket.md) and [DV-241](../DV-241/ticket.md).

## Acceptance criteria

A passing global run opens Human validation. Development supplies a short explanation and output from the actual change. The same developer context guides a local trial and answers questions without editing the candidate. A human can return feedback to Development or explicitly accept the exact evidence. Only acceptance opens Merge. Rework requires new tests, independent review, fresh evidence and a new human decision.

## Functional check

- In a new offline lab, request A4 with a 10 mm margin. Inspect the route, development evidence and global outcome. Confirm that Human validation waits across a restart. Compare the original and updated output, read the steps and try an accepted and a rejected margin. Check the images, metadata, history and unchanged refs.
- In Chromium, exercise the review from the conversation at desktop and phone widths. Close and reopen it, inspect the saved guide and check focus. Compare two tabs. Use a disposable owner simulation to return a specific finding. Observe fresh checks, independent review and a new validation. Reject the old decision, a premature merge and an unauthorized viewer. Synthetic acceptance must leave main and the destination unchanged.
- Use a networkless Codex protocol peer to verify the developer binding from Development through guidance, a follow-up and a correction. Inspect the actual output of an optional feature. Exclude notes and review conversations. Test unavailable sessions, missing or expired evidence, duplicate commands and invalid input. No silent replacement session, approval or delivery.

Retain evidence as specified by [AG-293](../../tests/agentic/AG-293.yaml).
