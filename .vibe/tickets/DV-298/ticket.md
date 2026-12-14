---
schema_version: 1
id: DV-298
title: Select Claude Opus 5.5 for independent review in Print Studio
kind: task
type: feature
parent: null
depends_on:
- DV-222
- DV-292
- DV-293
- DV-297
target_version: VER-001
priority: P0
stage: dev
status: working
assignees: []
selected_worker: null
workflow: standard-sdd
workflow_revision: standard-sdd@4
source:
  repository: dotvibe
  remote: origin
  target_branch: main
  work_branch: dotvibe/DV-298
  pull_request: null
specs:
- SPEC-DV-001
- SPEC-AGP-001
- SPEC-CTX-001
spec_revisions:
  SPEC-DV-001: 5
  SPEC-AGP-001: 2
  SPEC-CTX-001: 3
requirements:
- DV-AGT-01
- DV-AGT-02
- DV-FLOW-05
- DV-NFR-04
- REQ-AGP-002
- REQ-AGP-003
- REQ-CTX-003
tests:
- AT-06
- AT-07
- AT-11
- MT-AGP-002
- MT-AGP-003
- MT-CTX-003
deliverable: The owner can use a locally installed Claude Code reviewer with Claude Opus 5.5 while keeping
  the other sample authors on their configured models.
agentic_tests:
- AG-298
execution: implement
---

# Select Claude Opus 5.5 for independent review in Print Studio

The owner can use a locally installed Claude Code reviewer with Claude Opus 5.5 while keeping the other sample authors on their configured models.

See the [independent review scope](review.md) and [ADR-34](../../docs/arch/adr-34-claude-review.md). Coordinate with [DV-223](../DV-223/ticket.md), which retains the general Claude Code contract and real provider test.

## Acceptance criteria

Allow Claude Code only for an independent read-only reviewer on the fixed live route. Show the provider, exact model, reasoning effort and login issues before work. Keep edited instructions and prompts. Never substitute another model. A failure, cancellation, stale permission or invalid output cannot advance the ticket. An approved agent verdict runs global checks and still requires Human validation with the developer. No setting saves, local practice actions or passive views start a turn.

## Functional check

- In an isolated live sample with networkless runner fixtures, choose Claude Code, claude-opus-5-5 and High from Review in Agents. Edit the profile and prompt, save, reopen the gear and inspect access. Confirm the other roles and existing discussions keep their profiles. Reject unsupported assignments, models, effort, sharing and unauthorized changes.
- Follow the route through independent review. Inspect the restricted request, declared model, effort, tools, permitted files and events. Check a returned finding, a fresh retry, a passing review, global tests and developer continuity at Human validation. Inspect Git refs and action counts.
- Exercise a missing login or changed program, interruption, cancellation, malformed results, wrong model and tool attempts. Check recovery and the absence of a silent fallback, disclosure, duplicate turn, automatic approval or delivery. Record the real installed CLI and any separately authorized provider exercise independently.

Retain evidence as specified by [AG-298](../../tests/agentic/AG-298.yaml).
