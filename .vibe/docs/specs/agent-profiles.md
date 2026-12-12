---
id: SPEC-AGP-001
parent: SPEC-PLAN-001
title: Reusable agent profiles
revision: 2
status: draft
locale: en-US
---

# Reusable agent profiles

A **stage** defines the work and its exit conditions. An **agent profile** defines how to run an agent. A **session** holds a particular conversation. Two stages can use the same profile and still start separate sessions.

## REQ-AGP-001 — Choose an optional agent for each stage

The workflow editor's **Agent** dropdown offers **None** and the project's reusable profiles. Show the selected profile and session policy on the stage. For a human task, choose **None** and use `manual` mode. Action, gate, and event stages always use **None**. These modes omit `agent_id` and use session policy `none`.

Assisted and autonomous stages require a valid profile. Block publication of an invalid pairing and offer to change the mode or select a profile. Never start an agent implicitly when a user opens a manual stage.

## REQ-AGP-002 — Define a profile once and reuse it

**Settings → Agents** edits the registry in `.vibe/agents/index.yaml`. Each profile has a stable ID, display name, instructions file, runner, provider, and model. Stages reference the ID through `agent_id`. Show the effective settings and every stage that uses the profile before saving edits. Flag missing instructions and duplicate or unknown IDs. A profile holds configuration, never credentials or user accounts.

## REQ-AGP-003 — Choose when to continue a conversation

The `dev` and `fix` stages can both use `agent_id: developer`, `session_group: implementation`, and `session_policy: resume_if_compatible`. On the same ticket, a fix can resume development with verified failure evidence. Apply the binding and recovery checks in [SPEC-CTX-001](context.md). A different ticket always gets a separate context.

Another stage can reuse `developer` with `fresh` to start a new conversation. Independent review requires a separate reviewer profile, `fresh_independent`, and a restricted read-only scope. Exclude implementation conversations and suggested verdicts. Pause if the runner cannot enforce that scope.

## REQ-AGP-004 — Version changes and migrate explicitly

Pin the workflow, registry revision, and approved instruction digest for each active ticket. Publishing edits affects new tickets. Before migrating an active ticket, show affected stages, profile changes, and sessions that cannot resume. Require explicit confirmation. Preserve the ticket ID, work history, and prior bindings for audit. Record the new revisions and recheck compatibility before the next run. Refuse to publish a profile removal that leaves unresolved references.

See [worktree context identity](worktree-context.md) and [expert consultations](experts.md). A shared component signals expertise. Only a verified session binding permits resumption.
