# dotvibe · Plugin specification

**Scope.** This document describes the first version of the plugin system.
I can install a plugin once and decide which projects may use it.
**Project notes** is a bundled example. **Multi-agent** is the first
bundled workflow integration.

## Rules for every extension

1. **Keep the project usable throughout the plugin lifecycle.** The host
   handles discovery, installation, approval, activation, deactivation,
   replacement, upgrades and missing packages. A plugin supplies domain
   rules and declarative contributions. No host behavior may depend on
   a package ID, catalog or bundled status. Protect drafts across editor
   changes and keep recorded runs readable without installed plugins.
2. **Make every host requirement part of the public contract.** The host
   explains required commands in the generated prompt. An optional
   callback cannot be the only source of a mandatory instruction. Describe
   each operation, its inputs, outputs, errors, limits and effects in
   [the developer reference](../api/plugins.md) with a runnable example.
3. **Prove portability with an independent plugin.** Exercise every new
   extension with a local package that differs from its motivating plugin.
   Use the real daemon and the relevant UI or CLI. Verify the approved
   project, a second project without approval and the disabled state.
   Include replacement and stale-input cases where the host stores data.

**Acceptance test.** Assemble the published Review kit in a clean project.
Assign a secondary session, start a run, bind a conversation, retry the
same step and resume the original conversation. Repeat using an editor
with no context callback. Verify that neither needs Multi-agent installed.
Change editors with unsaved instructions and confirm the project still
warns before discarding them.

## 1. Install once, enable per project

I work on two projects, Atlas and Birch. I want to use a plugin in Atlas.
Enabling it there installs it for my dotvibe daemon if needed. Birch stays
unchanged. If I later enable it in Birch, the daemon reuses the installation
and Birch gets its own settings.

```mermaid
flowchart TB
    D["Home · Plugins"] --> P["One version per user daemon"]
    P -->|"Enabled in Atlas"| A["Atlas · plugin available"]
    P -.->|"Disabled in Birch"| B["Birch · no plugin access"]
    A --> S["Atlas settings in .vibe/plugins/"]
```

| What | Scope | Location |
| --- | --- | --- |
| Installed plugin | One version shared by all projects on this daemon | `~/.config/dotvibe/plugins/<plugin-id>/` |
| User configuration | One set of values per plugin and source for this account | `~/.config/dotvibe/plugin-configuration/<plugin-id>.json` |
| Project settings | One configuration per project and plugin | `<project>/.vibe/plugins/<plugin-id>/` |
| Activation | Off by default for each project | Local approval, stored separately from shared project settings |

Installing a plugin grants it no access to other projects. The daemon
checks the project on each operation, including background events.
V1 uses one approval per plugin and project. It has no separate permission
prompts for individual capabilities such as file access or network access.

## 2. Manage plugins and open workflows

### What each checkbox controls

**Home → Plugins** appears below **General Configuration**. Its checkboxes
show what is **installed** for this user. **Atlas → Plugins** shows what
is **enabled** in Atlas. All boxes start unchecked, including those for
bundled plugins.

| Action | Installed copy | Project access |
| --- | --- | --- |
| Add or refresh a source | List available packages. Leave installed copies alone. | No change |
| Check in Home | Copy the selected package once. | No project gains access. |
| Check in Atlas | Reuse the installed copy. Install first if necessary. | Approve Atlas only. Load or initialize its settings. |
| Uncheck in Atlas | Keep the copy, even if Atlas was its last user. | Revoke access and clear the plugin's project settings in Atlas only. |
| Uncheck in Home | Remove the installed copy. Keep the source. | Revoke access in every project. Reinstalling requires fresh approval in each project. |
| Remove a source | Keep installed copies. Remove offers from that source. | No change |

All these actions preserve workflow files, instructions, plugin output
and run history. Home shows no dependency warnings. Affected
workflows explain what they need when opened.

### Change plugins during a run

Protect plugins used by a running workflow. This includes active step
fields, assigned capabilities and startup text. Refuse changes to
their `settings.json` or deactivation.
Profiles and workflow drafts can still be edited for future runs.
Refuse account configuration changes and uninstall in Home if any project
is running with that plugin. Name the project and run to pause. Allow
changes to unrelated plugins and other projects' settings.

