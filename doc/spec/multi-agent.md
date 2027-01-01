# dotvibe · Multi-agent workflows

I want one agent to implement a change and another
to review it independently. When the reviewer asks for a correction, the
implementer should remember the work already done.

**Multi-agent** is an optional [project plugin](plugins.md). dotvibe
prepares the assignments and instructions. I paste the **Start** prompt
into a supervisor that can create and resume its own subagents. The
supervisor runs one step at a time and decides which transition to take.

| Term | Meaning | Example |
| --- | --- | --- |
| Agent | A name, instructions, model and reasoning effort shared by its sessions | Developer |
| Session | A named conversation for one agent, created on first use in each run | Developer / Build |
| Supervisor | The agent whose main session directs the workflow | Coordinator / Main |

**Build** and **Review** share Developer's instructions and settings.
They have separate conversations. Returning to **Implement** resumes
**Build** with the reviewer's feedback.

```mermaid
flowchart TD
    I["Implement<br/>Developer / Build"] -->|Patch ready| R["Review<br/>Developer / Review"]
    R -->|Changes requested| I
    R -->|Approved| V["Validate<br/>Coordinator / Main"]
    V -->|Accepted| E([End])
```

## 1. Configure agents in a project tab

**Goal.** I can name and configure every agent, including the supervisor,
without leaving my project or losing work on the diagram.

dotvibe includes **Multi-agent** in its bundled catalog. It appears
unchecked in **Home → Plugins** without adding a source folder. Enable it
in **Atlas → Plugins**. Inside Atlas, **Agents** sits alongside
**Workflow** and [**Runs**](runs.md). Disabling Multi-agent hides
**Agents** and leaves **Runs** available. The top-level **Home** and
project tabs stay in place.
Switching between views or projects preserves each project's selection
and unsaved drafts.

Open **Agents** to see a list of project agents with the supervisor
identified by a **Supervisor** badge. Select an agent or choose **New
agent**. The same editor applies to every agent.

| Field | Behavior |
| --- | --- |
| **Name** | Set a unique, nonblank display name. Renaming preserves the agent's identity, instructions path and assignments. |
| **Model** | Choose a model grouped by provider or keep **Default**. Show the provider name even when the selector is closed. |
| **Reasoning effort** | Offer only the selected model's supported levels and **Default**. |
| **Instructions** | Edit the Markdown in the agent's actual `AGENT.md`. Show the project-relative path beside the editor. |

**Save agent** saves the name, model, effort and instructions independently
of **Save workflow**. All sessions of an agent inherit its configuration.
Show the affected sessions before saving a change. Keep display names,
models and reasoning effort in the plugin's project settings, separate
from the Markdown the user writes.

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

### Choose a provider's model

**Agents** reads dotvibe's [model catalog](plugins.md). Provider plugins
declare the models and levels. Only providers installed and enabled for
this project appear as choices. Save the provider plugin ID, model ID and
optional effort ID with the agent. All of its sessions share that choice.

- With no providers enabled, show one warning, **No provider enabled**,
  beside the **Model** label above the dropdown. Disable both selectors
  and keep their saved values or **Default** visible. I can still create
  agents and sessions. Choose **Plugins** in the project to manage providers.
- **Default** leaves the preference unset. With no model selected or no
  adjustable levels, disable the effort selector and explain why.
- When I choose another model, keep the current effort if the new model
  supports it. Otherwise switch the draft to **Default** and tell me.
- If a provider, model or level becomes unavailable, flag the saved
  choice and preserve it through unrelated edits. I can restore the
  provider or choose a replacement. A missing preference never blocks
  **Start → Copy**.

**Acceptance test.** Give Developer **Northstar / Deep** with **High**
effort. Switch to **Northstar / Swift** and verify that effort resets
to **Default** with an explanation. The available levels are **Low**
and **Medium**. Choose **Medium**, save, disable Northstar and edit the
instructions. Save and reopen the project. Verify that the unavailable
choice remains visible and the manual prompt still works. Re-enable
Northstar and check that Swift and Medium return. Choose a model with
no adjustable levels and check the disabled effort control.

**Empty catalog check.** Disable all providers. On an existing agent
and a new one, verify that the warning appears only above the model
dropdown. **Agents** has no provider management panel. Re-enable the
original provider and verify that the warning disappears. The existing
agent keeps its model and effort. The new agent shows **Default**.

## 2. Define sessions and assign them to steps

**Goal.** I can prepare several conversations for the same agent and
choose exactly which steps share context.

### In Agents

Select any agent, including the supervisor. Under **Sessions**, choose
**New session** and give it a name. Names must be unique within that
agent. Each row lists the steps using the session or shows **Unused**.
A session can exist before its first step. Renaming a session keeps all
its assignments.

The selected agent and its sessions share one panel with a tinted
background. Repeat the agent's name and icon beside **Sessions**.
The same marker appears in the agent list and next to the session on
each workflow card. The owner remains identifiable without color.

The supervisor starts with **Main**. Only this session directs the
workflow and evaluates transitions. Additional supervisor sessions
inherit the same instructions, model and reasoning effort. They run
as separate native subagents and perform only their assigned steps,
even when the shared instructions describe how to supervise a workflow.

