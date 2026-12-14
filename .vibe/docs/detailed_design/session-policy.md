# Choosing a session for the next stage

**Resume the implementation role when its environment still matches.** Keep the ticket as the durable record. A test command needs no conversation, and each independent review starts in a restricted session.

The [reference function](../../../tools/session_policy.py) illustrates [SPEC-CTX-001](../specs/context.md) using the [example handoff](../../examples/context.yaml). It runs entirely in memory. It neither contacts an agent nor reads a real workspace.

## Try the seven examples

From the project root, use Python 3.10 or later. No additional packages are required.

```sh
python3 tools/session_policy.py
python3 tools/session_policy.py --json
python3 -m unittest discover -s tools -p 'test_session_policy.py'
```

| Example | Decision | What happens next |
|---|---|---|
| First implementation | `fresh` | Load DV-043 and approved context for the implementation role. |
| Test action | `none` | Record the failing test and candidate revision. Leave the implementation session available. |
| Fix failed test | `resume` | Send the verified observation that a VER-220 ticket entered the VER-210 window, with the evidence reference. |
| New worker | `fresh` | Reconstruct the task from verified facts under the new worker’s permissions. |
| Independent review | `fresh_independent` | Expose only approved criteria and decisions, contracts, candidate diff, permitted source, and verified test evidence. |
| Human approval | `none` | Wait for a person to approve this candidate. |
| Unknown launch outcome | `pause` | Find out whether the earlier process is still running before starting anything else. |

## How to call the policy

`decide(policy, current, checks, previous)` returns a mode, a reason code, and allowed input categories. The daemon supplies typed, trusted inputs. Keep the actual session handle in the worker’s private store. The policy never receives or prints it.

1. Resolve the optional [profile](../../agents/index.yaml), pinned profile revision and session group from the [workflow](../../workflow.yaml). For an agent stage, confirm exclusive access, reconcile active processes, and verify current sources and all required checkpoints. Set `first_visit` only for the first visit by this ticket and role. A lost session on a later visit requires recovery.
2. Compare the logical context ID, the worktree registration and the current binding with the last verified state **after the previous implementation turn**. Include base, candidate and knowledge revisions, staged and unstaged changes, and untracked files. A separate test report can supply new evidence without changing the binding. A test that rewrites project files changes it.
3. Set `resume_available` only when the runner supports resumption and the exact bound handle remains valid. On mismatch or expiration, set `handoff_verified` only after checking or rebuilding the record against current sources. Mark superseded results as stale. Missing decisions or unrecoverable edits require reconciliation.
4. For review, set `review_scope_enforced` only when the runner can enforce the read-only allowlist across files and tools. Exclude implementation messages, handoff narratives and suggested verdicts. If enforcement fails, pause.

A decision only selects context. The daemon still checks permissions, dispatches work, and verifies transition evidence. The [unit tests](../../../tools/test_session_policy.py) cover policy branches. The [R1 exercise](../../tests/manual/context.md) separately checks real runner behavior and measures the cost of resuming versus rebuilding.

## Worker selector and replay

[DV-212](../../tickets/DV-212/ticket.md) adds the [worker selector](../../../packages/core/sessions.ts). The worker uses one private database. The selector receives a verified binding and visit with separate checks for process reconciliation, exclusive access, current workspace, checkpoint and role scope. Missing checks never grant permission. The workflow engine must enforce the selected role and check the returned inputs before dispatch.

Reserve the ticket role and group together with the worktree in one transaction. Commit before calling a runner. Keep an uncertain launch reserved across restart. Only release an unstarted reservation when the worker proves that no process started. Finalize a successful turn with the verified workspace **after** the edit. The private handle never appears in the decision, CLI output or ticket. Test actions and human gates leave the previous binding alone.

For a Spec stage with `fresh`, begin a new conversation on entry. A verified reply in the same visit uses the compatible binding. For development, a return through Fix may cross visits. A changed input requires a verified handoff or a pause. Review always requires an enforceable restricted view and a new session.

