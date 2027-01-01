# dotvibe · Plugin architecture

The [plugin specification](../spec/plugins.md) separates installation for
one user's daemon from activation in one registered project. The first
version uses a local catalog of trusted packages. It needs no registry,
account, network download or plugin-specific build step.

## Install a package once

The daemon lists bundled examples, local packages and installed snapshots.
The bundled [Project notes](../../src/catalog/notes/) example and
[Multi-agent](runs.md) appear unchecked in Home. Listing them creates no project
files and grants no access. Each installed snapshot takes precedence
over its source. For new installations, duplicate IDs require an
explicit source choice. The manifest and handler always come from
the same directory. An isolated daemon uses
its own `DOTVIBE_HOME` in place of `~/.config/dotvibe`.

| Path relative to the user configuration directory | Purpose |
| --- | --- |
| `catalog/<id>/plugin.json` and `index.cjs` | Trusted local package source |
| `plugin-sources.json` | Additional absolute catalog folder paths for this user |
| `plugins/<id>/plugin.json` and `index.cjs` | Installed snapshot shared by all projects |
| `plugins/<id>/source.txt` | Selected origin recorded at installation |
| `plugin-approvals.json` | Local decisions keyed by registered project ID and plugin ID |
| `plugin-configuration/<id>.json` | User values grouped by catalog source, independent of project approval |

A package ID is its directory name. Use lowercase letters, digits and
hyphens, beginning with a letter. The daemon reads metadata without
executing the handler. Installation copies the two validated files
and records the origin alongside them.
Enabling a second project reuses the installed snapshot even if a newer
source exists. To replace it, uninstall the current version and install
the new one. V1 does not resolve competing version requirements.

Checking a Home checkbox installs the package without granting any
project access. Unchecking revokes all local approvals for that package
and removes its installed files. The source and project data remain.
Reinstallation requires fresh local approval. This default prevents
an update from silently restoring access to other projects.

## Add local sources

Use **Home → Plugins → Sources** to add a trusted folder by absolute
path or with a leading `~/`. Each direct child directory containing
`plugin.json` offers one package. The built-in catalog and the user's
default catalog remain available. Refresh rescans the directories.
Removing a source forgets the location and leaves installed code intact.
Remote URLs are deferred.

`GET /api/plugin-sources` lists additional folders with any availability
errors. Send `{ "add": "/path/to/catalog" }` or `{ "remove": "/path/to/catalog" }`
to `PUT /api/plugin-sources`. Only the user configuration stores sources.
On a collision the catalog shows an `offers` list with each name,
version and source. Pass the selected `source` to the installation or
activation request. The daemon checks it against the current catalog
and returns HTTP 409 for a missing choice or a stale selection.

## Configure a plugin for this account

