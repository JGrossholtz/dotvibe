# dotvibe

**Set the quality standards for software you build with AI.**

With dotvibe, you decide what your coding assistant should test, what to
look for in a code review, and when to ask for your approval. Design the
workflow in your browser and reuse it for every change.

## Why dotvibe?

You filter a list of 1,200 orders down to 12 and click **Export**.
The file downloads successfully. It contains all 1,200 orders.

Whether you manage the product or write the code, you can describe the
expected result in plain language. The file should contain exactly the
orders that match the filters.

In dotvibe, you can turn that requirement into a series of checks.

1. Ask the assistant to write and run an **automated test** that compares
   the exported orders with the filtered list.
2. During **code review**, have it check that the screen and the export
   apply the same rules, even when no orders match.
3. Before **final approval**, ask for the test results, review findings,
   and a sample file so you can verify the 12 orders yourself.

![The dotvibe editor showing two exits from Code review, one to User validation and one back to Implementation](https://raw.githubusercontent.com/JGrossholtz/dotvibe/main/doc/images/workflow.png)

Each card describes a task. Each arrow says what happens next. A failed
test or a review finding can send the work back for correction before it
reaches you.

## Install

You'll need Git, npm, and **Node.js 22 or later**. Run both commands in
your terminal to install dotvibe and start its local server.

```sh
npm install --global git+https://github.com/JGrossholtz/dotvibe.git
dotvibe install
```

On Linux with systemd, the installer offers **http://vibe.localhost**.
Choose **Yes** to let `sudo` reserve local port 80. The server runs as your
user. Choose **No** to use **http://vibe.localhost:4242**. The installer
also uses port 4242 if port 80 is busy or administrator access is unavailable.

Upgrading from an earlier version? Save your changes before running
`dotvibe install` again. It keeps your projects and prints the new address.

## Quick start

In your project folder, run `dotvibe init` once. Then run `dotvibe` to open
the editor in your browser.

```sh
dotvibe init
dotvibe
```

Build a workflow that gives you the final decision on each change.

1. Click **Agent** and enter “Show me the test results and review findings.
   If you cannot run a check, stop and explain why. Wait for my approval
   before finishing.” Click **Save agent**.
2. Use **Add step** to create the four cards below in order. Set each
   card's **Title** and **Text**.
3. Under **Exit conditions**, enter each condition and choose its
   destination. Use **Add exit** for the second outcome on a card.

| Title | Text | Exit condition → Destination |
| --- | --- | --- |
| Implementation | Make the requested change and address any reported issues. | Ready to test → Automated tests |
| Automated tests | Write a test for the expected behavior and run it alongside the existing tests. | All tests pass → Code review<br>A test fails → Implementation |
| Code review | Check for missed cases and unintended changes to existing features. | No fixes needed → User validation<br>Fixes needed → Implementation |
| User validation | Show me how to verify the result with a sample and ask for my decision. | I approve → End<br>I request changes → Implementation |

Click **Save workflow**, then **Start** → **Copy**. Paste the prompt into
your coding assistant in the project folder and add your request.

> Export exactly the orders that match the selected filters. Check what
> happens when no orders match and show me a sample export with 12 orders.

dotvibe saves the workflow and prepares the prompt. Your coding assistant
performs the checks and reports the results for you to review.

## Documentation

### Delegate a review

Open **Plugins** inside a project and enable the bundled **Multi-agent**
plugin. In **Agents**, name the supervisor and save its instructions.
Create a **Developer** agent with two sessions, **Build** and **Review**.

In **Workflow**, assign **Implementation** and **Automated tests** to
**Build**. Give **Code review** its own **Review** session. Keep **User
validation** on the supervisor's **Main** session. Save the workflow.
If the reviewer requests changes, the supervisor can return to the exact
conversation that produced the patch.

With a provider enabled, select a model and a default effort in **Agents**.
In **Workflow**, open a step and choose **Reasoning effort** under
**Agent session**. Set **High** for a review or choose **Default** to
follow the agent's setting. Other steps using the same session keep their
own choices.

Run `dotvibe plugin agents assignments` in the registered project to
inspect assignments and explicit effort overrides as JSON. To check a
specific run, use `dotvibe run plugin RUN agents assignments` with its run ID.

Use **Start → Copy** with a supervisor that can create and resume native
subagents and run the dotvibe CLI. Your assistant controls the model and
reasoning effort during a manual start. Provider plugins can supply
preferences in **Agents**. You can try the workflow without one.

### Run with the local Codex CLI

Enable **Codex** in the project’s **Plugins**. Run `codex login` with
ChatGPT first. The launcher prefers `~/.local/bin/codex` and needs a
recent CLI with `--effort`, `--no-subagents` and `--ignore-user-config`.
In **Agents**, choose a Codex model for the supervisor and save. Click
**Start** to launch a tracked run immediately and follow it in **Runs**.
To copy the prompt instead, check **Start manually** on the supervisor
and save. Unchecking it restores the saved model and reasoning effort.
Without a supervisor model, **Start → Run with Codex** remains available.

Launching a run with Codex grants it
workspace write access and uses your ChatGPT allowance. API key logins
are rejected. Your local CLI must be able to reach OpenAI.

When a tracked run pauses for a question, answer in **Runs → Resume**
or in the original supervisor chat. The supervisor reads the current step
with `dotvibe run current RUN`, sends a decision with `dotvibe run signal`
and replies in plain language. Dotvibe updates the
step after the turn finishes. A delegate chat cannot advance the run.
You can keep the supervisor terminal open between steps. Dotvibe uses
[`codex queue`](https://learn.chatgpt.com/docs/developer-commands?surface=cli#codex-queue)
to deliver the next turn to the open local session. Wait for the next
question before replying. If the session is unavailable or uses different
settings, close it and use **Runs → Resume**. Completed runs stay in
**Runs** and their markers disappear from the workflow.

For runs paused before this update, answer once through **Runs → Resume**
to give the supervisor the new instructions.

Wait for **Paused** or **Completed** before opening a conversation.
Click **Open chat** on a current or previous step to inspect its conversation in the ChatGPT
desktop app. The device running your browser needs the original local
Codex history. You can also copy `codex resume <id>` to reopen that chat
in a terminal, even for a completed run. Opening a chat leaves run
progress unchanged. Use one client at a time. If the conversation is
read-only, close it in the other client and retry after the turn ends.
The [provider guide](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/codex.md)
includes a review loop with separate conversations.

### Pause and resume work

Choose **Track this run** in **Start** to keep a history with a single
supervisor. Delegated steps always use tracking. Copying creates nothing.
The supervisor runs the first command in the registered project folder,
then works from a snapshot of the workflow and all assigned instructions.

Each project numbers its runs from **#1**. On the matching workflow,
a numbered triangle appears above the current step of each running
or paused run. Click a triangle to open that run.
Open **Runs** to see the current step and retrace earlier steps, including
retries, exit conditions and notes. Scroll past the reports to **Run configuration**
for agents, sessions and the workflow snapshot.
For a paused manual run, choose **Resume** and paste the prompt into the original
supervisor conversation. The run stays paused until the supervisor confirms.
See the [run commands](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/runs.md#supervisor-commands) and the
[multi-agent walkthrough](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/multi-agent.md).

### Edit a workflow

- Click a card to edit a step. Click an arrow or its **Text** button to
  add instructions for that outcome. dotvibe preserves your edits when
  you rename a step or change a destination.
- Write conditions so only one matches at a time. The prompt asks the
  assistant to stop and explain if none or several match.
- Each exit can lead to any step or **End**. In a branching workflow,
  connect a new step by choosing it as a destination. Every step must be
  reachable from **Start**.

### Reuse a workflow

| Project file | What it contains |
| --- | --- |
| `.vibe/agents/project/AGENT.md` | Supervisor instructions |
| `.vibe/agents/<agent-id>/AGENT.md` | Instructions shared by that agent's sessions |
| `.vibe/skills.md` | Steps, session assignments, conditions and transitions in a generated JSON block |
| `.vibe/plugins/<id>/` | Optional project settings and plugin data |

To reuse the plan, copy `.vibe/` into another project and run `dotvibe init`
there. Open the editor to update any paths or commands specific to the
original project. Review plugin data before sharing it. A copy needs its
own local approval before any plugin can run.

Run history, reports and conversation IDs stay in your
[user state directory](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/runs.md#user-history). If you **moved**
the project, use the reconnect command shown in **Home** from the new
folder before running `init`. Verify both paths and confirm to keep your
history. Enable the project's plugins again after reconnecting.

### Use a plugin

**Project notes** and **Multi-agent** come with dotvibe and start unchecked. On **Home**,
the **Plugins** checkboxes install or remove a package for your account.
All projects share one installed version. Only add packages you trust.

If a plugin declares account settings, click **Configuration** under
its name in **Home → Plugins**. Save once for all projects where you
enable it. These values stay on your computer in plain text. Keep API
keys and other secrets out of these fields.

To discover your own plugins, open **Home → Plugins → Sources**.
Add a local folder such as `~/dev/team-plugins` with one plugin per
subfolder. Each plugin needs a `plugin.json` and an `index.cjs`. When
two packages share an ID, choose the source before installation.
Removing a source keeps installed copies available.

Installing copies the manifest and handler into the user's configuration
directory. A dotvibe update leaves those copies intact. If you have an
older copy of **Project notes** or **Multi-agent**, uncheck it in Home
and check it again to install the new version. This revokes all project
approvals for that plugin. Enable it again in the projects that need it.
Your settings, instructions and workflow stay in place.

Open **Plugins** in a project to enable a package there. This installs it
if needed. Other projects keep their own settings and activation choices.
Disabling a plugin here clears only its project `settings.json`. Agent
names, preferences, instructions, plugin output and run history stay in place.
The editor warns when a plugin is unavailable. The supervisor handles
steps assigned to its sessions. Enable the plugin before saving to keep
its workflow data. The next workflow save removes inactive plugins'
step fields and sessions.

Pause runs that use a plugin before changing its settings, disabling it
or uninstalling it. Home identifies the project and run number. Resume
with the original assignment editor enabled for delegated steps.

Try enabling **Project notes**, add a note and enter a **Note reference**
on a step. Its card shows the reference. The inspector previews the
instructions added to that step while keeping your own text editable.
Save and click **Start**. Run `dotvibe plugin notes list` in the project
folder to read your notes.

Users and agents can run `dotvibe plugin` to discover commands in the
current project. Use `dotvibe plugin <id-or-alias> <command> [arg...]`
to call one. For example, `dotvibe plugin notes add "Review the release plan"`
saves a note. Quoted arguments keep their original boundaries.

Plugins can create folders and text files under `.vibe/`, including
agent instructions. Updates require an exact match with the previous
text. The workflow and project supervisor remain protected.

Build your first plugin with the [plugin API reference](https://github.com/JGrossholtz/dotvibe/blob/main/doc/api/plugins.md).
Its examples form a working package. See the [plugin guide](https://github.com/JGrossholtz/dotvibe/blob/main/doc/arch/plugins.md)
for reusable tests and the [plugin specification](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/plugins.md)
for the design.

### Open and manage projects

- Run `dotvibe` from a registered folder to open it. Elsewhere, it opens
  **Home**, the pinned tab that lists your projects. Each open folder has
  its own tab inside the page.
- Run `dotvibe` once to authorize your browser at the installed address.
  You can then bookmark **Home** or a project. Repeat this step if you
  clear site data or switch browser profiles.
- `dotvibe --no-open` prints a link. Keep it private because it grants
  access to your local workspace.
- `dotvibe stop` stops the local server and keeps your projects registered.
  On port 80, visiting a bookmark starts it again while you're signed in.
  On port 4242, run `dotvibe` to restart it.

See the [V1 specification](https://github.com/JGrossholtz/dotvibe/blob/main/doc/spec/v1.md) for the full walkthrough and the
[architecture](https://github.com/JGrossholtz/dotvibe/blob/main/doc/arch/v1.md) for the file format and local server settings.

## Development

From a checkout of this repository, install dependencies and run the
Node.js and Chromium tests. They use temporary projects and isolated servers.

```sh
npm ci
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

When changing the plugin API, run `npm run docs:plugins` to update the
reference and `npm run docs:plugins:check` to verify it. Only these
commands fetch the documentation generator if it is missing from the
npm cache.

To try your local changes, run `export PATH="$PWD/bin:$PATH"` from the
repository root. Set `DOTVIBE_HOME` to a separate absolute directory before
running `dotvibe install` to use an isolated project registry and server.
