# dotvibe · Workflow runs

I can pause a change, work on another branch,
then return to the same step, conversations and instructions. A **run**
is one execution of a project's workflow. It belongs to the core and
works with just the project supervisor.

## 1. Start a run with a fixed set of instructions

**Goal.** I can edit the project workflow while a run is in progress.
Every agent in that run continues to follow the original instructions.

**Start → Copy** prepares the prompt. Previewing or copying it creates
no execution. For a tracked run, the supervisor follows the prompt to
begin in the registered project before performing the first step.
dotvibe returns a new run ID, the working folder and the paths to the
frozen files. With manual starts, the user's tool launches the agents.

At that point, capture the saved workflow, including step assignments
and transitions, plus the supervisor's and every assigned agent's
`AGENT.md`. Include agents that may first run much later. If the saved
inputs, delegated session owner or contributed startup text changed
since the prompt was prepared, ask for a fresh prompt. Manual starts
ignore model and effort preferences that do not affect these inputs.
A missing input prevents the run from starting. Never publish a partial
snapshot.

```mermaid
flowchart TD
    P["Atlas · project .vibe/"] -->|Begin run| R["User history · Atlas ID<br/>Run 42 · Invoice export"]
    R --> S["Frozen workflow and agent instructions"]
    R --> W["Shared working folder"]
    R --> M["Coordinator / Main"]
    R --> D["Plugin data<br/>Test results and documents"]
    M --> B["Developer / Build"]
    M --> V["Developer / Review"]
    W -.-> G["Optional Git worktree · invoice-export"]
```

Each run has one supervisor conversation, identified by `primary`.
It alone evaluates exits and reports progress. Record its provider
and exact session ID when the tool exposes them. The
[Multi-agent plugin](multi-agent.md) associates each additional
instance with its own conversation on first use. All lookups are
scoped to the project and run. A new run starts with fresh bindings.

**Acceptance test.** Begin **Invoice export** in Atlas. Change the
review prompt, reassign a step and edit the reviewer's instructions
before the first review. Verify that Invoice export uses all three
original values, including on a second review. Begin **Receipt search**
and check that it uses the new values and a separate supervisor.

## 2. Share a working folder within a run

**Goal.** My reviewer sees the exact changes the implementer made,
while another run can work on a different branch.

The working folder defaults to the project root. A run can attach one
Git worktree, including one created during a preparation step. Record
its path and branch. All agents in the run use that folder for project
work. The daemon keeps the run and snapshot in the user's history
under the registered project ID. Removing a worktree leaves both intact.
A command issued from the attached worktree with the run ID resolves
back to that project without a second `dotvibe init`.

The core tracks the folder. An optional Git plugin can create and manage
worktrees and branches. Closing a tab, pausing or finishing a run never
deletes a worktree. If the folder disappears or its branch changes,
identify the problem and pause before continuing elsewhere.

**Acceptance test.** Attach different Atlas worktrees to Invoice export
and Receipt search. Let the first implementer edit a file. Its reviewer
sees the edit and the other run stays independent. Verify that Home
still lists Atlas once. Repeat a single run in a folder without Git.

## 3. Find and resume a run

**Goal.** After a break, I can see what needs my attention and continue
the right conversation without repeating completed steps.

**Workflow** is the main view and opens by default when I open a project.
**Runs** is a permanent project tab, available even with all plugins
disabled. Multi-agent adds **Agents** between **Workflow** and **Runs**.

**Runs** shows the full project history across workflow revisions,
including completed runs, with the most recently updated runs first.
With no runs, explain how to start one from **Workflow**.

Each project numbers runs in creation order, starting at **#1**.
Show the same number before the title in the list and details. A pause,
resume, completion or daemon restart keeps the number, even when the
list order changes. The CLI returns `number` alongside the stable `id`.
Use the ID for commands and file paths.

Each row also shows the status, last reported step and update time.
Select it to see **Current step** and its progress note first. **Previous steps**
lists completed visits, newest first. Show each step's title, completion
time, exit condition, destination and optional exit note. Repeating a step
adds another visit. Pausing, resuming and invalid exits add none. A
completed run shows its last visit once, at the top as **Final step**.
For older runs, indicate when earlier visits were never recorded. Only
show observed transitions, even if the workflow has a single path.