### In Workflow

Each step has one **Agent session** selector grouped by agent. It lists the
sessions defined in **Agents**. Each card shows the agent name and
session name. New steps and existing single-agent workflows use the
supervisor's main session by default. To share context, choose the same
session for several steps. Reassigning a step affects only that step.

The inspector links back to the owning agent in **Agents**. Under
**Agent session**, **Reasoning effort** shows the agent's saved
preference as **Default (Medium)**, for example, or **Default** if the
agent has no saved level. Choose a supported level to override it for
this step only. This also works for the supervisor. Selecting **Default**
removes the override.

When the provider is disabled, the model is missing or its effort is
fixed, explain why there are no choices. Keep an existing override visible
as unavailable and allow clearing it. A changed assignment or model must
never silently discard a saved override.

**Acceptance test.** Assign two steps to Developer / Build with Medium
effort. Set only the review step to High. Save and reopen the workflow.
Check that the other step still inherits Medium and that Developer's
profile still says Medium. Switch to a model without High, verify the
warning and return the review step to **Default**.

### Saving and reusing sessions

Session edits update the workflow draft immediately. **Save workflow**
is available in both tabs and saves session definitions and assignments
together in `.vibe/skills.md`. The `instances` map holds the session definitions and
`step.instance` refers to a stable dotvibe session ID. The reserved ID
`primary` identifies the supervisor's main session even after a rename.

Each [workflow run](runs.md) has its own supervisor conversation.
The installed package declares the `agents` alias. Users and supervisors
can inspect assignments with `dotvibe plugin agents assignments`, followed
by optional step IDs. The command returns JSON with workflow instance IDs
and an `effortOverride` ID only for steps with an explicit choice.
Use `dotvibe run plugin RUN agents assignments` for the frozen workflow.
Use `resolve` to obtain the provider's conversation ID for the current step.

The run's `sessions.json` in the user's history maps instance IDs to
provider sessions. A new run starts fresh. Copying the entire `.vibe/`
folder carries session definitions and assignments. All runs and
provider session IDs stay with the original registration.

**Acceptance test.** Give Developer two sessions, **Build** and
**Review**. Add **Audit** to Coordinator. In **Workflow**, assign
**Implement** and **Test** to **Build**, assign **Review** to its own
session and leave **Validate** on **Main**. Verify that **Audit** is
available and unused. Rename **Build** to **Delivery**, save and reopen.
Both assigned steps must show the new name. Reassign only **Test** to
**Audit** and verify the usage lists in **Agents**.

**Ownership check.** Name a session **Audit** under each agent. Switch
between Coordinator and Developer. Check that the selected row, agent
editor and session list update together. Rename Developer and verify
that its new name appears beside **Sessions** and on its assigned
steps. At a narrow width, the session list still identifies its owner.
Switch to another assignment editor. Steps whose previous assignments
are inactive appear under **Main**. Reuse **Audit** for the same agent
in the active editor. Verify that only a second **Audit** in this
editor is rejected. Save and reopen to check the new session remains.

## 3. Run a review loop

**Goal.** A reviewer gets the work to check, and the original implementer
gets the feedback needed to fix it.

**Start → Copy** ignores the saved model and reasoning effort for every
agent, including the supervisor, and any step effort override.
Future AI provider integrations will determine how to apply the model
and effective effort for a step. These preferences stay out of the
dialog, copied prompt and delegation instructions. They never block a
manual start. The agent tool controls both choices during the run.
dotvibe creates no live conversation and launches no agent process.
For a tracked run, the supervisor first obtains the run ID, working
folder and snapshot paths. It reads its own instructions and the
workflow from that snapshot, then begins at `entry`.

1. For `primary`, run the step directly. For any other session, create a
   native subagent on first use. Resume that same conversation when a
   later step or a loop selects the same session ID.
2. Provide the owning agent's `AGENT.md`, the current step prompt,
   acceptance criteria and relevant artifacts or feedback.
   Keep unrelated conversation history private to its session.
3. Wait for the result, including evidence and blockers. The supervisor
   checks only the current step's exits. If exactly one condition holds,
   run that transition's prompt once and follow its target. Otherwise stop
   and explain the ambiguity. Finish at `end` and report in the configured
   dialogue language.

For example, the copied prompt can describe delegation briefly. The
snapshot supplies the step and transition text, including on a loop.

```text
Read step.instance in the run's snapshot of skills.md. Only primary directs the workflow.
Run primary steps yourself. Use one native subagent per other instance.
Keep the provider's session ID for each instance and use it to resume.
Developer / Build and Developer / Review use agents/developer/AGENT.md in the snapshot.
Give subagents only their assigned step and relevant evidence.
Wait for the result, then evaluate the exits yourself.
If you cannot honor an assignment, stop and explain why.
```

