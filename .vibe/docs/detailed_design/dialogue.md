# DD-CHAT-001 · Live ticket messages

## One writer and two timelines

The assigned worker owns the active visit. UI clients send commands to the daemon. A local transaction appends the immutable message, updates the unresolved question and records jobs for the runner and Git. The local journal protects accepted input before Git catches up. The viewer can display a temporary pending message immediately and replaces it with the saved record on acknowledgment. A storage failure leaves a visible unsent draft.

The original comment keeps its Unicode code points, spacing and line separators. Markdown uses LF on export. For text containing CR or CRLF, an optional `source_line_endings` list in the message header stores the original separators in order. Check its length and values before restoring the submitted text on import. Do not expose this storage detail in the API. LF-only records keep their prior representation.

The worker materializes one Markdown message per ID under `.vibe/tickets/<ticket>/messages/`, using the existing knowledge checkout. Batch Git commits after a quiet period and flush at handoff and stage boundaries. A separate sync indicator distinguishes saved locally, pending push, synced and conflict. Remote viewers that rely on Git see the last synchronized revision. Near-real-time cross-worker viewing needs an authenticated relay or direct authorized connection in a later release.

## Interaction

```mermaid
sequenceDiagram
    participant H as Person
    participant V as Viewer
    participant D as Local daemon
    participant A as Spec runner
    participant G as Git
    A->>D: Structured question and visit ID
    D->>D: Save question and waiting_input
    D-->>V: Push question
    A-->>D: End turn and release slot
    H->>V: Reply to question
    V->>D: POST answer with request ID
    D->>D: Persist and queue one turn
    D-->>V: Saved answer and queued status
    par Resume
        D->>A: Confirmed context and changed messages
        A-->>D: Follow-up question or draft
        D-->>V: Show new message
    and Sync
        D->>G: Batch durable records
    end
```

An agent asks through a structured ticket operation or a schema-checked turn result. Do not infer a blocking question from a question mark in prose. Streaming text is a transient preview. Publish one final message and discard previews after reconciliation. No heartbeat to an LLM is necessary. A runner may stay warm briefly when supported.

## Delivery rules

- The ticket stream uses a monotonic local sequence, message IDs and parent links. A reconnecting viewer presents its last received sequence and receives subsequent events or a consistent replacement snapshot. Sort imported history using stable message IDs and causal links. Local sequence numbers are scoped to one authority.
- A reply carries a request ID, question ID, expected question revision, visit ID and author identity derived from the caller. Claim the unresolved question and enqueue the continuation atomically. Duplicate request IDs with the same body return the original result. Different bodies or stale targets generate a conflict. Persist notes separately.
- A continuation acquires the session lease after the previous turn closes. If acceptance by a runner is ambiguous, reconcile before retrying. Advance the runner cursor only through acknowledged input. Messages arriving during inference wait for the next turn. Distinguish viewer read cursors from session input cursors.
- On a healthy resume, use a small delta. Include relevant comments, corrections, changed requirements and links to new evidence. A plain comment never triggers a run. Revalidate permission and the candidate fingerprint. If approved instructions or source state changed materially, use a verified checkpoint and current sources in a fresh session. The digest excludes ordinary additions to the discussion.
- Keep the stage in `spec`. Status moves from `waiting_input` through `queued` and `working` to another question or `awaiting_review`. Human sign-off is a distinct command. Do not commit provider transcripts, private handles, partial tokens or secrets.

## Example payload to a compatible session

```json
{
  "ticket": "LAB-01",
  "visit": "spec-1",
  "context": "ctx-spec-1",
  "mode": "resume",
  "after_seq": 2,
  "through_seq": 3,
  "changes": [
    {"id": "m3", "kind": "answer", "reply_to": "m2", "text": "Trigger once per press."}
  ]
}
```

