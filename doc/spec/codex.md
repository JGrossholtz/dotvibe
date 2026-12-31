# dotvibe · Codex CLI provider

The optional **Codex** plugin uses the locally installed Codex CLI and
the user's [ChatGPT sign-in](https://learn.chatgpt.com/docs/auth).
The CLI contacts OpenAI under that account's usage limits. Dotvibe
does not call the model API directly, request keys or store credentials.

## 1. Start a tracked workflow with Codex

**Goal.** I can start the supervisor in my project without copying a
prompt or configuring a second account.

Enable the bundled **Codex** plugin in one project. In **Start**, choose
**Run with Codex**. Opening the dialog or choosing **Copy** never starts
a process. Show the working folder and explain that Codex can edit the
workspace and use the signed-in account's allowance.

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
Start a workflow that asks which file to edit. Double-click the launch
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
two sessions of the same agent. Record the exact thread ID reported by
[Codex CLI](https://learn.chatgpt.com/docs/non-interactive-mode) under
provider `codex`. Keep IDs out of project files. A new run starts fresh.

All sessions work in the run's current folder, including an attached
worktree. Each delegate receives its frozen instructions, effective step
prompt and relevant evidence or feedback. It returns its result to the
supervisor. Only the supervisor directs the workflow.

On return, resume the exact recorded thread. Never select the latest
conversation or replace a missing binding. If a thread cannot be resumed,
the folder is invalid or the provider reports a different ID, pause before
taking an exit and identify the affected step and session. In **Runs**,
copying `codex resume <id>` for a bound visit leaves progress unchanged.

**Acceptance test.** Assign **Build → Review → Build** to two sessions
of the same agent. Ask Build to remember a private word and share only
its patch. Have Review request one correction. Verify distinct thread
IDs, recall of the word on return to Build and delivery of the review
feedback. Apply a higher effort only to Review. Compare the commands for
all three visits, then repeat in a fresh run and check for new IDs.
Simulate an unavailable Build thread on return and verify a pause with
no replacement, exit or repeated work.