An installed manifest with [configuration fields](../api/plugins.md#ConfigurationField)
adds a link to `/plugins/<id>/configuration`. The host renders that page
without running package code. `GET /api/plugins/<id>/configuration`
returns the display name, field definitions, saved values and revision.
Send the complete `values` map and that `revision` to `PUT` on the same
resource. The daemon rejects unknown keys, invalid types, multiline text
and invalid URLs. A stale revision returns HTTP 409. Writes are atomic.

The daemon selects the values saved for the installed source and
filters out undeclared fields. Each approved operation receives its latest
`configuration` separately from the project's `settings`. The notification
cache includes these user values. Validate restored values against the
installed schema before dispatch. Home shows any error and keeps the
original values in the configuration form. Neither catalog exposes values.
Uninstalling preserves the values, and reinstalling requires a new
approval per project. These files contain plain text. Keep credentials
out of the configuration.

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
source. Inactive plugins cannot block Start.
Declining a request records that decision locally and leaves the settings
untouched. The daemon accepts `{ "decline": true }` only while the request
is pending. On conflict, refresh the project plugins without changing the
approval or any files. Explicitly disabling an approved plugin removes its
`settings.json`. Keep `agents.json`, `state.json`, agent instructions,
generated files and the installation.
Each activation gets a unique local approval ID. The daemon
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
| Configuration | `configuration` and `settings` maps | Separate user values from each project's portable settings |
| CLI commands | `commands` map and optional `alias` | Run `dotvibe plugin <id-or-alias> <command> [arg...]` in a registered folder |
| Agent context | `context: true` | Contribute text to the saved workflow's startup prompt |

### Project tabs and assignments

Declare `projectTab` to display the plugin's own title and SVG path
next to Workflow and Runs. Opening a text tab invokes `view`. A package
that also declares `assignments` uses that tab for a profile editor
and supplies the step selector, card marker and instance controls.
Only one assignment editor can be active per project. To switch, disable
the current editor first. Saved instance references retain their owner.
Closing a project or leaving the page checks all profile drafts, including
those of inactive editors. Start checks only the active editor's drafts.

The [assignment handlers](../api/plugins.md#editor) receive names,
preferences and the project model catalog. They supply field descriptors
and validate preferences. Only the authenticated host reads and writes
instruction text. See [profile storage and conflicts](runs.md).

An editor can declare `stepOverride: true` on a choice field. The
inspector reuses its label, options and hints under the session selector.
Dependent choices use the selected owner's saved parent value. The daemon
rejects overrides on grouped keys, fields that supply another field's
options and keys already used by `stepFields`.

An explicit choice is a string in `step.plugins[pluginId][key]`.
Selecting **Default** removes that key and preserves unrelated fields.
Assignment commands receive these values in each row's `fields` map,
scoped to the calling plugin and read from the snapshot for run commands.

### Step badges and instructions

The step inspector renders `stepFields` as labeled text inputs, grouped
by plugin. The assignment editor contributes a session selector and owner
link. An optional `textColor` in a field contribution or in `assignments`
applies to the marker and its associated preview or link. The daemon
accepts only six-digit RGB hex colors. The browser sets the DOM color
property and retains control of the layout and background.

The default badge placement is `card`. With `placement: "above"` the
host requires an icon and a badge, uses the badge text as the icon's
accessible label with the plugin name and opens the step on activation.
The diagram reserves space for the row below any forward branches.
The row scrolls horizontally when several markers share a step.

`stepContributions` maps a declared field to plain text templates. The
browser and daemon expand the same literal `{value}` placeholder. The
browser shows the current draft. The daemon uses the saved values in
plugin ID order, then field declaration order. It sends manual additions
by step ID and builds a tracked workflow with the additions already in
each prompt. The source and effective prompts both enter the run revision.

A saved step can carry `"plugins": { "notes": { "reference": "Approval rules" } }`.
Each key identifies one plugin. The graph validator checks the data shape
independently of installation. The editor warns about inactive namespaces.
The daemon filters a copy for Start and the next explicit workflow save.
The browser includes the plugin IDs and field and session locations
shown in its warnings with each save. The daemon recomputes these before
writing. On a mismatch it returns HTTP 412. Refresh the plugin list,
retain the draft and require another explicit save.
Remove the inactive plugin's step fields and explicitly owned sessions.
Route their steps to `primary`. A run retains the original as `source.md`.
Resolve unowned legacy sessions through an active editor or use the
same built-in default when none is active. Keep active namespaces intact.
For regular plugins that declare step fields, Start requests context only when
at least one step references that plugin. Plugins without step fields
can contribute project-wide context. A ready workflow keeps the original
copy action and dialogue language.

### Step notifications

The visible workflow requests `GET projects/<project>/notifications`
for core items and `GET projects/<project>/plugins/<id>/notifications`
for each approved plugin declaring `notifications: true`. Both return
the saved workflow revision and an ordered array of notifications.
Each item targets a step. Linking to a run is optional.

For plugin handlers, the daemon supplies saved step IDs, titles and
the plugin's own fields, plus the active positions from
the same project and workflow revision. It excludes prompts, progress
notes, session bindings and other plugins' data. The read-only response
can be reused while the approval, workflow, settings, state and positions
are unchanged.

The host groups [notifications](../api/plugins.md#notifications) and
above-card icons by step and source. The host assigns its own zone
and one per plugin using the request source. Shape and icon paths
share a view box. Text is literal. A run link is accepted only on that
run's current step.
Discard responses for older drafts or approvals. A failed handler
leaves other zones and the workflow editor usable.

### Current and completed steps in Runs

For each enabled plugin declaring `currentStep: true`, the browser
requests `GET projects/<project>/runs/<run>/plugins/<id>/current-step`.
The [currentStep handler](../api/plugins.md#currentStep) gets one step
from the selected run's verified snapshot with only its own fields.
The daemon includes run data only for plugins declaring `runData: true`.
It checks approval and progress again after the read-only call.
The host returns the current visit number alongside the step ID. The
browser compares both with the selected run and refreshes once on a
mismatch, even when a retry leads straight back to the same step.
The browser renders plain text under the progress note, skips empty
messages and keeps failures local to the plugin that produced them.

For plugins declaring `stepHistory: true`, a single read-only
`GET projects/<project>/runs/<run>/plugins/<id>/step-history` supplies
the [stepHistory handler](../api/plugins.md#stepHistory) with all
recorded visits in execution order, including the final exit. Each
visit has its own number, exit ID and completion time, plus the same
frozen fields as a current step. The daemon keeps notes and prompts
private. It validates each returned visit once against the run and
selects the step itself. The browser matches results to visits, including
retries, in the selected run's detail panel. A whole-run view remains
separate under **Run reports**.

For `currentStep` and calls with `request.run`, `request.visit` identifies
the current visit or the last completed one at the end of the run. A
plugin can record results under that key before the supervisor advances.
On `run.advanced` the supervisor has already entered the next visit.

Only the frozen assignment owner can request a session command.
The host matches the recorded provider to an enabled integration by
exact plugin ID. It appends the bound ID to the integration's fixed
`resumeCommand` words as one POSIX shell argument. It suppresses IDs
starting with a hyphen or containing control or formatting characters.
The browser can copy the generated command. Neither plugin receives
the ID, and the daemon never runs the command.

An enabled provider can declare a supported `resumeLink` template alongside
`resumeCommand`. Each desktop route has an ID validator. Reject unknown
templates when reading the manifest. Build the link from the same binding
as the command, including for historical steps and standalone launches.
Keep a valid command when the ID fails the route check. Ignore URLs in
handler responses. The browser renders a regular link, so a click opens
the application on the viewing device without a daemon action.

## Invoke a handler

The [plugin API reference](../api/plugins.md) documents the manifest,
the handler and each kind of request. Its examples form one complete
plugin called **Review kit**.

Only install packages you trust. Each invocation runs the installed
[CommonJS handler](../../src/catalog/notes/index.cjs) in a short-lived
Node process with a timeout, bounded output and restricted filesystem
access. The [Node permission model](https://nodejs.org/docs/latest-v22.x/api/permissions.html)
helps prevent accidental access. It cannot safely run hostile code.

The handler receives a JSON object with `type`, `name`, `input`, the
plugin's optional user `configuration`, the project's `settings` and
`state`, and the applicable `steps` for context, notifications and
run step views.
A step includes its ID, title and the plugin's own `fields`. The handler
returns an object with the fields allowed for that operation. Views,
context, notifications and run step views are read-only. An action, event or command
can replace its own project state.
The daemon rejects stale writes after deactivation or concurrent changes.
A failed event cannot roll back a successful save or choose a transition.

For example, enable **Project notes** in a test folder and run
`dotvibe plugin notes add "Check filtered exports"`. Reopen the panel
and compare it with `dotvibe plugin notes list`. Set **Note reference**
on a step, save, then verify the copied prompt contains the reference.
The example exercises the extension points without requiring an agent
provider.

## Request folders and text files

An action, command or save event may return `directories` and `files`.
The [agent writer](../../test/fixtures/plugins/agent-writer/) uses
these fields to create a reviewer. The worker never needs direct
filesystem write access.

```js
return {
  directories: ['agents/reviewer/reports'],
  files: [{ path: 'agents/reviewer/AGENT.md', text: 'Review the change.\n' }]
}
```

Paths are relative to the active project's `.vibe/`. Missing parents
are created automatically. Directories may already exist. A file without
`previous` must be new. To update a file, supply the exact previous text,
including line breaks. A plugin can retain this text in its project state.

```js
return {
  files: [{
    path: 'agents/reviewer/AGENT.md',
    previous: 'Review the change.\n',
    text: 'Review the change and its tests.\n'
  }]
}
```

The daemon rechecks approval and validates the whole request before
writing. A mismatched or missing previous version returns HTTP 409.
Paths cannot traverse symbolic links, escape the root, change
`skills.md` or `agents/project/`, or enter another plugin's directory.
Use the existing APIs for plugin settings and state. Writes are atomic
per file. A disk failure can interrupt a multi-file operation.

## Test a plugin

Run `node --test test/plugin-contract.test.js` from a checkout. The
[test helper](../../test/plugin-contract.js) copies one package into
a disposable user catalog, registers Alpha and Beta, and enables it in
Alpha. Its helpers call the real daemon and CLI, then the test runner
cleans up. To exercise your own package, adapt this example in `test/`.

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { pluginContract } from './plugin-contract.js'

test('only the enabled project sees agent saves', async t => {
  const { alpha, beta } = await pluginContract(t, 'test/fixtures/plugins/save-observer')
  await alpha.request('agent', { value: 'Review changes', revision: null })
  assert.equal(await alpha.view(), 'agent.saved')
  await beta.view(403)
})
```

For browser testing, add the absolute path of `test/fixtures/plugins`
as a source in an isolated profile. The npm package excludes these
fixtures and the developer reference. Both Project notes and Multi-agent
ship with dotvibe. Check the packed file list and both README links with
`node --test test/plugin-api.test.js`.

## Maintain the API reference

Edit the JSDoc in `doc/api/plugins.js` when the public contract changes.
Use `@typedef` for shared data and `@callback` for the exported handler
and each request type. The daemon's dispatch table defines which
operations need entries. Keep private helpers and HTTP routes out of
the public reference. Mark new callbacks `@since Unreleased` until release
and update the introduction versions in the contract test at release time.

Run `npm run docs:plugins` and commit the regenerated Markdown with the
change. Run `npm run docs:plugins:check` to compare a fresh render with
the committed file and test its examples. These two commands use
`npm exec` to run a pinned release of `jsdoc-to-markdown`. An empty npm
cache requires network access. The Handlebars template controls layout.

Ordinary `npm test` reads the committed Markdown directly. It checks each
operation by name, combines the JavaScript blocks into `index.cjs` and
uses the JSON block as `plugin.json`. The plugin contract tests run this
package in disposable projects. No documentation tool runs during
installation, normal tests or daemon startup.

## Access through the daemon

The following authenticated HTTP routes are internal to dotvibe. Plugin
authors use the [handler contract](../api/plugins.md) and documented
CLI commands. Run views use `GET /api/projects/PROJECT/runs/RUN/plugins/ID/view`.
Run actions use `PUT /api/projects/PROJECT/runs/RUN/plugins/ID/actions/NAME`
with the same `input` field as the project action.

The browser uses the existing authenticated API. Home reads `GET /api/plugins`
and sets installation through `PUT /api/plugins/<id>`. Each project uses
`/api/projects/<project-id>/plugins` to list contributions and
`PUT .../<id>` to set activation or settings. Views use `GET .../<id>/view`
and actions use `PUT .../<id>/actions/<name>`. Only the CLI can call
`POST /api/plugin`. The CLI supplies the current working directory and
the daemon resolves it to a registered project. Plugin names never
replace built-in routes or commands.
