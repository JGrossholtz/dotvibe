# dotvibe · Plugin specification

**Scope.** This document describes the first version of the plugin system.
I can install a plugin once and decide which projects may use it.
**Project notes** is a bundled example. The first planned integration,
multi-agent support, comes in a later milestone.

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
| Project settings | One configuration per project and plugin | `<project>/.vibe/plugins/<plugin-id>/` |
| Activation | Off by default for each project | Local approval, stored separately from shared project settings |

Installing a plugin grants it no access to other projects. The daemon
checks the project on each operation, including background events.
V1 uses one approval per plugin and project. It has no separate permission
prompts for individual capabilities such as file access or network access.

## 2. Manage plugins and open workflows

### Manage the installation on Home

On **Home**, a **Plugins** section appears below **General Configuration**.
**Project notes** appears here on first use with its checkbox clear.
It stays available after uninstall. Each checkbox reflects whether the
plugin is installed for this daemon.
Checking it installs the plugin. Unchecking it uninstalls the plugin for
all projects. Home shows no dependency warnings. Affected workflows
explain what they need when opened.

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

**Later milestone.** A public GitHub repository URL can offer the same
layout. Record the selected commit. Refreshing should show newer
revisions while the installed copy keeps working offline. Replacing it
requires an explicit user choice and fresh project approvals.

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

Disabling a plugin in one project removes its actions and stops its event
subscriptions there. Other projects keep their current state. The shared
installation remains available until the user unchecks it on **Home**.

**Acceptance test.** Enable a plugin in Atlas. Check that Birch receives
none of its actions. Enable it in Birch and verify that the installation
count stays at one. Give the projects different settings, restart the
daemon, then disable it in Atlas. Verify that Birch still works with its
own settings and Atlas sends no further events to the plugin.

**Clone check.** Copy Birch into a new folder, register it and decline
activation. Verify that the copy receives no plugin actions or events
while Birch continues to use the installed plugin.

### Open a workflow with a missing requirement

The workflow remains readable and editable. As soon as the page opens,
show an exclamation mark and a message naming each required plugin that
is missing or disabled. Explain its status and offer an action to enable
it. Keep **Start** disabled until all required plugins are available and
active in this project. A workflow with no such requirements is unaffected.

**Acceptance test.** Uncheck an installed plugin on **Home**. Open a
workflow that requires it and check the warning before clicking anything.
Edit a step, save and reopen the workflow. Enable the plugin from the
warning and verify that the warning disappears and **Start** works
again. Disable it for this project only and verify that the warning
returns while the installation on **Home** stays checked.

## 3. Seven extension points for V1

The core defines where plugins can contribute. It owns project access,
workflow validation and built-in actions. The examples below illustrate
what future plugins could do through each extension point.

| Extension point | Multi-agent example | Documentation example |
| --- | --- | --- |
| Views | Manage agents and sessions in the project's **Agents** tab | Browse project documents in a documentation view |
| Step properties | Choose a session that inherits its agent's settings | Select documents to read or produce |
| Actions | Start an agent or resume a session | Create, edit or search documents |
| Events | React when a step starts | Refresh the view after a document changes |
| Configuration | Set a name, model and reasoning effort for each agent | Set document folders and naming conventions |
| CLI commands | Let a supervisor manage project sessions | Let an agent find, read and update documents |
| Agent context | Include the assigned agent's instructions | Include relevant references and commands for reading them |

An action can run a task. An event tells a plugin that something has
happened. Receiving an event does not let the plugin veto an operation or
redirect the workflow. Contributions must preserve the built-in commands
and the ability to copy the supervisor prompt for a ready workflow.

**Deferred beyond V1.** New step types, complex interception of core
operations and fine-grained permission prompts are outside this scope.
The first milestone provides the extension points and a working example.
The multi-agent and documentation integrations come later.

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
separately (`view`, `action`, `command`, `event` and `context`). Explain
how to declare each contribution in `plugin.json`, including settings,
step fields and supported events. Internal helpers and routes reserved
for the browser or CLI are outside the public plugin API.

Include the following details in every entry.

- The signature, purpose, caller, timing and required project setup.
- Parameter and result types, required and optional fields, defaults
  and asynchronous behavior.
- Errors, limits and effects on project state and files, including
  which operations are read-only.
- The version that introduced the operation and any deprecation or
  replacement guidance.
- A minimal runnable example and its expected result.

Update the reference in the same change as the API. Check coverage
against the operations dotvibe exposes and run the examples with the
plugin contract tests.

Generating the reference is an optional development task. Users can
install and run dotvibe and read the committed reference without any
documentation tools. Neither `npm ci` nor `npm test` may fetch them.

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

**Acceptance test.** Enable a save observer in Atlas only. A successful
change to the supervisor instructions emits one `agent.saved`. A stale
revision, a change in Birch or a save after deactivation emits nothing
for that observer. Plugin authors can run this check without a browser.

## 4. Examples to test the design

### Multi-agent support · first planned integration

The [multi-agent specification](multi-agent.md) describes the first
workflow using the supervisor's native subagents.

In Atlas, I create **Build** and **Review** sessions for Developer.
Both share the agent's instructions, model and reasoning effort. I assign
each step to a session. **Review** receives the change and its acceptance
criteria in a separate conversation. If the reviewer requests corrections,
the supervisor resumes **Build**. In Birch, I can still copy the standard
supervisor prompt without enabling multi-agent support.

The [workflow run draft](runs.md) covers the next integration. The core
keeps progress and a frozen copy of the instructions. Multi-agent maps
instances to conversations. An optional Git plugin manages worktrees
and future provider plugins can launch and resume conversations.

### Attach data to a workflow run · proposed contract

An enabled plugin can opt in with `"runData": true` in `plugin.json`.
This proposal extends the existing handler for [workflow runs](runs.md).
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
| `result.runData` | Optional replacement for that object. Omit it to preserve the current data. |

Calls outside a run and plugins without `runData` keep the existing
request shape. Both reject `result.runData`. The existing `state` and
`settings` keep their project scope. Only actions, commands and events
with a run can update its data. A plugin's declared `view` can return
plain text for **Runs → Plugin data**. Views and prompt generation stay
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
new fields and errors in the plugin API reference when the contract ships.

### Model providers · planned catalog

I can add a provider plugin and see its models in **Agents** without
updating **Multi-agent**. Each provider declares its models and the
reasoning effort levels available for each model. dotvibe builds a
shared catalog from the installed manifests and exposes only providers
enabled in the current project. Listing choices works offline without
calling a plugin handler or contacting a provider.

The proposed optional `models` field extends `plugin.json` in a future
release. This excerpt uses a fictional provider.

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
implementation. These choices can be tested independently of future
multi-agent and documentation plugins.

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
