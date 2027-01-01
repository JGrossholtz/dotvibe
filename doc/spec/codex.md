# dotvibe · Codex CLI provider

The optional **Codex** plugin uses the locally installed Codex CLI and
the user's [ChatGPT sign-in](https://learn.chatgpt.com/docs/auth).
The CLI contacts OpenAI under that account's usage limits. Dotvibe
does not call the model API directly, request keys or store credentials.

## 1. Start a tracked workflow with Codex

**Goal.** I can start the supervisor in my project without copying a
prompt or configuring a second account.

Enable **Codex** and select its model for the supervisor in **Agents**.
Save the profile. **Start** now launches one tracked run immediately
and opens **Runs**. Keep the working folder visible and indicate that
Codex can edit the workspace and use the signed-in account's allowance.
A delegate's settings never determine how a run starts.

- **Start manually** is unchecked by default and appears only on the
  supervisor. Checking it disables Model and Reasoning effort while
  retaining both selections. Save to make **Start** open only the copy
  prompt. Uncheck and save to restore direct launch.
- Without a configured supervisor launcher, keep the prompt dialog.
  With no supervisor model selected, an enabled launcher can still be
  chosen explicitly via **Run with Codex**. Opening the dialog or
  choosing **Copy** never starts a process.
- Reject stale supervisor settings before launching. Surface launch
  failures on the workflow page. Never retry with a different provider.
- Before each launch or continuation, require a working local CLI and
  confirmed ChatGPT authentication. Reject API key login, unknown login
  methods and alternate billing routes. Never pass API keys to Codex,
  change the user's login or fall back to another provider. If usage is
  exhausted, stop and explain the issue.
- Start one tracked run from the reviewed revision. A duplicate submission
  cannot start a second supervisor. Use the frozen instructions, workflow,
  plugin contributions and dialogue language. Respect local sandbox and
  approval restrictions.
- Show progress and the supervisor's last reply in **Runs**. Keep the
  workflow status separate from the CLI process status. Only the supervisor
  evaluates exits, runs the chosen transition prompt and records progress.
  A completed Codex turn alone never completes a workflow.
- On a question or failure, pause at the current step. Let me answer from
  **Runs** and continue in the same supervisor conversation, including
  after a daemon restart. Never replay a turn automatically.

**Acceptance test.** Enable Codex in Atlas and leave it off in Birch.
Save a Codex model on the Atlas supervisor, check **Start manually**,
save and reload. Check the disabled selections and verify **Start**
offers only the prompt. Clear the checkbox and save. Use **Start** to
start a workflow that asks which file to edit. Double-click this
button and verify one run and one conversation. Restart dotvibe after the
question, answer it and verify the same supervisor finishes the run.
Check that Birch still offers **Copy**. Repeat with a missing CLI, an
API key login and an unrecognized login response. No prompt may be sent
in any of those cases.

## 2. Keep a conversation for each Multi-agent session

**Goal.** I can send work back to the original implementer after a review
without giving the reviewer the implementer's private conversation.

With [Multi-agent](multi-agent.md) enabled, choose Codex models and
reasoning efforts in **Agents**, or keep **Default**. Use the chosen model
and effort for each assigned turn. A step override applies only to that
step. Preserve the choices reviewed at launch. Report unsupported choices
before sending work. Manual **Copy** keeps its existing behavior.