An adapter can send the payload as a new turn on an explicitly selected native session. No file is needed for a one-line answer. A runner with file-only input can receive a disposable local file. Verify the installed adapter against [Codex App Server](https://developers.openai.com/codex/app-server/) or [Claude Code programmatic usage](https://code.claude.com/docs/en/headless). Provider billing and context caching remain separate from this delivery format.

## Prototype boundary

The demo implements one local sample ticket. Its scripted state machine persists the thread and pending work in one atomically replaced JSON file. It broadcasts a full small snapshot over Server-Sent Events on each update and reconnect. Only the simulated runner receives the incremental payload. The sample does not authenticate separate team members, call a provider, publish to Git or run approvals. Use a single local demo process.

## Attributed thread

DV-210 implements `GET /v1/tickets/{id}/messages` and `POST` to the same route. A snapshot has the ticket revision, messages and the number of pending Markdown exports. Send the revision in a quoted `If-Match` header and a distinct `Idempotency-Key` for each intended message. The body accepts `text` (1–4,000 characters, with nonwhitespace content) and optionally `corrects`. A correction must point to an uncorrected message or correction by the same author in the same ticket. The new record has both `corrects` and `reply_to`. Never update the original.

The daemon assigns the author from the connection type, the current stage, UTC time and a new message ID. A single SQLite transaction saves the message, local sequence, request receipt and pending export flag. The worker publishes the complete Markdown file without clobbering another version. The next thread access retries unfinished exports, including after process death. Preserve the private runtime directory until all pending exports clear. A changed or missing exported file blocks further writes for reconciliation. Explicit Git staging and review remain separate.

Existing bootstrap notes, handoffs and other saved messages load in timestamp and ID order with parents before replies. Sequences stay in the local journal. A new worker can rebuild the timeline from the records alone. An unsent draft remains in the current form after a failed request. Commenting grants no approval and schedules no runner.

## Blocking questions

A standard worktree opened from the backlog now starts a Spec visit with public `visit_id` and `context_id` references. A manually initiated agent question needs that visit and the assigned worker. Native handles and run permissions are independent. Post to the message route with `kind: question`, text and optional suggestions. The immutable question's ID doubles as the pending decision ID. Its revision starts at 1. The ticket stays in Spec and its status becomes `waiting_input`. Only `local:owner` can answer through a viewer grant. Send `kind: answer`, `text`, `reply_to`, `visit_id`, `context_id` and `question_revision`.

Record a successful answer, request receipt, ticket update and single queued continuation together in SQLite. Reconcile a pending ticket update against the exact prior revision on thread access. A competing write needs review. Check the pending decision against the last immutable question on this visit. A mismatched ID, prompt, recipient, suggestions, context or status blocks replies until reconciliation. Replaying a request ID for the same caller and content returns the receipt. Stale visits, foreign identities and conflicting second answers fail. Ordinary messages never modify the queue. The original remains readable after an answer correction.

Until a runner claims a turn, an explicit follow-up question with `after` can acknowledge the queued answer on that visit. The worker records the manual follow-up separately. A queued answer provides no evidence of model execution. Verified resumption and proposal approval have their own acceptance cases.

## Local event delivery

An authenticated `GET /v1/events` stream invalidates the board snapshot when a card or decision changes. A ticket subscribes to `GET /v1/tickets/{id}/events?after={sequence}` with its bearer header. A new subscription always starts with a consistent replacement snapshot, including after a reconnect. Only new committed messages for that ticket follow. Each pushed update carries the saved message ID, local sequence, status, pending question, current revision and queued answer IDs. A replayed command sends no additional event. The viewer merges duplicate acknowledgments by ID and requests a snapshot if it sees a gap. Heartbeats keep the browser connection open without contacting a model.

The server checks the local grant on each delivery and closes slow streams to limit buffering. The client retries an interrupted stream with a bounded delay. A daemon restart requires a fresh viewer grant. My decisions shows open items addressed to the local viewer. Choosing a suggestion only fills the field. Reply and comment are separate submissions. A competing answer never redirects an existing draft to a different question.

## From a backlog task to its first provider turn

[DV-278](../../tickets/DV-278/ticket.md) names the standard backlog action **Start specification**. Call the existing worktree command with the card revision and one retry key. Its receipt and the current ticket establish the branch, folder and visit. A blocked dependency or tracking epic has no launch action. Preserve manual prototype behavior.

On a scoped [viewer session](../arch/adr-27-spec-viewer.md), open a separate review after a successful start. Reopen it from the discussion in the same Spec visit. Never start a turn from a card read, preview, dismissal or comment. A confirmed discussion continues on matching answers throughout the same Spec visit. Opening a review leaves previous grants and queued answers unchanged. Show the worker, pinned profile, exact model, account mode, network access, instruction files and requirement references. The owner can inspect the selected sections and messages. A resume shows only new text. Show the input and account scope without asking for a call count. Show a configuration or permission remedy without launching or rewriting a profile.

Bind the confirm button to the current reviewed input, visit and provider binding. Keep the existing revision as the retry key. Require a deliberate refresh after a conflict. An accepted discussion can publish a question or proposal. The proposal gate and manual transition remain independent.

## Reviewed provider discussions

[DV-227](../../tickets/DV-227/ticket.md) and [DV-292](../../tickets/DV-292/ticket.md) use `{"discussion":"start"}` on the turn preview and launch endpoints. A local owner can start from the CLI with `ticket discuss ID [--authorize REVISION]` or delegate the start to a [scoped viewer](#from-a-backlog-task-to-its-first-provider-turn). Review the selection, prompt sources, worker, model, input digest, public visit and context, and message IDs. The confirmed operation records `authorization: visit` and starts the first call. A retry of that request returns the original receipt. Each matching answer triggers one continuation. A standalone ask or a manual agent question grants no automatic continuation.

Follow [ADR-30](../arch/adr-30-discussion-access.md) for existing projects. Reject old numeric commands. Read earlier receipts without changing them. If a previously limited discussion has a saved answer, expose `discussionReview` and wait for one reviewed continuation. A confirmed discussion survives restarts with a compatible binding. New work in another visit requires its own start.

The worker reserves the worktree and the conversation together, records a running receipt and stages the ticket status update in one SQLite transaction. Compare the ticket body, stable header fields, project definition, pinned workflow, instructions, worker settings, login, executable and registered workspace before resuming. The same role and visit must still own the private thread. Check the returned handle before sending input. A foreign or lost thread, a changed workspace and an unverified grant block input.

On the first turn include the ticket type, title, description and selected current messages. A later turn contains a question reference through the new answer, plus eligible local contributions after the confirmed sequence. Keep IDs and sequence bounds in the receipt. Skip the runner's own previous output. A note that arrived during inference prevents the cursor from advancing past that note. A later Git import cannot inject input into a standing grant.

Only a checked provider result can append as `agent:codex`. In one transaction record the immutable message, pending question or review state, session binding, acknowledged cursor and final receipt. Release the worker slot after process exit. While waiting, keep the private thread on disk without a resident runner. On a matching reply, save and acknowledge the answer before scheduling work. Retry queued work on startup or slot release. A blocked reply exposes `continuation_error` and remains available to the owner. An interrupted or uncertain provider attempt cannot replay automatically. Keep approval separate.

A reply can move from queued to running while the user is composing a note. During that handoff, the snapshot also exposes `comment_revision`. Only a new text-only comment can use this value for `If-Match`. It covers the current dispatch, ticket contents, visit and context across this single status change. A later question, a different answer or changed ticket content invalidates it. Send corrections, questions and answers against the exact ticket revision.

## Project sources and draft files

[DV-327](../../tickets/DV-327/ticket.md) implements the [project source decision](../arch/adr-36-ticket-source-access.md). The access preview names the candidate, number of available paths, unavailable submodules and whether the role can draft edits. Only the worker resolves paths.

- `project_files` lists up to 100 paths. Use `path` for a path substring, `contains` for a literal content match and `offset` for the next page. `read_source` takes the exact path and optional character offset. Both tools return a continuation offset or null.
- `edit_specification` accepts a path under `.vibe/docs/specs/`, one unique fragment from the body in `before` and replacement Markdown in `after`. New files take an empty `before` and a complete revision 1 draft. Each changed file gets one revision increment per proposal. Repeated edits within the same turn compose. Resubmit the complete set of edits on a new turn. Questions and epic plans discard temporary edits.
- The worker keeps draft contents in local SQLite by digest. The review response exposes a patch, file path, spec ID and affected requirement IDs for each change. The proposal revision includes the draft digest. A successful owner approval on a clean worktree creates a local commit with traceability trailers, records its SHA and binds the gate to the resulting workspace. The same approval request returns the original receipt. A changed input blocks the approval.

## Corrected drafts and the specification gate

[DV-228](../../tickets/DV-228/ticket.md) keeps each correction in the ticket. A normal continuation sees the new correction and its link. A fresh context resolves prior decision chains before sending the latest value once per question. If the queued answer was itself corrected, the dispatch keeps the old receipt and carries the current value with the question ID. The handoff includes only choices available through the dispatched sequence.

The owner can send `{"discussion":"revise"}` to the turn preview and launch endpoints. Use `ticket revise ID` to preview. A changed answer or governing input permits a single replacement proposal from a verified checkpoint. The draft records the response it revises. If another question is still open, keep the same pending question, visit and status. A conflicting new question from the runner fails the attempt. An answer arriving during revision invalidates its output. Recover the queued answer using its receipt.

`GET /v1/tickets/{id}/specification` joins local receipts, checkpoints and verified messages with the registered worktree, current ticket and governing sources. The response includes the current effective answer IDs, latest draft, preceding change, open question, stale reasons and gate. A draft combines a provider response with the decisions available on dispatch. A question identifies an unresolved criterion. An imported author string is insufficient to validate a receipt.

Only a local viewer can submit `POST /v1/tickets/{id}/specification/approve` with `{"decision":"approve","proposal":"MESSAGE_ID"}`, a quoted `If-Match` on the displayed proposal revision and a distinct `Idempotency-Key`. Recheck the gate and the current inputs. Record one immutable decision bound to that proposal, exact revisions, actor and visit. An identical retry returns the saved receipt even after expiration. Check the current gate separately. Remember observed drift on the worker so restoring the prior files cannot silently reactivate the decision. Any later transition must recheck the gate.

The single-user boundary assumes a trusted worker owner controls browser grants. The CLI command identity, ordinary comments, imports and provider completions cannot approve. Keep runner processes outside the private worker directory. Authenticated team roles and delegation belong to Release 2.

## My decisions

[DV-003](../../tickets/DV-003/ticket.md) adds an `inbox` to browser responses from `GET /v1/board`. A local viewer receives one row per decision, ordered by priority then earliest deadline with unscheduled items last within a priority. The board edit revision continues to cover its source records. Elapsed time alone cannot invalidate a task creation request.

Check each blocking question against the immutable thread. Include the current ticket revision, public visit and message ID. A new Spec worktree starts in `awaiting_review` before a proposal exists. Show a native review only when the verified gate is `awaiting_approval`. Link it to the latest proposal ID and digest. A ticket with a portable review request and no visit opens its record without granting an approval. Release 1 uses the authorized local reviewer. Assignment to a task alone grants no permission to answer.

For an `authorized_reviewers` item in `artifacts/manifest.yaml`, show its opaque ID, exact source revision and expiration from the warning boundary up to expiration. Use `artifacts.warn_before_hours` in `project.yaml`, defaulting to 48 hours. Keep this notification separate from availability. The viewer schedules a local refresh for `next_change`. Signal an incomplete inbox for a conflicting thread or unreadable manifest. Omit private paths and labels.

A revision link contains only public IDs and the selected revision. A valid browser session is still required. Resolve a link against pending items before opening a ticket. Reject a superseded selection. Preserve the existing reply and approval checks. A saved answer, correction, replacement draft or decision invalidates the board snapshot in every connected viewer.
