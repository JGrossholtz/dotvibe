# dotvibe · Plugin architecture

The [plugin specification](../spec/plugins.md) separates installation for
one user's daemon from activation in one registered project. The first
version uses a local catalog of trusted packages. It needs no registry,
account, network download or plugin-specific build step.

## Install a package once

The daemon lists bundled examples, local packages and installed snapshots.
The bundled [Project notes](../../src/catalog/notes/) example appears
unchecked in Home on a fresh install. Listing it creates no project
files and grants no access. Each installed snapshot takes precedence
over its source. For new installations a user catalog entry with the
same ID takes precedence over the bundled source. The manifest and
handler always come from the same directory. An isolated daemon uses
its own `DOTVIBE_HOME` in place of `~/.config/dotvibe`.

| Path relative to the user configuration directory | Purpose |
| --- | --- |
| `catalog/<id>/plugin.json` and `index.cjs` | Trusted local package source |
| `plugins/<id>/plugin.json` and `index.cjs` | Installed snapshot shared by all projects |
| `plugin-approvals.json` | Local decisions keyed by registered project ID and plugin ID |

A package ID is its directory name. Use lowercase letters, digits and
hyphens, beginning with a letter. The daemon reads metadata without
executing the handler. Installation copies the two validated files.
Enabling a second project reuses the installed snapshot even if a newer
source exists. To replace it, uninstall the current version and install
the new one. V1 does not resolve competing version requirements.

Checking a Home checkbox installs the package without granting any
project access. Unchecking revokes all local approvals for that package
and removes its installed files. The source and project data remain.
Reinstallation requires fresh local approval. This default prevents
an update from silently restoring access to other projects.

## Keep activation local

The project holds `.vibe/plugins/<id>/settings.json` and optional
`state.json` for data returned by the handler. Keep credentials out of
both files. V1 has no credential store. The daemon never loads code
from the project. Its file checks reject symbolic links and oversized
files along these paths.

```mermaid
flowchart TD
    Open["Open project"] --> Settings{"Settings present?"}
    Settings -->|No| Inactive["Inactive"]
    Settings -->|Yes| Decision{"Local decision for this project?"}
    Decision -->|None| Ask["Offer Enable or Not now"]
    Decision -->|Declined| Inactive
    Ask -->|Not now| Inactive
    Ask -->|Enable| Install["Install if needed and record approval"]
    Decision -->|Approved| Check{"Installed?"}
    Install --> Check
    Check -->|Yes| Active["Allow project contributions"]
    Check -->|No| Inactive
```

Project registration assigns a different ID to a copied folder.
The project panel also lists settings for packages missing from the
local catalog. They stay unavailable until the user adds a trusted
source. Only required plugins block Start.
Declining a request records that decision locally and leaves the settings
untouched. Disabling a plugin keeps the installation available to other
projects. Each activation gets a unique local approval ID. The daemon
checks it before invoking a handler and before accepting its result.
Disabling a plugin lets the worker finish within its timeout but discards
its result, even if the user reactivates the plugin in the meantime.

## Declare contributions

The [example manifest](../../src/catalog/notes/plugin.json) declares
a name, a version and optional contributions. Field, action and command
maps associate a stable key with a display label. The browser renders
text and controls owned by dotvibe. It never evaluates plugin HTML or JS.

| Extension | How to declare it | How to use it |
| --- | --- | --- |
| Views | `view` title | Open **Plugins** in a project to request a text view |
| Step properties | `stepFields` map | Edit text fields in the step inspector |
| Actions | `actions` map | Submit text to a named action and refresh the view |
| Events | `events` list | Observe `workflow.saved` and `agent.saved` after a successful save |
| Configuration | `settings` map | Save named text values independently for each project |
| CLI commands | `commands` map | Run `dotvibe plugin <id> <command> [input]` in a registered folder |
| Agent context | `context: true` | Contribute text to the saved workflow's startup prompt |

A saved step can carry `"plugins": { "notes": { "reference": "Approval rules" } }`.
Each key is a requirement. Clearing the last value removes that
requirement from the step. The graph validator checks the data shape
independently of installation. Unknown fields survive unrelated edits.
The editor checks the draft for missing requirements. The daemon checks
the saved workflow again on Start and returns HTTP 409 if any are unmet.
For plugins that declare step fields, Start requests context only when
at least one step references that plugin. Plugins without step fields
can contribute project-wide context. A ready workflow keeps the original
copy action and dialogue language.

## Invoke a handler

Only install packages you trust. Each invocation runs the installed
[CommonJS handler](../../src/catalog/notes/index.cjs) in a short-lived
Node process with a timeout, bounded output and restricted filesystem
access. The [Node permission model](https://nodejs.org/docs/latest-v22.x/api/permissions.html)
helps prevent accidental access. It cannot safely run hostile code.

The handler receives a JSON object with `type`, `name`, `input`, the
project's `settings` and `state`, and the applicable `steps` for context.
A step includes its ID, title and the plugin's own `fields`. The handler
returns an object with optional `text` and `state`. Views and context are
read-only. An action, event or command can replace its own project state.
The daemon rejects stale writes after deactivation or concurrent changes.
A failed event cannot roll back a successful save or choose a transition.

For example, enable **Project notes** in a test folder and run
`dotvibe plugin notes add "Check filtered exports"`. Reopen the panel
and compare it with `dotvibe plugin notes list`. Set **Note reference**
on a step, save, then verify the copied prompt contains the reference.
The example exercises the extension points without requiring an agent
provider.

## Access through the daemon

The browser uses the existing authenticated API. Home reads `GET /api/plugins`
and sets installation through `PUT /api/plugins/<id>`. Each project uses
`/api/projects/<project-id>/plugins` to list contributions and
`PUT .../<id>` to set activation or settings. Views use `GET .../<id>/view`
and actions use `PUT .../<id>/actions/<name>`. Only the CLI can call
`POST /api/plugin`. The CLI supplies the current working directory and
the daemon resolves it to a registered project. Plugin names never
replace built-in routes or commands.
