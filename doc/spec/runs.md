# dotvibe · Workflow runs

**Draft for review.** I can pause a change, work on another branch,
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
inputs changed since the prompt was prepared, ask for a fresh prompt.
A missing input prevents the run from starting. Never publish a partial
snapshot.

```mermaid
flowchart TD
    P["Atlas · saved workflow and instructions"] -->|Begin run| R["Run 42 · Invoice export"]
    R --> S["Frozen workflow and agent instructions"]
    R --> W["Shared working folder"]
    R --> M["Coordinator / Main"]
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
work. The registered project still owns the run and its snapshot.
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

Open **Runs** beside **Workflow** in a project. With Multi-agent enabled,
the tabs are **Workflow**, **Agents** and **Runs**. The list belongs to
this project and shows the most recently updated runs first. With no
runs, explain how to start one from **Workflow**.

Each row shows the title, status, last reported step and update time.
Select it to see the run ID, supervisor and other sessions, working
folder, branch if present and latest progress note. **View snapshot**
opens the original workflow and agent instructions read-only. Switching
tabs preserves the selected run and any unsaved editor changes.

| Status | What I can do |
| --- | --- |
| Running | See the last progress reported by the supervisor. |
| Paused | Read why the run stopped and choose **Resume** when ready. |
| Completed | Inspect the final result and snapshot. |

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

## Proposed file layout

The following paths are relative to the registered project. Run IDs
are stable even when two runs have the same title.

```text
.vibe/
  skills.md
  agents/
    project/AGENT.md
    developer/AGENT.md
  runs/
    <run-id>/
      run.json
      snapshot/
        skills.md
        agents/
          project/AGENT.md
          developer/AGENT.md
```

- `run.json` holds the project and run IDs, title, status, last reported
  step, progress note, timestamps, workflow revision, working folder and
  optional branch.
- `snapshot/` is read-only for the lifetime of the run. Resolve all
  workflow and agent paths against this directory, even inside a
  worktree. The source code stays in the working folder. The daemon
  protects the run directory from direct plugin writes.
- Keep `.vibe/runs/` out of Git. A copied project gets a new registration
  and ignores records belonging to another project. Copy only definitions
  when sharing a workflow.
- **User sessions.** Store the user's provider bindings in
  `~/.config/dotvibe/sessions.json`, keyed by project, run and instance ID.
  Keep provider session IDs out of project files and never copy
  conversation history or credentials. Paused runs survive daemon
  restarts. The runtime directory holds only temporary daemon data.

**Copy check.** Copy Atlas's `.vibe/` into Birch and register it.
Check that Birch can use the definitions and cannot list or resume
Atlas's runs. Verify that neither the snapshot nor `run.json` contains
a provider session ID.
