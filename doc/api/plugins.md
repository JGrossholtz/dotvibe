# dotvibe plugin API · Unreleased

<!-- Generated from plugins.js with npm run docs:plugins. Edit the JSDoc source. -->

A plugin consists of a manifest and one CommonJS handler. The daemon
calls the handler with a JSON request and applies the returned result
to the enabled project.

[Manifest](#Manifest) ·
[ConfigurationField](#ConfigurationField) ·
[StepContribution](#StepContribution) ·
[ProjectTab](#ProjectTab) ·
[Handler](#Handler) ·
[Model](#Model) ·
[Request](#Request) ·
[Run](#Run) ·
[Step](#Step) ·
[JsonValue](#JsonValue) ·
[Result](#Result) ·
[FileWrite](#FileWrite) ·
[view](#view) ·
[action](#action) ·
[command](#command) ·
[event](#event) ·
[context](#context) ·
[currentStep](#currentStep) ·
[stepHistory](#stepHistory) ·
[StepNotification](#StepNotification) ·
[notifications](#notifications) ·
[Assignments](#Assignments) ·
[AssignmentRequest](#AssignmentRequest) ·
[ChoiceField](#ChoiceField) ·
[editor](#editor) ·
[profile](#profile) ·
[resolve](#resolve)

## Try the example

1. Create a folder named `review-kit` inside a local plugin source.
2. Save the JSON below as `plugin.json`. Copy **all JavaScript blocks
   in order** into one `index.cjs`. The named functions
   are local helpers for this example. Only the handler is exported.
3. Add the source folder in **Home → Plugins → Sources**. Enable
   **Review kit** in a test project. The panel should show `Review: No saves`.

See the [plugin guide](../arch/plugins.md) for installation, updates and tests.

<a name="Manifest"></a>

## Manifest

Declare contributions in `plugin.json`. The folder name is the plugin ID.
IDs and map keys start with a lowercase ASCII letter, use lowercase letters,
digits or hyphens and have at most 63 characters. The key `constructor` is
reserved. Each map pairs a key with its display label. Brackets in the tables
mark optional fields.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| name | <code>string</code> | Nonblank display name. |
| version | <code>string</code> | Nonblank plugin version shared by projects on this daemon. |
| [description] | <code>string</code> | Catalog summary. Defaults to empty text. |
| [configuration] | <code>Object.&lt;string, ConfigurationField&gt;</code> | Declare account fields to add a Configuration link to the installed plugin in Home. Omit or leave empty to hide it. |
| [settings] | <code>Object.&lt;string, string&gt;</code> | Project setting labels. Defaults to an empty map. Explicit project deactivation clears only `settings.json`. Profile metadata, instructions and plugin state survive. |
| [stepFields] | <code>Object.&lt;string, string&gt;</code> | Step field labels. Defaults to an empty map. Values live in `step.plugins[pluginId]`. Inactive plugin values are ignored on Start and dropped on the next workflow save. |
| [stepContributions] | <code>Object.&lt;string, StepContribution&gt;</code> | Optional badge and prompt templates keyed by a declared step field. |
| [notifications] | <code>boolean</code> | Request a notification zone above each saved step. Defaults to false. |
| [currentStep] | <code>boolean</code> | Contribute to Current step in a running or paused run. Defaults to false. |
| [stepHistory] | <code>boolean</code> | Contribute to completed visits in Previous steps and Final step. Defaults to false. |
| [launcher] | <code>string</code> | Set `"codex-cli"` to offer a tracked launch from Start and continuation from Runs with the locally installed Codex CLI. Start runs directly when the saved supervisor model selects this provider and manual start is off. The host checks project approval, ChatGPT sign-in, saved inputs and session identity. It pauses on failed turns. No executable path, flags or callback are accepted. For example, add `"launcher": "codex-cli", "resumeCommand": ["codex", "resume"]` to a manifest with a name and version and export `module.exports = () => ({})` from index.cjs. |
| [resumeCommand] | <code>Array.&lt;string&gt;</code> | An integration can declare the fixed words of a command to reopen a bound chat, e.g. `["chat-cli", "open"]`. Only the enabled integration whose ID matches the recorded provider can supply it. Use 1–16 words of 1–128 ASCII letters, digits, periods, underscores or hyphens. Begin the executable name with a letter or digit. The host appends the session ID as one POSIX shell argument, quoting it when necessary. It hides the command if the ID starts with a hyphen or contains Unicode control or format characters (Cc or Cf). |
| [resumeLink] | <code>string</code> | Add **Open chat** beside the copy action. Requires `resumeCommand`. Any provider for local Codex threads can declare `"resumeCommand": ["codex", "resume"], "resumeLink": "codex://threads/{sessionId}"`. This is the only supported template. Other values fail manifest validation. The host substitutes the bound UUID (8-4-4-4-12 hex digits) and hides the link for incompatible IDs. The browser hands it to the desktop app on the viewing device only when clicked. The command remains available independently. |
| [view] | <code>string</code> | Panel title. Empty or omitted disables the view. |
| [projectTab] | [<code>ProjectTab</code>](#ProjectTab) | Show a separate tab in each enabled project. Requires a nonblank `view` unless the plugin supplies `assignments`. |
| [actions] | <code>Object.&lt;string, string&gt;</code> | Button labels by action name. Defaults to an empty map. |
| [commands] | <code>Object.&lt;string, string&gt;</code> | CLI descriptions by command name. Defaults to an empty map. |
| [alias] | <code>string</code> | Optional CLI shortcut following the plugin ID rules. Exact IDs win. Ambiguous active aliases fail. |
| [events] | <code>Array.&lt;string&gt;</code> | Subscribe to `agent.saved`, `workflow.saved`, `run.started`, `run.advanced`, `run.paused`, `run.resumed` or `run.completed`. Defaults to no subscriptions. |
| [models] | <code>Object.&lt;string, Model&gt;</code> | Offline model catalog keyed by model ID. Available only in projects that enable this provider. |
| [assignments] | [<code>Assignments</code>](#Assignments) | Supply a profile editor and assignment controls. Requires a project tab and the assignment handlers below. |
| [runData] | <code>boolean</code> | Opt into isolated per-run data for explicit calls and run events. Defaults to false. |
| [context] | <code>boolean</code> | Append text to the supervisor prompt on Start. Defaults to false. |

```json
{
  "name": "Review kit",
  "version": "1.0.0",
  "configuration": {
    "prefix": { "type": "text", "label": "Review label", "description": "Label above the active review in Runs." }
  },
  "settings": { "heading": "Panel heading" },
  "stepFields": { "focus": "Review focus" },
  "notifications": true,
  "currentStep": true,
  "stepHistory": true,
  "stepContributions": {
    "focus": { "badge": "{value}", "textColor": "#9c2353", "icon": "M4 12L9 17L20 6", "prompt": "Check {value} before approval." }
  },
  "view": "Review status",
  "projectTab": { "title": "Reviews", "icon": "M4 12L9 17L20 6" },
  "assignments": {
    "heading": "Reviewers", "create": "New reviewer", "save": "Save reviewer",
    "saved": "Reviewer saved", "label": "Seat", "title": "Seats",
    "newInstance": "New seat", "instanceName": "Seat name", "add": "Add seat",
    "description": "Assign a seat to a review step.", "icon": "M2 12H22",
    "textColor": "#116853", "supervisorTextColor": "#5b3fc0"
  },
  "actions": { "create": "Create reviewer", "update": "Update reviewer" },
  "commands": { "status": "Show the last save" },
  "alias": "review",
  "events": ["agent.saved", "workflow.saved"],
  "runData": true,
  "models": { "swift": { "name": "Swift", "reasoningEfforts": { "low": "Low" } } },
  "context": true
}
```

<a name="ConfigurationField"></a>

## ConfigurationField

Each plugin declares its own fields. Open Home → Plugins → Configuration
after installation. The page reads the installed manifest and saves
account values without running the plugin or approving any project.
Every approved call receives this plugin's values in `request.configuration`.
Use `request.settings` for separate project preferences. The daemon keeps
values in plain text outside the project. Never store credentials here.
Reinstalling from the same source restores declared fields. Home
revalidates their types before dispatch and keeps invalid entries
editable. Ask the user to correct them before retrying a blocked call.

Try the Review kit example. Enter Checklist for Review label and save.
Open a run whose current step has the review focus Tests. The
`currentStep` example below displays Checklist — Tests.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| type | <code>string</code> | `text` for a single line or `url` for an HTTP or HTTPS address without embedded credentials. Both accept empty text. |
| label | <code>string</code> | Nonblank name displayed above the input. |
| [description] | <code>string</code> | Optional plain text help shown below the label. |

<a name="StepContribution"></a>

## StepContribution

A nonblank field activates the contribution on its own step. Include
a badge, a prompt or both. Each plain text template accepts one optional
`{value}` placeholder and up to 4096 characters. The host inserts the
literal field value once and preserves the user's editable prompt.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| [badge] | <code>string</code> | Text on the workflow card or label for an icon above the step. |
| [placement] | <code>string</code> | Defaults to `card`. Use `above` with both `icon` and `badge` to place a labeled icon beside run numbers. Selecting it opens the step inspector. |
| [textColor] | <code>string</code> | Optional `#RRGGBB` color for the badge, its icon and the instruction preview in the step inspector. Omit to use the host colors. |
| [icon] | <code>string</code> | Optional SVG path for the badge, using the same rules as ProjectTab. |
| [prompt] | <code>string</code> | Instructions appended only to this step in manual starts and frozen workflows. |

<a name="ProjectTab"></a>

## ProjectTab

The host renders the tab only after project activation. Opening a text tab requests the read-only `view` operation. The host treats the result as plain text.
For an assignment editor, the host displays a profile form instead.
A profile is the agent's name, instructions and preferences. Only the
name and preference keys are visible to assignment handlers.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| title | <code>string</code> | Nonblank tab label. |
| icon | <code>string</code> | SVG path data for a 24 by 24 view box, starting with M or m. Use path commands, digits, spaces, signs, commas and decimal points. Maximum length is 2048 characters. |

<a name="Handler"></a>

## Handler

`Handler(request)` · **Since** 0.1.0

Export one function from `index.cjs`. The daemon starts a fresh Node.js
process for each call. Only installed plugins approved in this project
receive requests. Return JSON data directly or resolve a promise. Use
the result to persist changes and keep stdout free for the response.

[Deactivation](../spec/plugins.md#a-disabled-plugin-contributes-nothing)
removes all contributions from the project. The host never depends
on a cleanup callback. It discards in-flight results under the old
approval and restores the default behavior of each extension point.

Opening the panel dispatches a `view` request. Opening an assignment
editor uses the narrower requests described below.

**Input** · [<code>Request</code>](#Request) or [<code>AssignmentRequest</code>](#AssignmentRequest) — A snapshot of this plugin's data in one project.

**Returns** · <code>object</code> or <code>Promise.&lt;object&gt;</code> — The daemon awaits the handler and validates the result for the requested operation.

**Errors** · Throw or reject with a useful message. The daemon stops the process after 2.5 seconds and limits output to 512 KiB. It rejects invalid results and discards results if project approval changed during the call.

```js
module.exports = request => {
  const handlers = { view, action, command, event, context, notifications, currentStep, stepHistory, editor, profile, resolve }
  return handlers[request.type](request)
}
```

<a name="Model"></a>

## Model

The provider is identified by the plugin ID. Use stable IDs across releases.
The manual startup prompt omits preferences. dotvibe supplies Default.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| [cliModel] | <code>string</code> | Optional CLI model name for launcher plugins. Use up to 128 ASCII letters, digits, periods, underscores and hyphens, beginning with a letter or digit. Defaults to the catalog key. |
| name | <code>string</code> | Model label within this provider. |
| reasoningEfforts | <code>Object.&lt;string, string&gt;</code> | Supported effort IDs and labels. Use an empty object for a fixed effort. |

<a name="Request"></a>

## Request

The daemon supplies every field. Treat the request as read-only.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| type | <code>string</code> | One of `view`, `action`, `command`, `event`, `context`, `notifications`, `currentStep` or `stepHistory`. |
| name | <code>string</code> | Declared action, command or event name. Empty for other operations. |
| input | <code>string</code> | Action or CLI text. Defaults to empty text. |
| [args] | <code>Array.&lt;string&gt;</code> | Original CLI arguments in order for command calls. Empty strings and spaces are preserved. |
| [assignments] | <code>Array.&lt;object&gt;</code> | Commands of the enabled assignment editor receive `stepId`, `instanceId`, `agent`, optional session `name` and `fields` for each assignment. The fields map contains only this plugin's saved step values, including explicit overrides. It defaults to `{}`. Run commands use the frozen workflow. No provider session IDs are included. |
| [configuration] | <code>Object.&lt;string, string&gt;</code> | Account values for this plugin across approved projects. Initially `{}` for plugins declaring fields. Absent otherwise. |
| settings | <code>Object.&lt;string, string&gt;</code> | Saved project values by setting key. Initially empty. |
| state | [<code>JsonValue</code>](#JsonValue) | This plugin's last saved value in this project. Initially `{}`. |
| steps | [<code>Array.&lt;Step&gt;</code>](#Step) | Matching steps for context, all saved steps for notifications, the single frozen step for currentStep or recorded visits for stepHistory. Otherwise empty. |
| [visit] | <code>number</code> | Current visit number for currentStep and calls with `run`. Starts at 1 for the first recorded step. On `run.advanced` this is the newly entered visit. After completion it is the final visit. Absent for older completed runs without recorded visits. |
| [runs] | <code>Array.&lt;object&gt;</code> | Notifications receive `id`, `number`, `title`, `status` and `currentStep` for running and paused runs matching the saved workflow. Ordered by run number. |
| [run] | [<code>Run</code>](#Run) | Present only for opted-in plugins invoked for one explicit run. |

<a name="Run"></a>

## Run

dotvibe selects the project and run, checks approval and isolates each
plugin's records. Keep credentials, session IDs and transcripts out of data.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| id | <code>string</code> | ID of the selected run in this project. |
| data | <code>object</code> | This plugin's JSON object in this run. Initially `{}`. |

<a name="Step"></a>

## Step

Ordinary context handlers see only matching steps. An assignment
editor sees all saved steps, including steps assigned to `primary`.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| id | <code>string</code> | Workflow step ID. |
| title | <code>string</code> | User-entered title. |
| [instance] | <code>string</code> | Stable workflow instance ID for the assignment editor only. |
| fields | <code>Object.&lt;string, string&gt;</code> | This plugin's saved values by step field key. |
| [visit] | <code>number</code> | Only for stepHistory. Stable visit number in this run, even if a step repeats. |
| [transitionId] | <code>string</code> | Only for stepHistory. The exit taken on this visit. |
| [completedAt] | <code>string</code> | Only for stepHistory. ISO timestamp of the exit. |

<a name="JsonValue"></a>

## JsonValue

State can be a string, a finite number, a boolean, null, an array of
JSON values or an object whose properties are JSON values.

<a name="Result"></a>

## Result

Views and context may return text only. Actions, commands and events
may also request changes. The daemon rejects writes if the saved state
has changed since the request. Omit a field to leave its data alone.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| [text] | <code>string</code> | Plain text for the caller. Defaults to empty text. Ignored for events. |
| [state] | [<code>JsonValue</code>](#JsonValue) | Replaces the entire plugin state. Spread the old object to keep unrelated fields. |
| [runData] | <code>object</code> | Replace this plugin's object in user history. Only scoped actions, commands and events with `request.run` can write it. Omit to preserve. Missing opt-in, arrays, null or read-only calls fail. A concurrent change returns a conflict. Reload before retrying. |
| [directories] | <code>Array.&lt;string&gt;</code> | Folders to create under `.vibe/`. Existing folders are allowed. |
| [files] | [<code>Array.&lt;FileWrite&gt;</code>](#FileWrite) | Text files to create or update. Missing parent folders are created automatically. |

<a name="FileWrite"></a>

## FileWrite

Use slash-separated paths relative to `.vibe/` for files and directories.
Reject empty components, `.`, `..`, backslashes, colons, ASCII control
characters U+0000 through U+001F and components ending in a dot or space.
Absolute paths, symbolic links, duplicate file targets and conflicting
file and directory paths are invalid. The host reserves the top-level
`.vibe` and `skills.md` names, `agents/project/` and all other plugins'
directories. Under `plugins/<your-id>/` it reserves `settings.json`,
`agents.json` and `state.json`. These checks ignore case. Never use
`agents` or `plugins/<your-id>` as file targets.

Existing files must be regular files of at most 2 MiB. The separate
512 KiB handler output limit covers the entire serialized response,
including every `previous` and `text` value. The daemon checks the
batch before writing. Each file is replaced atomically.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| path | <code>string</code> | Relative file name, for example `agents/reviewer/AGENT.md`. |
| text | <code>string</code> | Full new UTF-8 content. |
| [previous] | <code>string</code> | Omit to create. To update, match the exact prior text, including line endings. A mismatch or a missing original causes a conflict. |

<a name="view"></a>

## view

`view(request)` · **Since** 0.1.0

The project panel requests the view declared by `view` when it opens
or refreshes. The initial text in this example is `Review: No saves`.
Runs requests the same view with `request.run` for plugins that declare
`runData: true`. Return empty text to hide a contribution.

**Input** · [<code>Request</code>](#Request) — Use the saved settings and state. Both `name` and `input` are empty.

**Returns** · [<code>Result</code>](#Result) — Read-only text displayed under the panel title.

**Errors** · Returning state, files or directories fails the view.

```js
function view({ settings, state, run }) {
  if (run) return { text: run.data.report || '' }
  const heading = settings.heading || 'Review'
  return { text: heading + ': ' + (state.last || 'No saves') }
}
```

<a name="action"></a>

## action

`action(request)` · **Since** 0.1.0

Clicking a button declared in `actions` sends the current **Action input**.
Enter `Check the patch.` and click **Create reviewer**. The project gains
`.vibe/agents/reviewer/AGENT.md`. Change the input and click **Update
reviewer**. A manual edit to the file prevents the next update.
When the host supplies `request.run`, the handler may also return
`runData` for that run. Use the command example for a CLI entry point.

**Input** · [<code>Request</code>](#Request) — The button key in `name` and text in `input`.

**Returns** · [<code>Result</code>](#Result) — A message for the panel and optional changes to state, directories or files.

**Errors** · Explain invalid input. A stale `previous` causes a conflict and preserves the user's edit.

```js
function action({ name, input, state }) {
  if (!input.trim()) throw new Error('Enter reviewer instructions.')
  const file = { path: 'agents/reviewer/AGENT.md', text: input }
  if (name === 'update') {
    if (state.instructions === undefined) throw new Error('Create the reviewer first.')
    file.previous = state.instructions
  }
  return {
    files: [file],
    state: { ...state, instructions: input },
    text: 'Saved reviewer instructions.'
  }
}
```

<a name="command"></a>

## command

`command(request)` · **Since** 0.1.0

In a registered project, `dotvibe plugin` lists enabled commands.
Use `dotvibe plugin review` to list this plugin's commands or
`dotvibe plugin <id-or-alias> <command> [arg...]` to invoke one.
Save the supervisor instructions, then run `dotvibe plugin review-kit status`.
The example prints `agent.saved`.
To attach a report, use `dotvibe run plugin RUN review-kit status Passed`.
Both command forms print the handler's `text` directly. A handler
returning a JSON string produces JSON on stdout. Parse it once.
An omitted `text` produces a blank line.
The example saves a run summary and a separate result for the current
visit. Update the report before advancing to the next step. After
completion the same command updates the final visit and the summary.

**Input** · [<code>Request</code>](#Request) — The key from `commands` in `name` and separate arguments in `args`. For compatibility `input` joins those arguments with spaces.

**Returns** · [<code>Result</code>](#Result) — Text printed by the CLI and optional state, directory or file changes.

**Errors** · A failed command reports the error and exits with a nonzero status. Undeclared names are rejected before dispatch.

```js
function command({ state, run, visit, input }) {
  if (run && input) {
    const runData = { ...run.data, report: input }
    if (visit) runData.results = { ...run.data.results, [visit]: input }
    return { runData }
  }
  return { text: state.last || 'No saves' }
}
```

<a name="event"></a>

## event

`event(request)` · **Since** 0.1.0

The daemon notifies subscribers after saving an agent or workflow
and after explicit run progress commands. After a workflow save, reopening
the example view shows `Review: workflow.saved` with the default heading.

**Input** · [<code>Request</code>](#Request) — The subscribed event in `name`. The saved document is not included.

**Returns** · [<code>Result</code>](#Result) — Optional state, directory or file changes. The daemon ignores returned text.

**Errors** · A failed subscriber produces a warning. The original save remains committed.

```js
function event({ name, state }) {
  return { state: { ...state, last: name } }
}
```

<a name="context"></a>

## context

`context(request)` · **Since** 0.1.0

With `context` enabled, **Start** asks for text after checking the
workflow requirements. If a regular plugin declares step fields, at least
one saved step must reference the plugin for this call to run. Without
step fields the plugin can supply project-wide text.
Tracked starts call this handler again at `run begin`. Return stable
text for unchanged inputs. A change to the text or delegated editor
invalidates a copied prompt. While running, the host locks the
contributing plugins' settings and activation until pause or completion.

Set **Review focus** to `Tests` on a step titled `Review`, save and
click **Start**. The prompt includes `Review — Tests` under `Review kit`.

**Input** · [<code>Request</code>](#Request) — Matching steps in `steps`, plus the project settings and plugin state.

**Returns** · [<code>Result</code>](#Result) — Read-only text under the plugin name. Blank text adds nothing.

**Errors** · A handler error or a write request prevents prompt generation.

```js
function context({ steps }) {
  return { text: steps.filter(step => step.fields.focus)
    .map(step => step.title + ' — ' + step.fields.focus).join('\n') }
}
```

<a name="currentStep"></a>

## currentStep

`currentStep(request)` · **Since** Unreleased

Declare `currentStep: true` to add information to Current step when
someone opens or refreshes a running or paused run in Runs. This is
independent of the project view. The example shows the review focus
saved when the run started. Without a focus it adds nothing.

A plugin owning the frozen assignment can return `{ sessionCommand: true }`
to request the integration's `resumeCommand` and optional `resumeLink`.
The same rule applies to each visit returned by `stepHistory`.
The host keeps the bound ID out of plugin requests and never executes
the command. An unavailable integration or binding adds nothing.

**Input** · [<code>Request</code>](#Request) — One step with its ID, title and your frozen fields, project settings and state. Only `runData: true` adds your own run data.

**Returns** · <code>object</code> — Optional plain `text` beneath the progress note and optional `sessionCommand` flag. With no text or available command the contribution stays hidden.

**Errors** · Read-only. The host rejects writes, invalid text, changes to approval and results for a run that moved during the call.

```js
function currentStep({ steps, configuration }) {
  const focus = steps[0].fields.focus
  const label = configuration.prefix || 'Review focus'
  return focus ? { text: label + ' — ' + focus } : {}
}
```

<a name="stepHistory"></a>

## stepHistory

`stepHistory(request)` · **Since** Unreleased

Set `stepHistory: true` to receive a single read-only request for all
completed visits, oldest first, when someone opens or refreshes a run.
The host skips empty histories. It places each returned item under
its visit in Previous steps or Final step. Use the visit number to
distinguish retries, even if their step and transition IDs match.
The command example records each result in `run.data.results`.

**Input** · [<code>Request</code>](#Request) — Each entry in `steps` has a visit number, step ID, title, your frozen fields, transition ID and completion time. Only `runData: true` adds your own run data. The host withholds notes, prompts and conversation IDs.

**Returns** · <code>object</code> — Optional `items` array. Each item must have a recorded `visit` and may include plain `text` or `sessionCommand: true` under the same ownership rules as currentStep. Omit a visit to show nothing.

**Errors** · The host rejects writes, duplicate or unknown visits, invalid items, and changes to approval or progress during the call.

```js
function stepHistory({ steps, run }) {
  const results = run.data.results || {}
  const items = steps.filter(step => results[step.visit])
    .map(({ visit }) => ({ visit, text: results[visit] }))
  return { items }
}
```

<a name="StepNotification"></a>

## StepNotification

A notification belongs to the calling plugin's zone above one step.
Supply at least one of `shape`, `icon` or `text`. Both paths use the
same 24 by 24 coordinate system. The icon is drawn over the shape.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| stepId | <code>string</code> | Stable ID of a saved step. |
| label | <code>string</code> | Accessible name and hover text, up to 512 characters. |
| [runId] | <code>string</code> | Open a matching run currently on this step. Omit to open the step inspector. |
| [shape] | <code>string</code> | Filled SVG path, using the same rules as ProjectTab. |
| [shapeColor] | <code>string</code> | Fill in `#RRGGBB`. Defaults to the text color. |
| [icon] | <code>string</code> | Stroked SVG path, using the same rules as ProjectTab. |
| [text] | <code>string</code> | Plain text beside the symbol, up to 32 characters. |
| [textColor] | <code>string</code> | Text and icon color in `#RRGGBB`. Defaults to the host accent. |

<a name="notifications"></a>

## notifications

`notifications(request)` · **Since** Unreleased

Declare `notifications: true` to fill your plugin's zones above
workflow steps. Return an empty array to leave them empty. The host
can reuse a result while the inputs are unchanged. This example
draws a check inside a triangle on each step with a review focus.

**Input** · [<code>Request</code>](#Request) — Saved steps with your fields, matching runs, settings and project state.

**Returns** · <code>object</code> — An object with an ordered `notifications` array of StepNotification entries.

**Errors** · Writes, unknown fields, invalid paths or colors and unmatched step or run IDs invalidate this plugin's response.

```js
function notifications({ steps }) {
  return { notifications: steps.filter(step => step.fields.focus).map(step => ({
    stepId: step.id, label: step.fields.focus.slice(0, 512),
    shape: 'M12 2L23 22H1Z', shapeColor: '#116853',
    icon: 'M8 15L11 18L16 12', textColor: '#ffffff'
  })) }
}
```

<a name="Assignments"></a>

## Assignments

One enabled plugin can supply the assignment editor in a project.
dotvibe renders the controls and handles user edits to the instruction
files. The package supplies these labels and the fields returned by
`editor`. A separate `view` can still supply a text panel in Plugins.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| heading | <code>string</code> | Profile list heading. |
| create | <code>string</code> | New profile button. |
| save | <code>string</code> | Save profile button. |
| saved | <code>string</code> | Confirmation message. |
| label | <code>string</code> | Step selector and singular instance label. |
| title | <code>string</code> | Instance section and plural label. |
| newInstance | <code>string</code> | New instance button. |
| instanceName | <code>string</code> | Name input label. |
| add | <code>string</code> | Confirm creation button. |
| description | <code>string</code> | Help text above the list. |
| icon | <code>string</code> | SVG path for a secondary owner on the profile and step. The supervisor uses the tab icon. |
| [textColor] | <code>string</code> | Optional `#RRGGBB` color for the assignment marker and owner link in Workflow. Defaults to the host colors. |
| [supervisorTextColor] | <code>string</code> | Override `textColor` for sessions owned by the supervisor. Use `#RRGGBB`. |

<a name="AssignmentRequest"></a>

## AssignmentRequest

Assignment handlers cannot request writes. They never receive
instruction text, conversation IDs or the daemon's authorization data.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| type | <code>string</code> | Operation name. |
| [configuration] | <code>Object.&lt;string, string&gt;</code> | This plugin's account values when it declares configuration fields. |
| settings | <code>Object.&lt;string, string&gt;</code> | This plugin's project settings. |
| [profiles] | <code>object</code> | For editor and profile, a map from stable IDs to saved names and preference keys. |
| [providers] | <code>Array.&lt;object&gt;</code> | For editor and profile, enabled providers with id, name and models. |
| [id] | <code>string</code> | Profile being saved, including `project` for the supervisor. |
| [name] | <code>string</code> | Trimmed display name submitted by the user. |
| [values] | <code>Object.&lt;string, string&gt;</code> | Draft preferences from the form. |
| [stepId] | <code>string</code> | Current step from the frozen workflow for `resolve`. |
| [instanceId] | <code>string</code> | Assigned workflow instance for `resolve`. |
| [bound] | <code>boolean</code> | Whether that instance already has a conversation in this run. |

<a name="ChoiceField"></a>

## ChoiceField

The host adds Name and Instructions, keeps drafts local and uses
the file revision when saving. Each field adds a select with Default.
A `model` field grouped by `provider` lets the host offer Start manually
on the supervisor. The host disables that field and its dependent
choices in manual mode and preserves their saved values. The host
manages `start-manually` on the supervisor separately from plugin metadata.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| key | <code>string</code> | Unique preference key other than `name`. |
| label | <code>string</code> | Field caption. |
| options | <code>Array.&lt;object&gt;</code> \| <code>object</code> | Array of choices with string value, label and optional group. For a dependent field, map each parent value to an array. |
| [groupKey] | <code>string</code> | Split `group/item` into a group preference and the ordinary field value. |
| [dependsOn] | <code>string</code> | Key of an earlier independent field. Changing the parent clears an incompatible choice. |
| [stepOverride] | <code>boolean</code> | Set to true to offer the same choices in the step inspector. Default uses the saved profile and removes the step value. An explicit selection writes `step.plugins[pluginId][key]`. Use a single value without `groupKey`. Its key cannot also be a `stepFields` key or a parent for another choice. Defaults to false. |
| [empty] | <code>string</code> | Warning for an empty list. |
| [unavailable] | <code>string</code> | Message for a previously saved choice. |
| [waiting] | <code>string</code> | Hint when no parent is selected. |
| [fixed] | <code>string</code> | Hint for a parent with no choices. |
| [reset] | <code>string</code> | Confirmation after clearing an incompatible choice. |

<a name="editor"></a>

## editor

`editor(request)` · **Since** Unreleased

Supply the profile form for this project. The installed package can
build choices from `providers` without inspecting project files.

**Input** · [<code>AssignmentRequest</code>](#AssignmentRequest) — Profiles, providers and settings in the approved project.

**Returns** · <code>object</code> — An object with an ordered `fields` array of ChoiceField entries. Use an empty array for just Name and Instructions.

**Errors** · Missing approval, invalid fields or a write request prevent rendering.

```js
function editor() {
  return { fields: [{ key: 'specialty', label: 'Specialty', stepOverride: true,
    options: [{ value: 'tests', label: 'Testing' }] }] }
}
```

<a name="profile"></a>

## profile

`profile(request)` · **Since** Unreleased

Validate a single edit. The daemon checks the file and settings again
before saving the exact instructions the user submitted.

**Input** · [<code>AssignmentRequest</code>](#AssignmentRequest) — The profile ID, proposed name and values, saved profiles, providers and settings.

**Returns** · <code>object</code> — An object with `metadata`, a map of string preferences. The daemon saves the user's name separately.

**Errors** · Throw to reject an edit. A stale revision, a reserved name key in metadata or a write request prevents saving.

```js
function profile({ values }) {
  if (values.specialty && values.specialty !== 'tests') throw Error('Unknown specialty.')
  return { metadata: values.specialty ? { specialty: values.specialty } : {} }
}
```

<a name="resolve"></a>

## resolve

`resolve(request)` · **Since** Unreleased

For an assigned step, `dotvibe run resolve RUN STEP` calls the owning
plugin. Only the daemon can attach the stored conversation ID and the
frozen instructions to the response. The supervisor handles `primary`.
The host includes this protocol in Start even without `context`.
For `create`, the supervisor records the conversation with
`dotvibe run bind RUN INSTANCE PROVIDER SESSION` before the first
`dotvibe run advance RUN EXIT`. For `resume`, reuse the exact binding.
Use `context` to explain any tool-specific delegation instructions.

**Input** · [<code>AssignmentRequest</code>](#AssignmentRequest) — Step ID, instance ID and binding status from the current run.

**Returns** · <code>object</code> — Return `action` set to `create` on first use or `resume` for a bound instance.

**Errors** · Throw to stop resolution. A conflicting action, revoked approval or concurrent run change invalidates the response.

```js
function resolve({ bound }) {
  return { action: bound ? 'resume' : 'create' }
}
```
