---
schema_version: 1
id: DV-297
title: Configure the agent, instructions, effort and conversation for each stage
kind: task
type: feature
parent: null
depends_on:
- DV-215
- DV-216
- DV-222
- DV-292
- DV-293
- DV-296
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
  work_branch: dotvibe/DV-297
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
- DV-UI-02
- REQ-AGP-001
- REQ-AGP-002
- REQ-AGP-003
- REQ-AGP-004
- REQ-CTX-001
- REQ-CTX-002
- REQ-CTX-003
tests:
- AT-07
- AT-12
- MT-AGP-001
- MT-AGP-002
- MT-AGP-003
- MT-AGP-004
- MT-CTX-001
- MT-CTX-002
- MT-CTX-003
deliverable: The owner can open Agents from the sidebar, configure a reusable profile and its Markdown,
  set model and reasoning effort, decide which compatible session to continue and edit the stage prompt
  from the Kanban column.
agentic_tests:
- AG-297
execution: implement
---

# Configure the agent, instructions, effort and conversation for each stage

The owner can open Agents from the sidebar, configure a reusable profile and its Markdown, set model and reasoning effort, decide which compatible session to continue and edit the stage prompt from the Kanban column.

See the [stage settings proposal](settings.md) and [ADR-33](../../docs/arch/adr-33-stage-settings.md). Use the existing publication review in ordinary projects. Preserve the fixed practice route and distinguish script behavior from provider execution. The separate Claude Code review adapter follows this task.

## Acceptance criteria

The sidebar lists stages, their effective agents, models, effort and session behavior. Every Kanban heading has a keyboard-accessible settings control. Agent instructions and the stage prompt are distinct and persist across restart. The worker applies the reviewed configuration to new work. Independent review is isolated. Human validation uses the same developer context. Stale edits, unknown models, invalid effort, illegal session sharing and unsafe content cannot silently change access, routes or active conversations. Editing never starts an agent.

## Functional check

- Use a regular project with an existing task. Open Agents, choose a profile or create one from a compatible role, edit its agent.md and select model and effort. Edit a prompt from Kanban. Check affected stages, draft, publication and restart. Compare new and prior pins. Verify stale edits and unsafe inputs fail safely.
- Try the sample project on desktop and a phone. Use the keyboard to open a settings gear. Change the prompt and cancel. Save edits and reopen them. Check each unassisted stage, locked independent review, required developer continuity and automatic return settings. Confirm opening or saving emits no turn.
- Use a disposable local provider fixture to observe the effective model, effort, Markdown, prompt and scope. Check compatible continuation, fresh return, cross-ticket isolation, independent review and developer continuity. Change defaults during active work and compare a second ticket. Exercise an invalid model or effort and an incompatible session.
- Inspect the unmodified base route, Git targets, worker records and old snapshot. Confirm the script-only practice project explains its limits. Record provider testing separately.

Retain evidence as specified by [AG-297](../../tests/agentic/AG-297.yaml).