**Acceptance test.** Begin two runs using the same plugin. Pause one
and restart the daemon. Verify that Home still refuses uninstall until
the second run pauses or finishes. Re-enable the original assignment
editor before resuming a delegated workflow. Keep its snapshot intact.

### Configure an installed plugin

When an installed plugin declares user fields, its entry under
**Home → Plugins** has a **Configuration** link. I can open its page,
edit the fields and choose **Save configuration**. Each plugin defines
its own labels, help text and input types. **Back to plugins** returns
to the list while keeping my open projects and workflow drafts intact.

The settings apply to every project where I enable this plugin.
Configuring it grants no access. Each project keeps its own settings
in `.vibe/`. Reinstalling from the same source restores my account
values. Another source using the same plugin ID starts independently.
If the new version changes a field type, Home flags incompatible values
and lets me correct them. Plugin handlers stay blocked until I save valid values.
Validate each plugin needed by a run before creating it or locking its
configuration, even when the editor has no startup callback.
These fields are for non-sensitive text and URLs. Credential storage
will need a separate design when an integration requires it.

**Acceptance test.** Install a plugin that declares a review label.
Change it in Home and enable the plugin in Atlas and Birch. Both
projects use the new label with their own review data. Disable it in
Birch, update the label and verify that only Atlas can use the plugin.
Check that copying `.vibe/` carries no account values.

### What installation copies

For example, adding `/team/plugins` makes `/team/plugins/review/plugin.json`
discoverable. Installing **Review** copies `plugin.json` and `index.cjs`
from the selected `review/` folder into `~/.config/dotvibe/plugins/review/`.
The daemon records the origin in `source.txt` alongside the copy. Bundled
packages follow exactly the same process.

The daemon runs the installed handler. Editing the source, losing access
to it or refreshing the catalog cannot change the installed code. To
replace a package in V1, uninstall it, install the desired version and
enable it again in each intended project.

Enabling **Review** records a local approval for the registered project
and uses `.vibe/plugins/review/settings.json` in that project. The project
contains portable settings and data. Copying `.vibe/` transfers neither
executable plugin code nor the local approval.

### Find plugins in local folders

In **Home → Plugins → Sources**, I can add, refresh and remove folders
for my account. A project cannot register a source. Each direct subfolder
with a `plugin.json` offers one plugin. Home shows its name, version and
origin. Discovery reads manifests without running handlers or granting
access.

```mermaid
flowchart LR
    L["Local folders"] --> C["Home · Catalog"]
    G["GitHub · later"] -.-> C
    B["Bundled examples"] --> C
    C -->|Install| I["One installed copy"]
    I -->|Approve| A["Atlas · enabled"]
    I -.-> D["Birch · disabled"]
```

If two sources offer the same ID, I must choose an origin before
installation. Refreshing or removing a source leaves installed copies
and project data intact. An inaccessible folder shows its own error.

**Acceptance test.** Add a folder containing two plugins. Enable one
in Atlas. Edit the source and refresh, then remove the folder from
Sources. The installed version still works in Atlas. Birch has no
access. The other offer disappears. Reopen Home after restarting the
daemon to verify that the source list persists.

**Later milestone.** V1 accepts local folders only. A future source may
use a public GitHub repository URL with the same layout. Installing will
copy the selected package at a specific commit and record its origin and
commit ID. The same checkbox rules will apply. A refresh may show a new
revision. The installed copy must keep working offline until the user
explicitly replaces it.

### Enable a plugin in one project

I can enable a plugin directly in a project. If needed, dotvibe installs
it automatically and updates the checkbox on **Home**. If the plugin is
already installed, the project uses the existing version.

When I open a cloned or copied project, dotvibe detects its plugin settings
and asks for local approval before installing or activating each plugin.
This applies even if another project already uses the plugin. Declining
leaves the plugin inactive in the new project.

```mermaid
flowchart TD
    C1["Open a clone with plugin settings"] --> Q{"Approve locally?"}
    Q -->|No| N["Leave disabled in this project"]
    Q -->|Yes| B{"Already installed?"}
    A["Enable in this project"] --> B
    B -->|Yes| E["Load this project's settings"]
    B -->|No| C["Install for this user"]
    C -->|Success| E
    C -->|Failure| F["Stay disabled and show the error"]
    E -->|Ready| G["Active in this project"]
    E -->|Failure| F
    G -->|Disable here| H["Stop access for this project"]
```

