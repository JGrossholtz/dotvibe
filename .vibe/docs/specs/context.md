---
id: SPEC-CTX-001
parent: SPEC-PLAN-001
title: Agent context across workflow stages
revision: 3
status: draft
locale: en-US
---

# Agent context across workflow stages

When a test fails, the developer should be able to pick up the implementation where it left off. When a reviewer checks the fix, the reviewer should form an independent judgment. Both need the same approved requirements and the exact code under review.

## REQ-CTX-001 — Choose continuity separately from the workflow

A **stage** defines the next action and its exit conditions. A **role** defines the instructions, tools, and information a participant can use. A **session** holds one runner's conversation. A [profile](agent-profiles.md) provides reusable instructions and runner settings. The workflow editor shows the session policy separately from the profile. Moving a card starts a session only when the new stage calls for one.

| Stage | Session policy | Behavior |
|---|---|---|
| Spec | `fresh` | Start fresh on entry to a new Spec visit. Within the same visit, resume the verified session for each [ticket reply](dialogue.md). |
| Implement or fix | `resume_if_compatible` | Start fresh on the first visit. On return, continue the same implementation session if compatible and supply the latest test results. |
| Build and test | `none` | Run the configured tools. Record the command, exit status, revision, and evidence. Keep the implementation session available. |
| Independent review | `fresh_independent` | Start a new read-only review of the candidate on every visit. |
| Human approval | `none` | Wait for a human decision on the reviewed revision. |
| Manual prototype | `none` | Open the worktree without launching an agent. The developer may request an interactive session with its own continuity setting. |

Each new ticket, including a child of an epic, starts with an isolated context. A prototype can contribute observations to a specification through an explicit proposal. Returning to the standard workflow never imports the prototype conversation automatically.

## REQ-CTX-002 — Resume only the session bound to this task

Store the opaque session handle on the worker, outside shared Git data. Bind it to the project, ticket, worker, repository, worktree identity, runner, profile ID and revision, role, and session group. Record the provider, model, workflow revision, instruction digest, permitted context and tools, and last verified workspace state. Each role can retain its own session. Never choose the most recent session from a runner's history.

Before sending input, confirm exclusive local access, a matching binding, unchanged permissions and instructions, a compatible runner configuration, and a known workspace revision. Include tracked and untracked changes in the workspace check. A verified test result is new input to the implementation session. A changed worktree or reduced scope requires a new context.

If the worker changes, the handle expires, the runner cannot resume, or any check fails, discard the resume request. Show the reason, then use the recovery process below. If a launch has an unknown outcome, reconcile the active process before retrying. Never start a second writer.

When a session has grown too long or contains outdated assumptions, the developer can explicitly request a fresh session with verified facts. A paused process does not need to stay resident merely to retain continuity. A compacted conversation may lose detail, so recheck the current requirements and the latest failure before making a change.

## REQ-CTX-003 — Checkpoint durable facts and recover safely

At each stage boundary, before a handover, and before pausing a run, write a compact `handoff` record linked to the ticket. Include the goal, applicable requirement revisions, accepted decisions, base and candidate revisions, changed files, workspace state, test results, evidence references, open questions, and next action. Identify the author and source run. Keep secrets, runner handles, private conversations, and raw reasoning out of the record. A failed checkpoint leaves the transition pending.

On recovery, read the current ticket, approved instructions, specs, and worktree. Verify the handoff against these sources. Reuse verified facts in a fresh session with the current role's access. If the record is stale, rebuild it from current sources and flag superseded results. Pause for reconciliation when a required revision, decision, or local change cannot be recovered. A summary alone cannot establish that a test passed or a change was approved.

Independent review receives only the approved criteria and decisions, relevant technical contracts, candidate diff and permitted source files, and verifiable test evidence. Exclude the implementer's conversation, self-assessment, and suggested verdict. Provide a restricted view or pause if the runner cannot enforce this scope. Review findings return to the ticket. Human approval remains a separate decision and expires when the reviewed candidate changes.

See the [example policy and handoff](../../examples/context.yaml) and [traceability requirements](traceability.md).

## REQ-CTX-004 — Evaluate continuity on dotvibe during R1

On a real dotvibe ticket, record an implementation, a failing test, a correction, a passing rerun, independent review, and a human decision. Exercise recovery from a missing session on a separate replay of the same starting revision. Keep replay evidence separate from release evidence.

For each run, show the requested policy, actual start mode, reason for any fallback, elapsed time to the first relevant edit, repeated clarification requests, test retries, and review findings. Record token use and cost only when available. Label missing values as unknown. Compare the resumed run with the fresh replay and record any lost decisions or incorrect assumptions.

R1 requires a traceable result on the actual candidate, recovery without repeated side effects, and no context crossing ticket or reviewer boundaries. Use the measurements to decide where resumption helps. A single exercise cannot establish a general cost or speed advantage.

See [worktree context identity](worktree-context.md) and [expert consultations](experts.md). A shared component signals expertise. Only a verified session binding permits resumption.