Check source changes with `dotvibe ticket fingerprint <id> --json`. Hold the registered worktree lock, check the selected worker and read Git's NUL-delimited index, working files and nonignored untracked entries. Include staged object IDs, executable mode and link text without following a link. Refuse unresolved entries, submodules, unreadable content and unknown paths. This reports source evidence only. A dispatch still needs verified relevant knowledge, a valid worktree identity, active ownership and a fresh check under its own lease. A local shell can edit files outside the worker's control.

Run `dotvibe session replay .vibe/examples/session-replay.yaml --json` to test a scenario. Each step supplies a stage, policy, visit and optional overrides to the fictional binding and checks. The output includes only public role decisions and input categories. The command uses an empty in-memory database, has no path to a live runner and gives the scenario no authority. See [the fixture](../../examples/session-replay.yaml). Real inference, workspace enforcement and portable recovery have separate cases.

## Checkpoint a provider pause

[DV-213](../../tickets/DV-213/ticket.md) records a separate immutable handoff message after each verified discussion response. The worker stores the answer cursor, the response, its handoff, the native binding, the ticket update and the final run receipt in one transaction. A failed checkpoint leaves the pause unconfirmed. The local journal retries pending Markdown exports before relying on portable records.

The public receipt contains a handoff ID and a SHA-256 digest of its structured facts. The message links the source run, response, visit, context and worker. The facts identify the goal, applicable requirements and revisions, effective answer references, source and knowledge state, changed paths relative to the worktree, evidence, remaining question and next action. An accepted answer records a choice for discussion. It grants no workflow approval. An imported author label alone never establishes a local decision.

Resolve stable IDs in the authoritative knowledge directory. Check each declared revision and the full governing document digest. Include only selected criterion text on initial dispatch. A compatible native resume receives changes since the prior cursor and skips handoffs. A missing source, ambiguous requirement or hidden worktree state needs reconciliation.

## Fresh recovery for a queued reply

Use `ticket recover ID` to prepare a new analysis session for a verified pending reply. The owner endpoint accepts `{ "discussion": "recover" }` on the existing turn preview and authorization routes. Send the reviewed revision again as both the precondition and the idempotency key. A viewer can read the thread and answer a question. Only the owner CLI can authorize this recovery. The recovered discussion follows the [same visit policy](../arch/adr-30-discussion-access.md).

Read the last successful receipt for this worker, project, ticket and visit. Compare the referenced checkpoint checksum, run, recorded question and confirmed answer against the journal and portable files. A failed resume after a clean process exit can use the preceding confirmed reply boundary. An unknown outcome or open claim blocks another writer. A committed request retried after losing its acknowledgment returns the existing receipt. The worker keeps the original reply and a single continuation.

Recheck the worktree registration and base, candidate, tracked and untracked bytes, project, workflow, instructions and requirement pins. If earlier uncommitted changes cannot be accounted for, pause until they are restored. Include current source references, selected requirements, resolved answer pairs, the question and new input in the fresh context. Keep the logical visit. Require a different native session. Never replay a private transcript or treat a summary as approval. A changed input after preview requires a new review. The next successful response supplies the next checkpoint.

## Resolve a published implementation policy

[DV-216](../../tickets/DV-216/ticket.md) separates workflow publication from ticket migration. See [the command contract](contracts.md#publish-a-workflow-and-migrate-a-ticket). Only the owning worker can verify its chain of reviewed defaults and original instruction digests. A missing record or changed instruction file pauses historical dispatch.

For a text request during an assisted implementation visit, bind the scope to the pinned role, profile, session group, runner and worker. Use the same source and requirement fingerprint as the check. The stage and visit can change on an authorized return through Test. Preserve a matching implementation context across that return only with a locally confirmed transition, the same worktree and a current failed check. Supply just the test ID, run, verdict, exit code and candidate revision with the reviewed request. Every turn requires its own owner grant. An interruption invalidates the private handle.

On migration, keep earlier binding metadata in the private worker journal. Store only public role, group, profile, visit and binding digest in the transition. Preserve native handle reuse protection. Recheck the new Spec visit before any launch. No automatic implementation or reviewer launch follows a workflow edit.
