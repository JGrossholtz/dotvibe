---
id: SPEC-WTC-001
parent: SPEC-CTX-001
title: Context identity across worktrees
revision: 1
status: draft
locale: en-US
---

# Context identity across worktrees

A developer should be able to return to the same task after switching branches or machines without accidentally continuing a conversation about another checkout.

## REQ-WTC-001 — Give each conversation a logical identity

The daemon creates one opaque `context_id` per logical conversation. Keep its nonsecret reference in the ticket record in the authoritative knowledge store. For ticket sessions the lookup is project, ticket and session group. A stage-scoped context also includes the visit ID. A new task has its own context even when its profile and branch name match another task.

An epic may carry shared approved decisions under an explicit parent context. Child tickets link to that parent and keep separate writable conversations. Component tags describe expertise. They never select a shared execution context. A context reference conveys no authority.

## REQ-WTC-002 — Bind each local session to one workspace

Use a worker-local registry outside the checkout. Assign a unique `worktree_id` to each registered checkout instance. The worker stores a generation number, repository identity, verified Git metadata, current path, workspace fingerprint and optional runner session handle. Exclude local paths, private transcripts, handles and credentials from Git. A new run receives its own `run_id`.

Resume the exact session only after both the binding and the [continuity rules](context.md) pass. Include tool scope, workflow, profile and relevant source and knowledge revisions. Ignore unrelated ticket activity when computing the approved input fingerprint. Hold an exclusive writer lease on the local worktree and serialize turns of one native session. Never select a session by the latest timestamp.

## REQ-WTC-003 — Recover without leaking stale state

A verified move keeps the worktree identity only when the daemon can prove continuity and the runner supports the new path. Otherwise retire the binding. A deleted and recreated checkout gets a new identity even at the same path and commit. Retire a binding before controlled cleanup. On uncertain external changes, fail closed and ask for reconciliation.

On another worktree or worker, keep the same logical context for the same ticket and group. Start a fresh native session from a verified handoff. Preserve earlier bindings as inactive local history. Check uncommitted changes, including untracked files. Missing edits or an uncertain active writer block recovery. A ticket assignment is no distributed lock.

See [storage and recovery](../detailed_design/context-registry.md) and [the acceptance cases](../../tests/manual/experts.md).