### A disabled plugin contributes nothing

**Rule.** After deactivation, the project behaves as if that plugin had
never been enabled. Compare the same workflow with the same other plugins
active. This applies to every package, bundled or external. The host
computes the result from active contributions only. It must work even
when the disabled package and its source are gone.

| Area | Expected behavior after deactivation |
| --- | --- |
| Interface | Remove its tabs, controls, choices, badges, notifications and run panels. Restore the built-in view when the selected tab disappears. |
| Execution | Stop invoking the plugin. Remove its CLI commands and aliases, unsubscribe from events and discard outstanding results and writes from its old approval. |
| Workflow | Ignore its fields, instructions and validation rules. Restore the host default for any selection it supplied. Other plugins receive only effective inputs. Names, usage counts and choices reflect only the active contributions. |
| Start | Allow the same starts as a project without that plugin. No fallback handler, migration or reactivation is required. |
| Other plugins and projects | Preserve their contributions, settings, approvals and data. A plugin ID only identifies the owner of data. It never selects a host behavior. |

**Storage.** A project deactivation deletes only
`.vibe/plugins/<id>/settings.json`. Tell the user before clearing settings.
Keep user configuration, authored content, plugin state, generated files,
recorded runs and snapshots. Declining a copied project's activation request
and uninstalling in Home both leave project files intact. A stale **Not now**
action cannot revoke an approval or erase settings saved in another window.
Re-enabling a plugin restores access to preserved data and initializes
empty project settings when needed.

**Workflow saves.** Store extension values under their owner, for example
`step.plugins[pluginId]`. Opening the project, disabling a plugin and
starting a run must leave `skills.md` unchanged. Warn before **Start**
and **Save workflow** when the saved definition contains inactive data.
Identify its owner and affected steps. Offer activation when available.
The warning belongs to the host. It must never require the missing code.
The next explicit workflow save removes only inactive contributions.
Re-enabling before that save restores the values. If an upgrade drops
one capability, keep the others.

**Concurrent edits.** Protect unsaved work before closing an editor.
If another window changes which data would be removed, preserve the
draft, refresh the warning and wait for an explicit save. Never report
success for edits made after a save began. If the active packages used
to prepare **Start** differ from those shown in the editor, refresh
the contributions and warnings. This includes changes to a local manifest
that keep the same version number. Let the user review the changes before
requesting a new prompt.

