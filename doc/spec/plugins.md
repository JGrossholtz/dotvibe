# dotvibe · Plugin specification

**Scope.** This document describes the first version of the plugin system.
I can install a plugin once and decide which projects may use it.
Multi-agent support will be the first plugin, in a later milestone.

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
Each checkbox reflects whether the plugin is installed for this daemon.
Checking it installs the plugin. Unchecking it uninstalls the plugin for
all projects. Home shows no dependency warnings. Affected workflows
explain what they need when opened.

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

## 3. What can a plugin change?

The core defines where a plugin can contribute and which operations it
may perform. A plugin declares the capabilities it needs. The core retains
control of project access, workflow integrity and the built-in actions.

The following are candidate extension points. The first milestone need
only implement the ones required to demonstrate the model.

| Area | Possible contribution | Boundary enforced by the core |
| --- | --- | --- |
| Interface | Add a panel, a field or an action beside **Start** | Keep the built-in **Copy** action available |
| Workflows | Add a step type, exit check or agent assignment | Validate step references and transition targets |
| Events | Observe a step finishing or a project opening | Deliver events only for enabled projects |
| Checks | Hold a transition when tests fail | Show the reason and keep the current step active |
| Execution | Launch an agent or run a command | Check the allowed action and working folder |
| Data and settings | Define plugin-specific objects such as tickets | Keep each project's data separate |
| CLI | Add a project command | Preserve existing commands and resolve the target project |
| External services | Relay a project event to an app | Check project access and allowed operations in both directions |

## 4. Two examples to test the design

### Multi-agent support · first plugin

In Atlas, I assign implementation to instance A and review to instance B.
Both can use the same agent definition. B receives the change and its
acceptance criteria in a separate session. If B requests corrections,
A resumes its original session. In Birch, I can still copy the standard
supervisor prompt without installing an agent provider.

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

## 5. Decisions still open

- **Local data.** Where should the daemon store local approvals and
  credentials? What should happen to approvals after reinstallation?
- **Updates.** How should a user update the shared version when a project
  requires an incompatible version?
- **Work in progress.** What should happen to a running action when its
  plugin is disabled or uninstalled?
- **First milestone.** Which extension points should the first version
  support, and how should the core enforce their limits?
