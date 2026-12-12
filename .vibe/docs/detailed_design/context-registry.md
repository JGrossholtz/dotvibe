# DD-CTX-001 · Context lookup and expert consultations

Proposed contract for [worktree continuity](../specs/worktree-context.md) in R1 and [local expert consultation](../specs/experts.md) in R2. Remote consultations are exploratory. The reader exposes the plan. No live session service is included.

## Store the right identifier in each place

| Identifier | Lifetime | Storage |
|---|---|---|
| `context_id` | One logical thread, typically a ticket and session group | Ticket context reference in the authoritative knowledge store |
| `worktree_id` | One registered checkout instance | Private worker registry, outside all Git directories |
| `session_id` | One native conversation bound to an exact workspace and runner | Private runner adapter on the worker |
| `run_id` | One invocation | Redacted run metadata in ticket history |
| `consultation_id` | One question, including idempotent retries | Sanitized request and response on the ticket |

The project daemon reads a single authoritative knowledge checkout per project, including in Embedded mode. It resolves the context before dispatching to a code worktree. A stale copy of `.vibe` on a feature branch cannot allocate a competing ID. A Git conflict over a context reference requires reconciliation before dispatch.

Create `tickets/<ticket-id>/contexts/<context-id>.yaml` once per thread. Generate random IDs locally. Use an atomic create and one active thread per scope and group. Record handoffs as separate append-only messages. For example, these names abbreviate opaque IDs.

```yaml
context_id: ctx-A
project: dotvibe
scope: ticket
ticket: DV-035
session_group: implementation
parent_context_id: null
```

Use a private worker database in the OS application data directory. Persist the native handle through a protected local store. Keep only a pointer in the registry. Never copy the registry into a worktree or into Git.

| Situation | Logical thread | Worktree instance | Native decision |
|---|---|---|---|
| DV-035 implementation | ctx-A | wt-1 | Start session S1 |
| DV-035 fix after a failed test | ctx-A | wt-1 | Resume S1 if compatible |
| A question for the Git expert | ctx-Q, request linked to ctx-A | Read-only view of the candidate | Isolated expert session, return a short answer |
| DV-035 recovered on a different worker | ctx-A | wt-2 | Start S2 with a verified handoff |
| DV-035 after deleting and recreating wt-1 at the same path | ctx-A | wt-3 | Start S3 with a verified handoff |
| DV-036, same expert and same commit | ctx-B | wt-4 | Start S4 |

## Resolve a run

1. Resolve the authoritative ticket, active worker assignment, pinned profile and session group. Use an explicit policy for manual, automated and independent review stages.
2. Acquire the local worktree writer lock and reconcile unfinished runs. Require an explicit transfer from another worker before a new writer starts. If the previous owner cannot be reconciled, pause. A local lock alone cannot coordinate multiple machines.
3. Match the repository, checkout registration and generation. Use the verified common Git directory to identify a local clone, and the checkout-specific Git metadata to locate its registered worktree. Treat branch names, paths and commit hashes as evidence, never as unique identities. A worker-managed move requires positive continuity proof and runner support. Never infer continuity after an ambiguous deletion or recreation.
4. Look up the active binding by project, context, worker, repository, worktree instance, runner, profile revision and session group. Check the [remaining inputs](session-policy.md) before resuming. Invalidate outdated bindings on runner changes, access changes or mismatched state. Issue a new run ID on every invocation.
5. On a miss, verify the handoff against the destination. Include decisions, requirement revisions, candidate SHA, a permitted patch digest, test references and outstanding questions. If necessary local edits cannot be recovered, stop. A digest alone cannot restore a file.
6. Write a new checkpoint before relinquishing ownership. Retire obsolete native handles and keep ticket history intact.

## Ask an expert

The caller keeps its session. The daemon creates a bounded read-only consultation with its own ID. Attach the question, allowed source references, requested expertise and candidate fingerprint. Deliver the short answer only to an authorized caller. If the candidate changes while an answer is in flight, label the response stale. Store no private transcript. An optional later cache must match access scope, profile revision, question and input fingerprint.

```mermaid
flowchart TD
    A["Ticket and session group"] --> B{"Requested operation"}
    B -->|Consult| C["Isolated read-only expert"]
    C --> D["Return cited findings"]
    B -->|Work| E{"Binding verified?"}
    E -->|Yes| F["Resume local session"]
    E -->|No| G{"Handoff and ownership verified?"}
    G -->|Yes| H["New local session"]
    G -->|No| I["Pause for reconciliation"]
```
