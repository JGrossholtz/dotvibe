# dotvibe · Plugin specification

**Draft for discussion.** A user can add a capability to one project
without changing how any other project works. The first milestone defines
the extension points and the rules for using them. Multi-agent support
will be the first plugin, in a later milestone.

## 1. Install once, enable per project

I work on two projects, Atlas and Birch. I want to use a plugin in Atlas.
Enabling it there installs it for my dotvibe daemon if needed. Birch stays
unchanged. If I later enable it in Birch, the daemon reuses the installation
and Birch gets its own settings.

```mermaid
flowchart TB
    D["My dotvibe daemon"] --> P["One installed plugin"]
    P -->|"Enabled in Atlas"| A["Atlas · plugin available"]
    P -.->|"Disabled in Birch"| B["Birch · no plugin access"]
    A --> S["Atlas settings in .vibe/plugins/"]
```

| What | Scope | Location |
| --- | --- | --- |
| Installed plugin | One copy for the current user's daemon | `~/.config/dotvibe/plugins/<plugin-id>/` |
| Project settings | One configuration per project and plugin | `<project>/.vibe/plugins/<plugin-id>/` |
| Activation | Off by default for each project | How to store local approval is still open |

Installing a plugin grants it no access to other projects. The daemon
checks the project on each operation, including background events. A user
can enable a plugin in just one project for its entire lifetime.

## 2. Enable and disable a plugin

**Proposed interaction.** In the current project, open **Plugins**, select
a plugin and review the capabilities it requests. Choose **Enable** to
activate it for this project. The user never needs a separate install step.

```mermaid
flowchart TD
    A["Enable for this project"] --> B{"Already installed?"}
    B -->|Yes| E["Load this project's settings"]
    B -->|No| C["Install for this user"]
    C -->|Success| E
    C -->|Failure| F["Stay disabled and show the error"]
    E -->|Ready| G["Active in this project"]
    E -->|Failure| F
    G -->|Disable| H["Stop access for this project"]
```

Disabling a plugin removes its actions and stops its event subscriptions
for this project. Other projects keep their current state. The proposed
default is to keep the installation and the project's settings for reuse.

**Acceptance test.** Enable a plugin in Atlas. Check that Birch receives
none of its actions. Enable it in Birch and verify that the installation
count stays at one. Give the projects different settings, restart the
daemon, then disable it in Atlas. Verify that Birch still works with its
own settings and Atlas sends no further events to the plugin.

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

- **Clones and copies.** Should opening a project with plugin settings
  prompt for activation? The proposal is to detect those settings and
  wait for local approval before installing or running anything.
- **Permissions.** Which capabilities need explicit approval? Where
  should the daemon keep grants and credentials outside shared files?
- **Compatibility.** What happens when two projects require different
  versions of a plugin, or a workflow references a disabled plugin?
- **Lifecycle.** How should users update or remove an installation?
  What happens to work already in progress when a plugin is disabled?
- **First milestone.** Which extension points should the first version
  support, and how should the core enforce their limits?