**Existing runs.** Apply the [running plugin lock](#change-plugins-during-a-run)
before accepting a deactivation. Past runs remain readable. A paused run
keeps its frozen workflow. If resumption needs an unavailable capability,
explain what to restore before resuming. Never rewrite a run to use
another plugin.

**Acceptance test.** Use two unrelated local plugins and two projects.
Have one plugin contribute a text field, a marker, a command and startup
instructions. Enable both plugins in Atlas and Birch.

1. Disable the first plugin only in Atlas. Compare its editor, commands,
   events and new run with a project that never enabled the first plugin.
   Verify the second plugin and Birch are unaffected.
2. Remove the first plugin's source. Verify opening Atlas and starting a
   run still work. Check that the workflow file is byte-for-byte unchanged.
3. Re-enable it before saving. Verify the original field returns. Disable
   it again, save the workflow and reopen. Only its workflow data is gone.
4. Repeat the change from another window while editing that field. Verify
   the draft is recoverable and a stale save cannot silently clear it.
5. Copy Birch to another folder and decline activation. Verify that neither
   plugin runs and no project file changes.

## 3. Seven extension points for V1

### What belongs to a plugin

A bundled plugin uses the same public contract as a plugin from a local
folder. Its package supplies the tab title and icon, controls and labels,
domain rules and prompt contributions. The core provides reusable
renderers, routes and protected operations. It must never select behavior
by a plugin's ID, origin or bundled status. The browser renders validated
data and never executes plugin HTML or JavaScript.

**Acceptance test.** Install a local plugin under a different ID with its
own tab title, icon and controls. Verify that only the approved project
shows them. Change the source and verify the installed UI is unchanged.
Reinstall and approve it to see the new version without rebuilding dotvibe.
Disable it and verify that the tab and active controls disappear, saved
data stays readable and built-in views still work.

### Available contributions

The core defines where plugins can contribute. It owns project access,
workflow validation and built-in actions. The examples below illustrate
what future plugins could do through each extension point.

| Extension point | Multi-agent example | Documentation example |
| --- | --- | --- |
| Views | Manage agents and sessions in the project's **Agents** tab | Browse project documents in a documentation view |
| Step properties | Choose an agent session and optionally override its reasoning effort | Select documents to read or produce |
| Actions | Start an agent or resume a session | Create, edit or search documents |
| Events | React when a step starts | Refresh the view after a document changes |
| Configuration | Set a name, model and reasoning effort for each agent | Set user defaults in Home and project folders in the project |
| CLI commands | Let a supervisor manage project sessions | Let an agent find, read and update documents |
| Agent context | Include the assigned agent's instructions | Include relevant references and commands for reading them |

An action can run a task. An event tells a plugin that something has
happened. Receiving an event does not let the plugin veto an operation or
redirect the workflow. Contributions must preserve the built-in commands
and the ability to copy the supervisor prompt for a ready workflow.

**Deferred beyond V1.** New step types, complex interception of core
operations and fine-grained permission prompts are outside this scope.
The documentation integration remains a design example.

### Add a visual marker and instructions to a step

An enabled plugin can associate a badge, an icon and additional instructions
with a step field. A nonblank field activates its contribution on that
step. Clearing the field removes it. Show the badge on the card and the
added instructions beside the field. Contributions use plain text and
leave the user's editable prompt intact.

The plugin can choose the text color of its badge and the corresponding
instruction preview in the step inspector. Assignment plugins can also
color the owner marker and link, with a separate color for the supervisor.
Keep the labels and icons legible without relying on color. Omitted colors
use dotvibe's existing defaults.

A plugin can place an icon above a step, alongside the run numbers.
Hovering reveals the plugin name and badge text. Activating the icon
opens the step inspector. Other badges stay on the card. Editing the
field updates its icon even while the draft hides run positions.

For **Start → Copy**, identify the affected step by its stable ID. A
tracked run includes each addition once in its frozen step prompt. Keep
the original workflow separately for inspection. Editing the field or
removing a plugin later cannot change the run's instructions.

**Acceptance test.** Create two steps with the same title. Give only the
first a Project notes reference. Verify that only its card shows the
reference and only its prompt includes the instruction. Begin a run,
change the field and verify the first run still uses the original value.

### Step notification zones

Notifications let me check progress or see a warning while I work in
**Workflow**. They supplement the main view. The [Runs tab](runs.md#3-find-and-resume-a-run)
remains available for the full history, details and resume actions.

The core and each enabled plugin have separate zones above each step.
The core can use its zone for a configuration warning or a
[run number](runs.md#locate-a-run-on-the-workflow). A notification
can appear before any run starts.

Each plugin chooses when to show a notification and supplies its label,
shape, icon, colors and optional short text. It can show several items
in the same zone. Empty zones take no space. The core controls layout,
accessibility and navigation. Each plugin controls only its own zone.

An icon can stand alone or sit inside a shape such as a triangle.
Select a notification to inspect the step or open a run on that step.

**Acceptance test.** Show a plugin warning on a step before starting
a run. Start a run on that step and enable a second plugin that shows
a check inside a triangle. Verify that all three groups are distinct.
Disable either plugin and check that the run number and the other
plugin still work. Reject a link to a run from another project or
workflow revision.

### Call commands as a user or an agent

From a registered project, `dotvibe plugin` lists the enabled plugins'
commands and descriptions. `dotvibe plugin <id-or-alias>` narrows the
list. Neither operation runs a handler.

Run `dotvibe plugin <id-or-alias> <command> [arg...]`. Users and agents
share the same command, output and project checks. Each argument reaches
the handler separately, including empty strings and values with spaces.
The stable plugin ID always works. A plugin may declare a shorter alias.
An exact plugin ID takes priority. An ambiguous alias requires an explicit
ID. Unknown commands and disabled plugins fail without running code.
The same rules apply to `dotvibe run plugin RUN ID-OR-ALIAS COMMAND [ARG...]`.

**Acceptance test.** Enable a plugin with alias `docs` in Atlas only.
Run `dotvibe plugin docs search "release plan" "" --draft` and verify
that the handler receives three arguments. Repeat with the package ID.
In Birch the command must fail. Enable a second plugin with the same
alias in Atlas. The alias must fail and each package ID must still work.

### Create project folders and write files

An enabled plugin can ask the daemon to create subfolders and write
text files under the current project's `.vibe/`. Actions, CLI commands
and event handlers can request writes. Views and prompt generation stay
read-only. The daemon checks project approval again before applying work.

The default is to create a file. To update one, the plugin must supply
the exact previous content. A mismatch or missing original causes a
conflict and preserves the user's edits. The workflow, the project
supervisor and the settings and state managed by dotvibe are protected.
Paths cannot escape the project, follow symbolic links or affect another
plugin's directory.

**Acceptance test.** Create `.vibe/agents/reviewer/AGENT.md` and an empty
subfolder in Atlas. Update the instructions with the correct previous
text. Edit them manually and retry the old update. Verify that it fails
and preserves the edit. The same action in Birch must fail while the
plugin is disabled there.

### Document the public plugin API

A plugin author must be able to build and test a plugin without reading
the daemon source. Link the English API reference for each dotvibe release
from its README and [plugin guide](../arch/plugins.md).

Give every public function and callback its own reference entry. In V1
the daemon calls one exported handler. Document each request type
separately, including `view`, `action`, `command`, `event`, `context`,
`notifications`, `currentStep`, `stepHistory` and the assignment operations `editor`,
`profile` and `resolve`. Explain
how to declare each contribution in `plugin.json`, including settings,
step fields and supported events. Internal helpers and routes reserved
for the browser or CLI are outside the public plugin API.

Include the following details in every entry.

- The signature, purpose, caller, timing and required project setup.
- Parameter and result types, required and optional fields, defaults
  and asynchronous behavior.
- Errors, limits and effects on project state and files, including
  which operations are read-only.
- The version that introduced the operation, or **Unreleased** before
  publication, and any deprecation or replacement guidance.
- A minimal runnable example and its expected result.

Update the reference in the same change as the API. Check coverage
against the operations dotvibe exposes and run the examples with the
plugin contract tests.

Generating the reference is an optional development task. Users can
install and run dotvibe and read the committed reference without any
documentation tools. Neither `npm ci` nor `npm test` may fetch them.
Keep developer documentation and test fixtures outside the installed
package. Distributed README files link to the repository copies.

**Acceptance test.** Follow the action example to create
`.vibe/agents/reviewer/AGENT.md` and verify that an update with stale
`previous` text preserves a manual edit. Remove the documentation for
`action` from the source while keeping the operation available. After
regeneration, the coverage check must fail and identify `action` by name.

### Verify the plugin contract

Keep **Project notes** as the bundled example. Run small test plugins
in isolated profiles outside the shipped catalog. Use unit tests for
source resolution, path rules and validation. Test daemon routes through
the browser or CLI, including invalid requests and project isolation.
Provide reusable checks for the seven extension points. A plugin only
receives declared operations. Testing a route grants no access to it.
For each new extension point, specify the behavior without a contribution,
the data owned by the extension and how a test verifies that deactivation
restores that behavior. A bundled package cannot supply the default.

**Acceptance test.** Enable a save observer in Atlas only. A successful
change to the supervisor instructions emits one `agent.saved`. A stale
revision, a change in Birch or a save after deactivation emits nothing
for that observer. Plugin authors can run this check without a browser.

## 4. Examples to test the design

### Multi-agent support

The [multi-agent specification](multi-agent.md) describes the first
workflow using the supervisor's native subagents.

In Atlas, I create **Build** and **Review** sessions for Developer.
Both share the agent's instructions, model and default reasoning effort.
I can override the effort on one step without changing the others.
**Review** receives the change and its acceptance criteria in a
separate conversation. If the reviewer requests corrections,
the supervisor resumes **Build**. In Birch, I can still copy the standard
supervisor prompt without enabling multi-agent support.

The [workflow run specification](runs.md) covers progress and frozen
instructions. The supervisor uses dotvibe to bind each instance to its
conversation. The core tracks an existing Git worktree. Future plugins
could create worktrees or launch provider conversations.

### Add information to run steps

I can see a plugin's information directly under the progress note of a
running or paused run. For instance, a review plugin can display the
checks requested for the current step. Show the source of each message.
An empty result adds no heading or space.

Plugins can also add information to individual visits in **Previous steps**
and **Final step**. Keep the results of separate attempts distinct. A
plugin can show the first failure and the successful retry together,
even when both visits used the same workflow step. A plugin that only
supports **Current step** keeps its existing behavior. Never replay a
current message on older visits or substitute a whole-run report.

**Acceptance test.** Enable a review plugin and run a workflow with a
review focus. Change the focus in the editor and start a second run.
Open each run and verify that **Current step** shows its original focus.
Disable the plugin and check that the supervisor's note remains visible.
Record a different result on each of two visits to Test. Confirm the
results appear beside the matching exits, including the final exit.

### Attach data to a workflow run

An enabled plugin can opt in with `"runData": true` in `plugin.json`.
The [handler](../api/plugins.md) receives data for one [workflow run](runs.md).
The plugin defines its own JSON fields. A test plugin can store results
and a documentation plugin can store document IDs and revisions.

The caller selects a run explicitly in the project UI or CLI. For a run
event, the daemon uses the run that produced it. Never guess from the
latest run or the working folder. The daemon verifies that the run
belongs to the current project and the plugin is still enabled there.

| Field | Meaning |
| --- | --- |
| `request.run.id` | Stable ID of the selected run. |
| `request.run.data` | This plugin's JSON object in this run. Initially `{}`. |
| `request.visit` | Number of the current or final recorded visit. Use it to index results across retries. |
| `result.runData` | Optional replacement for that object. Omit it to preserve the current data. |

Calls outside a run and plugins without `runData` omit `request.run`
and reject `result.runData`. The existing `state` and
`settings` keep their project scope. Only actions, commands and events
with a run can update its data. A plugin's declared `view` can return
plain text for **Runs → Run reports**. Views and prompt generation stay
read-only. Saving data never automatically adds it to an agent prompt.

For example, a **Test results** command can attach a report while
keeping other fields. This example uses a sample report for run 42.

```js
function command({ run }) {
  return {
    runData: {
      ...run.data,
      report: { id: 'TEST-42', passed: 24, failed: 0 }
    }
  }
}
```

The daemon selects the destination from the registered project, run ID
and calling plugin ID. It alone writes `plugins/<plugin-id>/state.json`
under the [run directory in user history](runs.md). Project-wide state
stays in `.vibe/plugins/<plugin-id>/state.json`. The `files` and
`directories` fields remain limited to the project's `.vibe/` folder.
Recheck approval and the original data before saving. A stale write
returns a conflict and leaves the newer data intact. Keep credentials,
conversation history and provider session IDs out of run data.

**Contract check.** Give two plugins a field called `report` in the
same run. Each reads only its own value. Verify isolation across runs
and projects. Reject writes without a run or declaration, from a view,
after deactivation, or through a direct path. Submit two updates based
on the same original data. Only the first should succeed. Cover the
fields and errors in the plugin API reference.

### Attach files and folders to a run (planned)

A plugin should be able to keep a report and its supporting files with
the [selected run](runs.md#user-history). For example, **Test results**
could create `reports/unit/` and save `reports/unit/summary.md`. This is
a proposed extension to `runData`. The current API supports JSON run data.

An approved plugin with `runData: true` could return `runDirectories`
and `runFiles` from an action, command or event scoped to one run.
Use relative paths and the same creation and update rules as project
files. Create missing parents. Require the exact previous content before
replacing a file. Keep `directories` and `files` scoped to the project.

The daemon resolves every path under
`<run-directory>/plugins/<plugin-id>/files/`. Recheck approval before
writing. Reject absolute paths, traversal, links, calls without a run
and writes from read-only operations. Keep `run.json`, `sessions.json`,
the workflow snapshot, plugin state and other plugins' folders protected.
Attaching files must leave the run's progress and frozen inputs unchanged.

**Acceptance test.** Save different reports at the same relative path
in two runs. Add an empty folder and a final report after completion.
Verify that each run retains its own files across restart and plugin
reactivation. Try a stale update and an escape into the snapshot. Verify
that both fail without changing existing files. Document the accepted
fields, examples and errors in the API reference when implemented.

### Model providers

I can add a provider plugin and see its models in **Agents** without
updating **Multi-agent**. Each provider declares its models and the
reasoning effort levels available for each model. dotvibe builds a
shared catalog from the installed manifests and exposes only providers
enabled in the current project. Listing choices works offline without
calling a plugin handler or contacting a provider.

Declare the optional `models` field in `plugin.json`. This excerpt
uses a fictional provider.

```json
{
  "name": "Northstar",
  "version": "1.0.0",
  "models": {
    "swift": {
      "name": "Swift",
      "reasoningEfforts": { "low": "Low", "medium": "Medium" }
    },
    "deep": {
      "name": "Deep",
      "reasoningEfforts": { "medium": "Medium", "high": "High" }
    }
  }
}
```

The plugin ID identifies the provider. Model IDs are unique within a
provider and effort IDs within a model. Keep these IDs stable across
display name changes. An empty effort map means the model has no
adjustable reasoning effort. **Default** means no preference and is
always supplied by dotvibe.

**Catalog check.** Enable Northstar in Atlas and Birch. Enable a second
provider with its own `swift` model and different levels only in Atlas.
Check both Swift entries in Atlas and only Northstar's in Birch. Disable
Northstar in Atlas and verify that Birch retains its full selection.
An agent preference alone never makes a provider a required workflow
plugin for **Start → Copy**.

### Documentation · from a step to a browsable document

In Atlas, I select the export specification as an input to **Implementation**
and a test report as its expected output. The plugin adds the reference
and the relevant commands to the agent's context for that step. The agent
can now read the specification and publish its report. I can open the same
report in dotvibe without asking the agent where it was saved.

```mermaid
sequenceDiagram
    participant UI as Atlas project
    participant Plugin as Documentation plugin
    participant Agent as Assigned agent
    UI->>Plugin: Select input and output for the step
    Plugin-->>Agent: Supply document references and CLI commands
    Agent->>Plugin: Read the export specification via CLI
    Plugin-->>Agent: Return the specification
    Agent->>Plugin: Save the test report via CLI
    Plugin-->>UI: Refresh the documentation view
    UI->>Plugin: Open the report
    Plugin-->>UI: Display the saved content
```

**Acceptance test.** Configure different documentation folders in Atlas
and Birch. Run the Atlas step and verify that the agent receives the
Atlas reference. Save the report through the plugin's CLI and check that
the Atlas view shows its contents. Birch must remain unchanged.

### Remote access · longer-term example

I want to follow Atlas from a mobile app through an external server. I
enable remote access only in Atlas. A shared connection to the server
must never make Birch visible, even if the app asks for it directly.

```mermaid
sequenceDiagram
    participant App as Mobile app
    participant Relay as External server
    participant Plugin as Remote access plugin
    participant Core as dotvibe daemon
    App->>Relay: List accessible projects
    Relay->>Plugin: Request project list
    Plugin->>Core: List projects enabled for this plugin
    Core-->>Plugin: Atlas only
    Plugin-->>Relay: Atlas only
    Relay-->>App: Atlas only
    App->>Relay: Request a disabled project by ID
    Relay->>Plugin: Forward request
    Plugin->>Core: Request project data
    Core-->>Plugin: Access denied
    Plugin-->>Relay: No project data
    Relay-->>App: Unavailable
```

**Acceptance test.** Disable remote access in Atlas while the app is
connected. Verify that the app receives no further project events and
cannot retrieve new data using a previously saved project ID.

## 5. Implementation defaults to validate

The [local plugin guide](../arch/plugins.md) describes the first
implementation. These choices can be tested independently of any
particular workflow integration.

- **API reference.** Generate Markdown from JSDoc comments on the public
  contract. Use `@callback` for the handler and `@typedef` for shared
  types. Keep walkthroughs in the plugin guide.
- **Documentation tools.** Run a pinned version of `jsdoc-to-markdown`
  via `npm exec` only when explicitly generating or checking the reference.
  Keep JSDoc and the generator out of dotvibe's dependency lists and
  lockfile. Verify that regeneration leaves the committed Markdown and
  package files unchanged.
- **Local data.** Approvals live in the user's configuration directory.
  Reinstalling a package requires fresh approval in each project. There
  is no credential store. Keep secrets out of shared plugin files.
- **Updates.** To update a trusted local package,
  replace its local source, uninstall the old version and install the new
  one. Automatic version selection remains open for a later release.
- **Work in progress.** Disabling or uninstalling a plugin invalidates
  pending results. An action can finish within its time limit, but the
  daemon discards its output and any changes it returned.
