# dotvibe · Multi-agent workflows

**Draft for review.** I want one agent to implement a change and another
to review it independently. When the reviewer asks for a correction, the
implementer should remember the work already done.

**Multi-agent** is an optional [project plugin](plugins.md). dotvibe
prepares the assignments and instructions. I paste the **Start** prompt
into a supervisor that can create and resume its own subagents. The
supervisor runs one step at a time and decides which transition to take.

| Term | Meaning | Example |
| --- | --- | --- |
| Agent | A name, instructions, model and reasoning effort shared by its sessions | Developer |
| Instance | A name for one conversation during a workflow run | `builder` or `reviewer` |
| Supervisor | The project agent that controls the workflow | `primary` |

Two instances of Developer read the same instructions and have separate
conversations. Assigning several steps to `builder` reuses its conversation.

```mermaid
flowchart TD
    I["Implement · builder"] -->|Patch ready| R["Review · reviewer"]
    R -->|Changes requested| I
    R -->|Approved| V["Validate · primary"]
    V -->|Accepted| E([End])
```

## 1. Configure agents in a project tab

**Goal.** I can name and configure every agent, including the supervisor,
without leaving my project or losing work on the diagram.

dotvibe includes **Multi-agent** in its bundled catalog. It appears
unchecked in **Home → Plugins** without adding a source folder. Enable it
in **Atlas → Plugins**. Inside Atlas, **Workflow** and **Agents** are
sibling tabs. The top-level **Home** and project tabs stay in place.
Switching between views or projects preserves each project's selection
and unsaved drafts.

Open **Agents** to see a list of project agents with the supervisor
identified by a **Supervisor** badge. Select an agent or choose **New
agent**. The same editor applies to every agent.

| Field | Behavior |
| --- | --- |
| **Name** | Set a unique, nonblank display name. Renaming preserves the agent's identity, instructions path and assignments. |
| **Model** | Type a model name or pick a suggestion. Leave it empty to use the tool's default. |
| **Reasoning effort** | Request a level such as **Low**, **Medium** or **High**. **Default** leaves the choice to the tool. |
| **Instructions** | Edit the Markdown in the agent's actual `AGENT.md`. Show the project-relative path beside the editor. |

**Save agent** saves the name, model, effort and instructions independently
of **Save workflow**. All sessions of an agent inherit its configuration.
Show the affected sessions before saving a change. The new settings apply
to the next run. Keep display names and model preferences in the plugin's
project settings, separate from the Markdown the user writes.

Agent files live in `.vibe/agents/<agent-id>/AGENT.md`. The supervisor
keeps the reserved ID `project` and its existing file. Its editor uses
dotvibe's protected supervisor save operation. The plugin gains no direct
write access to that file. Reject blank instructions and duplicate names.
If the file changed on disk, keep the external edit and the unsaved draft
and explain the conflict.

**Acceptance test.** Leave an unsaved step in Atlas. In **Agents**, name
the supervisor “Coordinator”, choose its model and effort and edit its
instructions. Save it, then create “Developer” with different settings.
Return to **Workflow** and verify that the draft survived. Save and reopen
Atlas. Check both profiles and the contents of the original supervisor
file. Edit Developer externally while its editor is open and verify the
conflict behavior. In Birch with the plugin disabled, **Agent** still
edits only Birch's supervisor.

## 2. Assign a conversation to each step

**Goal.** I can tell which steps share context before running the workflow.

New steps and steps from earlier versions default to **Project supervisor**.
In the step inspector, select an agent and choose an existing instance
of that agent or **New instance**. Give each new instance a unique
workflow name. The card shows the agent and instance. The inspector
lists the other steps using that instance.

The inspector shows the selected agent's model and effort as read-only
values. To use different settings for review alone, choose a session of
an agent with those settings.

**Save workflow** persists assignments in `.vibe/skills.md`. Each step's
`instance` refers to an entry in `instances`. Reserve `primary` for the
project supervisor. Moving or renaming a step keeps its assignment.
Reassigning one step leaves the other steps unchanged. Switching back
to **Project supervisor** clears that step's delegation. Transition
instructions stay with the supervisor.

The workflow stores reusable names. The supervisor maps those names to
live conversations for a single run. Starting a new run or copying
`.vibe/` to another project never reconnects a previous conversation.

**Acceptance test.** Assign **Implement** to `developer / builder` and
**Review** to `developer / reviewer`. Leave **Validate** with the
supervisor. Save and reopen. Assign **Review** to `builder` and check
that both cards show the shared instance. Switch it back to `reviewer`
and verify that **Implement** still uses `builder`.

