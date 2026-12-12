---
id: SPEC-EXP-001
parent: SPEC-AGP-001
title: Consult an expert
revision: 1
status: draft
locale: en-US
---

# Consult an expert

An agent or a person can ask a specialist a focused question while retaining ownership of a ticket. The project keeps durable knowledge in Git. Consultations run only when requested. The initial example uses dotvibe’s own Git and runner components.

## REQ-EXP-001 — Find a specialist

Declare expert profiles under `.vibe/agents/experts/` and reference them in [the registry](../../agents/index.yaml). Each profile can cover several blocks, interfaces and skills. Several experts can cover the same module. Show why a profile matches and which approved documents it uses. Prefer a direct source lookup for simple questions. A module is a routing hint and grants no access.

## REQ-EXP-002 — Ask a bounded question

Provide proposed operations `dotvibe expert list`, `dotvibe expert find --component BLK-GIT` and `dotvibe expert ask git-worktrees --ticket DV-035 --question "Can this checkout resume?"`. The viewer offers the same action. Start with a synchronous local request. The daemon checks the intersection of caller and expert permissions, sends only authorized inputs and reports unsupported runners. Apply a timeout, response limit and no recursive expert calls by default.

Give each request a unique consultation ID and a separate read-only session. Send the exact base and candidate commits, approved contract revisions and a permitted diff or immutable snapshot for uncommitted work. A branch name alone cannot identify the changes. If a necessary input is unavailable, state the limitation or request clarification. Never forward another runner’s session handle.

## REQ-EXP-003 — Return a verifiable answer

Return a concise recommendation, assumptions, sources at exact revisions, uncertainty and suggested checks. Link the sanitized question and answer to the caller’s ticket. The caller retains its context and decides how to proceed. No expert can move a ticket, approve a candidate or write into a developer worktree. A timed-out consultation leaves the ticket intact. Show duration and provider-reported usage where available.

## REQ-EXP-004 — Turn recurring questions into reviewed knowledge

Propose a short note linked to source revisions when an answer is reusable. Store approved notes under `.vibe/agents/experts/knowledge/`. Prefer references to canonical specs and past decisions. Flag stale advice when its supporting revisions change. Keep raw conversation history private. If several tickets independently repeat costly investigations, propose a new or revised profile with evidence, scope, expected gain and maintenance owner. Only a human can approve it.

## REQ-EXP-005 — Route across workers and providers

Select an authorized worker that can read the specified revision and run the expert profile. Use the same consultation contract across runners. A remote expert receives an explicitly permitted snapshot or reference, never an implicit copy of a dirty worktree. Reject unknown revisions, disallowed transfers and mismatched claims. Show a clear unavailable state if no eligible worker exists.