```mermaid
sequenceDiagram
    participant S as Coordinator / Main
    participant A as Developer / Build
    participant B as Developer / Review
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

**Copy check.** Copy the prompt. Change only the model and reasoning
effort of both Coordinator and Developer, save and reopen the project.
Verify that **Agents** retains the new settings and the copied text
remains identical. No model or effort selection is required at startup.

**Delegation check.** Paste the prompt into a supervisor with native
subagents. Ask the reviewer to request one missing test on the first
pass and approve once it passes. Verify two distinct conversations,
the same **Build** session before and after the correction, and the same
**Review** session on both visits. **Main** runs **Validate**. Repeat
with **Validate** assigned to Coordinator / Audit. Check that **Audit**
uses a separate conversation and returns its result to **Main**, which
alone selects the exit.

### Open the conversation for a run step

When I inspect a run, **Multi-agent** can show a command in **Current step**,
each visit in **Previous steps** and **Final step** to open the conversation
assigned to that step. Visits using the same session reopen the same chat.
Copy the command and use it in the run's working folder. If the provider
declares a supported desktop link, **Open chat** appears to the right of
the copy button. The browser opens it only on a user click. The session comes from
the frozen assignment and its binding in this run. A later change of
model or agent in the editor has no effect.

Show nothing when the session is unbound or the matching integration
is missing, disabled or unable to reopen conversations. Declaring models
alone is insufficient. Opening the chat leaves the workflow status
unchanged. **Resume** still addresses the supervisor.

**Acceptance test.** Bind separate supervisor and reviewer sessions.
Pause on the review step. Enable the matching test integration and
copy the command. Verify that it contains the exact reviewer ID.
Advance to a step handled by the supervisor and finish the run.
Check the reviewer command under the earlier visit and the supervisor
command under **Final step**.
Disable the integration and verify that the whole contribution disappears.

### Resume by provider session ID

The [`resolve` command](runs.md#supervisor-commands) looks up the current step's `instanceId`
(`step.instance`) within this project and run. Display names such as
**Developer** and **Build** never identify a live conversation.

- **self** — The supervisor handles `primary` directly.
- **create** — On first use, return the instance ID and the path to the
  frozen instructions.
  The supervisor creates the subagent, then uses `bind` to associate the
  instance with the tool and the exact session ID that tool returned.
- **resume** — Return the stored provider and `providerSessionId` for the
  supervisor to pass back to the same tool. Treat the ID as opaque.
  If a previously used session loses its ID or the tool cannot resume
  it, stop and report the failure. Never silently start over.

After a review requests changes, `resolve` could return this example
for **Implement**.

```json
{
  "action": "resume",
  "instanceId": "inst-42",
  "provider": "codex",
  "providerSessionId": "01948c24-f43b-7ede-9695-96b8e3f76841"
}
```

The provider here is the tool that created the conversation. The agent's
preferred model has no effect on this lookup. Keep the association only
for this run and out of `.vibe/skills.md`.

**Identity check.** Assign **Implement** and **Test** to the same instance.
Verify that both resolve to the exact same provider session ID after
binding, even if the session is renamed. **Review** uses a separate
instance of the same agent and gets its own ID. A new run starts with
**create** for **Implement**.

## Compatibility and failure cases

- **Existing workflow.** Opening a workflow preserves its assignments.
  With no delegated steps, **Start** keeps the standard prompt and other
  enabled plugins' contributions.
- **Unavailable plugin.** Follow the [common deactivation rules](plugins.md#a-disabled-plugin-contributes-nothing).
  The built-in default is the supervisor's main session. Identify the
  affected steps before **Start**. Hide the assignment controls and
  markers when no editor is active. The next workflow save removes
  inactive assignments and overrides. Preserve `agents.json` and `AGENT.md`.
- **Missing instructions.** Rename a referenced `AGENT.md` outside dotvibe.
  **Start** must identify the affected step and file. After restoring the
  file, retry without recreating the assignment. An unreferenced agent
  cannot block the workflow.
- **Failure behavior.** If the supervisor cannot create or
  resume a conversation, it pauses before taking an exit. It identifies
  the step, session and reason, then asks how to proceed. The copied
  prompt must make this explicit. dotvibe cannot inspect live sessions.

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

The installed package supplies the **Agents** tab, including its label
and icon, profile fields, model and effort choices from the project
catalog, session editor, step selector and card markers. Its handler
validates profile preferences, supplies delegation instructions and
chooses how to handle an assigned conversation on first use or return.
The host must be able to render the contributions of a local package
using this same API without knowing the name `multi-agent`.

The core owns project access, rendering of safe controls, file protection,
workflow validation, prompt assembly and run storage. It applies the
user's explicit edits to protected instructions, verifies the assigned
instance against the frozen step and keeps provider session IDs private.
The default workflow uses the supervisor when no assignment editor
is active. Document and test each new operation
in the [plugin API reference](../api/plugins.md).

**Boundary check.** With the bundled plugin disabled, enable a local
assignment plugin with a different ID, tab icon, field labels and profile
rule. Verify its controls, assignment, startup instructions and resolution
in Atlas. Verify that Birch keeps its built-in supervisor editor. Disabling
the local plugin must never redirect its assignments to a different
plugin or silently resume a different conversation.

Direct Codex and Claude launches, sharing a provider conversation across
runs and parallel steps within a run are outside this first version.