## 3. Run a review loop

**Goal.** A reviewer gets the work to check, and the original implementer
gets the feedback needed to fix it.

**Start** shows the supervisor's requested model and reasoning effort
beside the prompt so I can select them in my agent tool before pasting.
Copying text cannot configure an already running supervisor. The prompt
includes the saved model and effort requests for the delegated agents.
dotvibe creates no live conversation and launches no agent process.
The supervisor reads its own instructions and the saved workflow, then
begins at `entry`.

1. For `primary`, run the step directly. For a delegated step, create the
   assigned subagent on first use and resume that same conversation on
   subsequent visits, including a return along a loop.
2. Provide the assigned `AGENT.md`, the current step prompt, acceptance
   criteria and relevant artifacts or feedback. Keep unrelated conversation
   history private to its instance.
3. Wait for the result, including evidence and blockers. The supervisor
   checks only the current step's exits. If exactly one condition holds,
   run that transition's prompt once and follow its target. Otherwise stop
   and explain the ambiguity. Finish at `end` and report in the configured
   dialogue language.

For example, the copied prompt can describe the assignments briefly.
The workflow file remains the source of the step and transition text.

```text
Read each step's instance from .vibe/skills.md. Run primary steps yourself.
Delegate Implement to builder and Review to reviewer.
Both use .vibe/agents/developer/AGENT.md in separate conversations.
Resume each instance on return. Send the step prompt and relevant evidence.
Wait for the result, then evaluate the exits yourself.
If you cannot honor an assignment, stop and explain why.
```

```mermaid
sequenceDiagram
    participant S as Supervisor
    participant A as builder
    participant B as reviewer
    S->>A: Create · implement the change
    A-->>S: Patch and test results
    S->>B: Create · review patch against criteria
    B-->>S: Changes requested · missing test
    S->>A: Resume · add the missing test
    A-->>S: Revised patch and test results
    S->>B: Resume · review the revision
    B-->>S: Approved
    S->>S: Validate and follow the selected exit
```

**Acceptance test.** Copy the prompt into a supervisor with native
subagents. Ask the reviewer to request one missing test on the first
pass and approve once it passes. Verify two distinct conversations,
the same `builder` before and after the correction, and the same
`reviewer` on both reviews. The supervisor alone runs **Validate**.
Check the copied prompt separately from the native session behavior.

## Compatibility and failure cases

- **Existing workflow.** Opening a workflow preserves its assignments.
  With no delegated steps, **Start** keeps the standard prompt and other
  enabled plugins' contributions. Any requested supervisor settings
  remain visible beside the prompt.
- **Unavailable plugin.** Disable **Multi-agent** or copy the project to
  Birch. Keep assignments readable and preserve them when saving unrelated
  edits. If a step still requires the plugin, show a warning near **Start**
  and require local activation or reassignment to the supervisor.
- **Missing instructions.** Rename a referenced `AGENT.md` outside dotvibe.
  **Start** must identify the affected step and file. After restoring the
  file, retry without recreating the assignment. An unreferenced agent
  cannot block the workflow.
- **Proposed failure behavior.** The supervisor pauses before taking an
  exit if it cannot apply the requested model or effort, create an
  instance or resume it.
  It identifies the step, instance and reason, then asks how to proceed.
  The copied prompt must make this explicit. dotvibe cannot inspect the
  supervisor's live conversations.

## Plugin boundaries

The [plugin source](../../plugins/multi-agent/readme.md) lives in
`plugins/multi-agent/` at the repository root. Ship its `plugin.json` and
`index.cjs` together in the npm package. The daemon uses the standard
[installation and activation rules](plugins.md) for bundled plugins.

**Distribution check.** Start from a checkout and then from an installed
npm tarball outside the checkout, using a fresh user profile each time.
Verify that **Home → Plugins** lists **Multi-agent** once, marked
**Bundled** and unchecked. Enable it in Atlas. Verify that Home now
shows it installed and Birch still has it disabled.

The plugin contributes agent editing, assignment controls and delegation
instructions. The core retains project access checks, file protection,
workflow validation and prompt assembly. Extend the public plugin contract
where necessary to support choosing instances and editing existing agent
files. Keep access within the enabled project and document and test each
new operation in the [plugin API reference](../api/plugins.md).

Direct Codex and Claude launches, persistent provider session IDs and
parallel execution are outside this first version.