Use the [run's session bindings](runs.md#supervisor-commands). Resolve the
current assignment by instance ID. Keep one Codex thread for `primary`
and a distinct thread for each other instance on first use, even for
two sessions of the same agent. Capture the exact `thread_id` from the
[`thread.started` event](https://learn.chatgpt.com/docs/non-interactive-mode)
for the supervisor and each delegate. Bind the supervisor to `primary`.
On first delegation, the supervisor records the returned ID with
`dotvibe run bind RUN INSTANCE codex THREAD_ID` before advancing.
Dotvibe keeps these bindings in the run's private `sessions.json`.
A new run starts fresh.

All sessions work in the run's current folder, including an attached
worktree. Each delegate receives its frozen instructions, effective step
prompt and relevant evidence or feedback. It returns its result to the
supervisor. Only the supervisor directs the workflow.

On return, use the ID from `dotvibe run resolve RUN STEP` to continue
with `codex exec resume <id>`. Never select the latest
conversation or replace a missing binding. If a thread cannot be resumed,
the folder is invalid or the provider reports a different ID, pause before
taking an exit and identify the affected step and session.

**Acceptance test.** Assign **Build → Review → Build** to two sessions
of the same agent. Ask Build to remember a private word and share only
its patch. Have Review request one correction. Verify distinct thread
IDs, recall of the word on return to Build and delivery of the review
feedback. Apply a higher effort only to Review. Compare the commands for
all three visits, then repeat in a fresh run and check for new IDs.
Simulate an unavailable Build thread on return and verify a pause with
no replacement, exit or repeated work.

## 3. Reopen a conversation from an old run

**Goal.** I can find the exact Codex conversation used for a particular
step, even after the workflow has changed or the run has finished.

In **Runs**, show the full Codex session ID and a copyable
`codex resume <id>` command for the assigned instance in **Current step**,
each visit in **Previous steps** and **Final step**. Use the original
run's frozen assignment and recorded binding. This includes earlier
runs with recorded Codex IDs. Never guess an ID for an unbound step.

For provider-managed runs, wait until the run pauses or finishes before
offering **Open chat** or a copyable resume command. This includes earlier
visits that may share a conversation. Explain the wait on the current
step and restore the actions automatically. Manual runs keep their actions.

Beside the copy button, **Open chat** opens the recorded thread in
the desktop application on the device displaying dotvibe. The Codex
provider declares the [local thread link](https://learn.chatgpt.com/docs/reference/commands#chats).
The browser may ask for permission. The desktop app needs access to
that local conversation. The link does not transfer it between devices.

Opening a conversation leaves run progress unchanged. **Resume** in
**Runs** continues the supervisor. Keep the command available when
there is no desktop app or a legacy session ID cannot form a thread
link. Never open a new chat or substitute the supervisor for a delegate.

**Acceptance test.** Finish the Build → Review → Build run, reassign
Review in the editor, start another run and restart dotvibe. Open the
finished run. Verify that both Build visits display the same original
ID and Review displays its own. Verify that **Open chat** targets the
same ID as each command. On a device with those local chats, open Review
and verify the original conversation. Check that the finished run stays
completed and the new run is unchanged.

## 4. Continue a paused run from the supervisor terminal

**Goal.** After a Codex supervisor asks a question, I can answer in
the original terminal conversation and see the workflow continue without
entering the same answer in **Runs**.

For a Codex-launched run paused on a supervisor question, opening the
conversation alone leaves progress unchanged. When the user replies in
that thread, use only a new completed supervisor turn for this paused
visit. A further pause updates the question in **Runs**. A valid advance
follows the recorded exit from the current frozen step exactly once.
Update the marker and history, then start the next step automatically
under its recorded assignment. Never replay the transition prompt.

If Codex refuses a supervisor resume **before the turn starts** because
the bound thread already has a writer, send one instruction request to
that thread through the local [Codex queue](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-queue).
Check the working folder, provider, model and effort against the frozen
choices. The queued message contains a command to read the instructions
for this turn. Keep the actual prompt and user reply out of command-line
arguments. Never queue after a turn has started or for an unrelated error.

Only accept a completed turn matching that request and its fresh ticket.
If the chat settings differ or delivery fails, pause and tell the user
to close the chat and use **Runs → Resume**. An exit to **End** removes
the marker and keeps the finished run and its history in **Runs**.

Ignore user-pasted decisions, partial output, other threads and stale
or duplicate decisions, including after a restart or concurrent **Resume**.
If the visit cannot be verified or the exit is invalid, keep the run
paused and explain how to continue through **Runs**. Preserve manual starts.

**Acceptance test.** Pause run #1 at **Preparation**. Reopen its supervisor
in a terminal and check that the marker stays put. Answer the first
question and verify that the approval request replaces it in **Runs**.
Approve in the terminal. Verify that **Implement test** starts once
without a browser refresh or another reply. Repeat the same advance and
restart the daemon. Check for one history entry and one test visit.
Repeat with a different thread and an invalid exit, each on a fresh
paused run, and verify that neither moves the marker.

Keep the terminal open through two consecutive questions. Choose a color,
wait for the supervisor to ask for confirmation, then confirm. Verify that
the marker moves to the second step, disappears after confirmation, and
that **Runs** lists exactly one visit for each step.

### Supervisor commands and readable replies

Use the dotvibe CLI for workflow operations. From the project root or
the run's attached worktree, `dotvibe run current RUN` reads the frozen
step, assignment, visit number and exits without contacting the daemon.
It never changes run state or returns conversation IDs.

For a queued turn, `dotvibe run instructions RUN TICKET` reads the pending
prompt in the run's working folder. The private file `supervisor-turn.json`
in the user’s run directory is valid only for the matching running visit
and ticket. Remove it when the turn ends or is interrupted, including
on daemon restart. A delayed request cannot retrieve another turn's prompt.

A supervisor sends one decision per turn with `dotvibe run signal TICKET pause`,
`dotvibe run signal TICKET delegate` or
`dotvibe run signal TICKET advance EXIT`. Dotvibe supplies the ticket
and allowed exits for the current visit. The final chat reply is normal
text in the selected dialogue language. Use that text for the question,
handoff or history note. Keep machine decisions out of chat messages.

Only a successful command from the bound supervisor counts. Apply it
after the turn finishes. A command in another shell has no effect.
Opening a delegate's chat never authorizes workflow changes. When the
supervisor asks a question during a delegated step, show **Open supervisor
chat** next to the question, keeping **Open chat** for the delegate. Keep
the existing run inspection commands and manual workflow controls.

Leave earlier runs paused. Never replay previously recorded approvals.
Use **Runs → Resume** once to give an old supervisor the new instructions.
The next question can then be answered in its Codex conversation.