Below the history and any run reports, **Run configuration** groups the
working folder, optional branch, agents and sessions, snapshot and run ID.
**View workflow snapshot**
opens the original workflow and agent instructions read-only. Switching
tabs preserves the selected run and any unsaved editor changes.

| Status | What I can do |
| --- | --- |
| Running | See the last progress reported by the supervisor. |
| Paused | Read why the run stopped and choose **Resume** when ready. |
| Completed | Inspect the final result and snapshot. |

### Locate a run on the workflow

The core automatically shows a small downward triangle and the run
number in its [notification zone](plugins.md#step-notification-zones)
above the current step of each running or paused run. Use the same
status colors as **Runs**. Give each marker a label with the title
and status. Selecting it opens that run. Show multiple runs on the same
step side by side, in number order. Keep completed runs in **Runs**.

Show markers only when the displayed workflow matches the saved
workflow used to begin the run. Hide them while editing an unsaved
draft. A change to agent instructions alone leaves the workflow version
unchanged. Refresh the positions as the supervisor reports progress.

**Acceptance test.** With all plugins disabled, begin two runs,
pause one and advance the other.
Verify that their markers separate without reloading the editor. Click
the paused run's number and check its progress note. Save a revised
workflow and verify that neither old run appears on the new version.

### Resume work

The supervisor reports the current step on entry and records the next
step after following a transition. A pause records what remains to do.
Only the supervisor can confirm that work has resumed or reached
`end`. Closing the browser has no effect on a run.

For manual starts, **Resume** shows the original supervisor session,
working folder and a short prompt to paste into that conversation.
The prompt identifies the same run and its saved step. Copying it
leaves the run paused until the supervisor confirms continuation.
If the session ID is unknown, explain that the user must return to the
original conversation manually. If a known conversation cannot be
resumed or the worktree is missing, show the problem and keep the run
paused. Never silently create another conversation or change folders.

**Acceptance test.** Pause Invoice export at **Review**. Begin Receipt
search and confirm both appear in Atlas. Restart dotvibe, select Invoice
export, inspect its snapshot and choose **Resume**. Copy the prompt
twice and verify that the list still contains two runs. Confirm the
resume in the original supervisor session. Only Invoice export changes
state. Finish it and verify that its details remain available without
the resume action.

## 4. Keep plugin data with a run

**Goal.** When I reopen **Invoice export**, I can find its test results
and the description of the feature the reviewer checked, even if another
run has since tested a different change.

An enabled plugin can attach structured data to a specific run, including
references to records it already manages. For example, **Test results**
records the checks that passed and failed. **Documentation** links the
same run to revision 3 of document INV-12. Neither plugin needs to change
the workflow format or know how the other stores its data.

In **Runs**, show **Run reports** only when an enabled plugin has a view
for this run. Label each contribution with its source. I can expand it
to read details without leaving the run. Show only text the plugin
provides for display. If a view fails, keep the rest of the run usable.

The [plugin contract](plugins.md) keeps each plugin's data
separate from the frozen files and the supervisor's progress. It survives
a pause, daemon restart and completion. A plugin can attach a report
after completion without reopening the run. Disabling or uninstalling it
hides its view and preserves the data for a later approved activation.

**Acceptance test.** Attach a test report and INV-12 to Invoice export.
Open Receipt search and verify that it has its own test results and no
INV-12. Restart dotvibe and reopen Invoice export. Disable Test results
and verify that Documentation still works. Re-enable Test results and
check that the original report returns. Add a final report to a completed
run and verify that its status, step and snapshot remain unchanged.

**Planned support for files and folders.** A plugin will also be able
to attach files and nested directories to one run. Keep them under
`plugins/<plugin-id>/files/` in that run's user history. Copying `.vibe/`
must leave these files behind. See the [proposed plugin contract](plugins.md#attach-files-and-folders-to-a-run-planned).

## 5. Copy the whole project configuration

**Goal.** I can copy or commit the entire `.vibe/` folder without
including any run history. The folder contains the editable workflow,
agent instructions and project plugin files.

```text
<project>/.vibe/
  skills.md
  agents/
    project/AGENT.md
    developer/AGENT.md
  plugins/
    <plugin-id>/
      settings.json
      state.json
```

The daemon uses the project ID from the user's registry. Copying
`.vibe/` to a new folder and running `dotvibe init` there creates a new
registration with an empty **Runs** list. The copied plugin settings
still require local approval. Repeating `init` in the original folder
preserves its ID and history.

### User history

Keep all files for one run together. The default location is shown
below. When `XDG_STATE_HOME` is an absolute path, use it in place of
`~/.local/state`. Keep custom `DOTVIBE_HOME` profiles isolated.

```text
~/.local/state/dotvibe/runs/<project-id>/<run-id>/
  run.json
  sessions.json
  snapshot/
    skills.md
    source.md  (only when a plugin adds step instructions)
    agents/
      project/AGENT.md
      developer/AGENT.md
  plugins/
    test-results/state.json
    documentation/state.json
```

- `run.json` holds the project and run IDs, run number, title, status, last reported
  step, progress note, timestamps, workflow revision, working folder and
  optional branch. Its ordered `history` records each completed visit's
  step ID, transition ID, completion time and exit note.
- `sessions.json` maps each instance ID, including `primary`, to the
  provider and its session ID when available. Keep conversation history
  and credentials out of these files.
- `snapshot/` is read-only for the lifetime of the run. Its `skills.md`
  includes the instructions that plugins add to each step. If these
  change the saved workflow, retain the original in `source.md`. Resolve all
  workflow and agent paths against this directory. **View workflow snapshot**
  and **Resume** use the same resolved path. The source code stays in
  the working folder.
- `plugins/<plugin-id>/state.json` holds the data attached by one plugin
  to this run. The daemon creates it on first write and protects the
  entire run directory from direct plugin writes.

The registry, preferences and plugin approvals stay in
`~/.config/dotvibe/`. The daemon connection file stays in
`$XDG_RUNTIME_DIR/dotvibe/`. Run history survives daemon restarts
and removal of temporary runtime files.

**Copy check.** Pause Invoice export in Atlas with a test report. Copy
all of `.vibe/` to a new folder named Birch. Register Birch and verify
that it has the same definitions and no runs, conversation IDs or run
reports. Start a run in Birch, restart the daemon and check that each
project still lists only its own runs. Resume Invoice export in Atlas
with its original snapshot, sessions and report.

### Moving an existing project

When I move Atlas, I can explicitly reconnect its existing registration
to the new folder. Show both paths before updating the registry. Keep
the project ID and all run files in place. Matching names or identical
`.vibe/` contents never reconnect a project automatically. If the new
folder already belongs to another registration, keep both histories
separate and explain the conflict.

**Move check.** Move Atlas with a paused run, reconnect its registration
and check that the original snapshot and sessions are still available.
Resolve the project root at its new location. For an attached worktree,
verify the folder and branch before resuming. A missing worktree leaves
the run paused and its history readable.

## Supervisor commands

Use the dotvibe CLI from the registered folder. After attaching a
worktree, commands with a run ID also work there. Replace uppercase
arguments with the corresponding values. Built-in run commands print
JSON. Both `plugin` and `run plugin` print the plugin's text directly.
A rejected operation exits with a nonzero status.

| Command after `dotvibe run` | Result |
| --- | --- |
| `begin --revision HASH [--title NAME] [--provider TOOL --session ID]` | Start at entry. Use the hash from Start to detect changed inputs. For a direct start, omit the hash to accept the current files. |
| `list` | Show this project's runs, most recently updated first. |
| `show RUN` | Read progress, completed visits in chronological order, working folder, snapshot paths and sessions. |
| `attach RUN WORKTREE` | Share one existing Git worktree on a branch of this repository. |
| `resolve RUN STEP` | Return self, create or resume for the current step ID, the effective prompt and the frozen instruction path. |
| `bind RUN INSTANCE PROVIDER SESSION` | Record the exact provider ID for the current assignment or `primary`. Quote opaque IDs as one argument. Repeating the same binding is safe. |
| `advance RUN TRANSITION [NOTE]` | Record the selected exit after running its prompt. The exit must start at the current step. Reaching end completes the run. |
| `pause RUN [NOTE]` | Save the reason for stopping at this step. |
| `resume RUN` | Confirm continuation in the original conversation. |
| `plugin RUN ID-OR-ALIAS COMMAND [ARG...]` | Call an enabled plugin for this run, including after completion. |

Use `dotvibe reconnect PROJECT_ID` in a moved folder to preview the
registration change. The old folder must be unavailable. Check the
paths, then repeat with `--confirm`. Re-enable plugins locally.
