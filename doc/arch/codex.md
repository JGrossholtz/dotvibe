# Tracked launches with Codex CLI

[Codex](../spec/codex.md) declares the `codex-cli` launcher, a model
catalog and the fixed words of a resume command. An independent plugin
can opt into the same [manifest contract](../api/plugins.md). The host
chooses the executable, arguments and working folder. Plugin handlers
retain their existing permissions and time limits. They never receive
credentials, conversation IDs or CLI output.

## Start and continue

The authenticated Start preview returns a separate revision per enabled
launcher. Include the tracked startup revision, provider approval and
manifest, dialogue language and agent preferences. Leave the manual
prompt and its revision alone. Include the supervisor profile revision
so the browser can detect a change since it loaded the project.

The host stores the supervisor's **Start manually** choice in the
active editor's `agents.json` as `project["start-manually"] = "true"`.
Omit the key by default. Keep the model and effort unchanged. In manual
mode omit all launch revisions and reject new launcher requests. This
preference has no effect on a paused run's frozen settings.

For a matching saved supervisor model and active launcher, **Start**
uses the same launch endpoint as the explicit provider button. Use one
request UUID per click on Start and keep it through any dialog retry.
The launch operation checks authentication and recomputes inputs before
publishing a run. Reuse an existing run for the same request. Lock the
provider with the run's other plugins. Freeze the selected model and
effort for each agent and use the step's effort override for its assigned
turn only. Explicitly restore Medium for catalog models supporting
it when the agent has no saved effort. This prevents a resumed thread
from inheriting an override. Validate choices against the enabled catalog before execution.

A browser launch returns the run ID without waiting for the workflow.
Runs refreshes while work is in progress. A continuation requires a
paused run, the current progress timestamp, the same provider, an intact
snapshot and the original supervisor binding. The user's reply goes to
that thread. A stopped daemon never automatically replays work. Treat
interrupted launches as paused and check the workspace before continuing.

## Execute a visit

1. Resolve the current instance from the verified run. Give the supervisor
   its frozen instructions, context, effective step and outgoing exits.
   The launcher manages the separate CLI processes on the supervisor's
   behalf. The manual prompt's native delegation commands do not apply.
2. Ask the supervisor for a CLI decision and a plain reply. `pause` carries a question or
   blocker. For a secondary instance, `delegate` carries the relevant
   evidence and instructions. Send the delegate its own frozen instructions,
   the assigned prompt and that message. Return its final reply to the
   supervisor in the primary thread.
3. Only the supervisor can request `advance` with a transition ID after
   evaluating the conditions and performing the exit prompt. Apply it
   through the existing run commands, which check the current step,
   binding and exit. Publish the same events as manual progress. Reject
   stale results, malformed decisions and skipped delegations. When the
   supervisor pauses after receiving the delegate's result, remember the
   visit number to avoid repeating the same work on continuation.

## CLI boundary

Prefer the user's installation in `~/.local/bin` before the daemon's
absolute PATH entries. Use a CLI supporting `--effort`, `--no-subagents`
and `--ignore-user-config` (checked with 0.180.0). Run `codex login status`
before sending work. Require ChatGPT sign-in and select the built-in
OpenAI provider with ChatGPT authentication for execution. Pass a limited
environment without API keys or endpoint overrides. Never request trust,
disable the sandbox or invoke a shell. Use workspace-write and pass prompts
through standard input. See [authentication](https://learn.chatgpt.com/docs/auth).

Read [JSON Lines](https://learn.chatgpt.com/docs/non-interactive-mode)
from `codex exec --json`. Bind the first `thread.started` ID through the
run's bind operation. Pass `--no-subagents` only when creating a thread.
Codex rejects this flag on `exec resume`. Resume with the exact recorded
ID and verify the returned ID. Require successful process exit, a
completed turn and a final agent message. Discard intermediate tool
output. On failure, pause with the step and session, preserving existing
bindings. A failure before the first supervisor ID leaves no conversation
to reopen.

An interactive client can hold the supervisor's writer lock even between
turns. Only if `exec resume` reports an active writer for the exact ID
before `thread.started`, use [`codex queue`](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-queue)
on the local server with that ID. Verify the logged provider, working
directory and requested model and effort first. Queued work uses the
open client's permissions and settings.

Send a reference to `dotvibe run instructions RUN TICKET`. This offline
command requires the working folder, current progress timestamp, running
status and ticket to match the private pending prompt. Clear the file
on exit or restart recovery. Wait up to 30 seconds for the matching
request to appear in the supervisor log. Apply the usual signal checks
to that turn. A queue acknowledgement alone cannot move the run.

Use the frozen step assignment for historical commands and links, including
completed runs. The provider opts into `codex://threads/{sessionId}`.
Use the CLI thread UUID check for that route. Opening a chat leaves
run state unchanged and requires access to the original local history.
Test with `node --test test/codex.test.js test/codex.browser.js` using
a scripted local executable and isolated daemon profiles.

## Supervisor command channel

The supervisor can inspect `dotvibe run current RUN` from the project
or attached worktree. Read the local progress and verified snapshot
without performing daemon recovery. The caller has a different process
ID even while the daemon is healthy.

The supervisor runs one standalone `dotvibe run signal TICKET ACTION [EXIT]`
command per turn. Its output carries the decision over the provider's
command event channel. This works in a workspace-write sandbox with
loopback access blocked. The CLI validates the grammar locally. It cannot
change progress on its own. Only the daemon can consume the signal.
Use the final conversational text as the note or delegation instructions.

Each supervisor prompt supplies a fresh ticket. Accept one successful
execution matching both the command and its output. Never interpret a
user message, a quoted command, a delegate reply or a JSON chat message
as an instruction to advance. The frozen graph still determines the
valid exits and the assigned session.

After a supervisor question, remember the ticket, thread and visit with
the paused run. Follow only that local Codex thread under
`$CODEX_HOME/sessions` (default `~/.codex/sessions`). Match a subsequent
user turn, its command result and its completion by turn ID. Keep the
reader in the Codex adapter. Older runs without a ticket stay paused
until an explicit reply through Runs. If the local event log is absent
or incompatible, **Runs → Resume** remains available.

Check the saved pause, provider approval, snapshot and session again
before continuing. Feed the completed decision into the same loop that
handles CLI turns. A browser reply or an accepted advance invalidates
the old ticket. Reattach paused watches on daemon startup. Refresh the
visible paused run so the new question or next visit appears in place.
