# dotvibe plugin API · 0.1.0

<!-- Generated from plugins.js with npm run docs:plugins. Edit the JSDoc source. -->

A plugin consists of a manifest and one CommonJS handler. The daemon
calls the handler with a JSON request and applies the returned result
to the enabled project.

[Manifest](#Manifest) ·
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
[context](#context)

## Try the example

1. Create a folder named `review-kit` inside a local plugin source.
2. Save the JSON below as `plugin.json`. Copy **all JavaScript blocks
   in order** into one `index.cjs`. The five named functions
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
| [settings] | <code>Object.&lt;string, string&gt;</code> | Project setting labels. Defaults to an empty map. |
| [stepFields] | <code>Object.&lt;string, string&gt;</code> | Step field labels. A saved value requires the plugin at Start. Defaults to an empty map. |
| [view] | <code>string</code> | Panel title. Empty or omitted disables the view. |
| [projectTab] | [<code>ProjectTab</code>](#ProjectTab) | Show the plugin's view in a separate tab in each enabled project. |
| [actions] | <code>Object.&lt;string, string&gt;</code> | Button labels by action name. Defaults to an empty map. |
| [commands] | <code>Object.&lt;string, string&gt;</code> | CLI descriptions by command name. Defaults to an empty map. |
| [events] | <code>Array.&lt;string&gt;</code> | Subscribe to `agent.saved`, `workflow.saved`, `run.started`, `run.advanced`, `run.paused`, `run.resumed` or `run.completed`. Defaults to no subscriptions. |
| [models] | <code>Object.&lt;string, Model&gt;</code> | Offline model catalog keyed by model ID. Available only in projects that enable this provider. |
| [agentSessions] | <code>boolean</code> | Reserved for the bundled Multi-agent package. Enables host-rendered agent and assignment controls after project activation. No worker receives supervisor write access. |
| [runData] | <code>boolean</code> | Opt into isolated per-run data for explicit calls and run events. Defaults to false. |
| [context] | <code>boolean</code> | Append text to the supervisor prompt on Start. Defaults to false. |

```json
{
  "name": "Review kit",
  "version": "1.0.0",
  "settings": { "heading": "Panel heading" },
  "stepFields": { "focus": "Review focus" },
  "view": "Review status",
  "projectTab": { "title": "Reviews", "icon": "M4 12L9 17L20 6" },
  "actions": { "create": "Create reviewer", "update": "Update reviewer" },
  "commands": { "status": "Show the last save" },
  "events": ["agent.saved", "workflow.saved"],
  "runData": true,
  "models": { "swift": { "name": "Swift", "reasoningEfforts": { "low": "Low" } } },
  "context": true
}
```

<a name="ProjectTab"></a>

## ProjectTab

The host renders the tab only after project activation. Opening a text tab requests the read-only `view` operation. The host treats the result as plain text.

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

In the example, opening the panel dispatches a `view` request. All five
helpers below follow this signature and share these limits.

**Input** · [<code>Request</code>](#Request) — A snapshot of this plugin's data in one project.

**Returns** · [<code>Result</code>](#Result) or [<code>Promise.&lt;Result&gt;</code>](#Result) — The daemon awaits the handler. An empty object requests no changes.

**Errors** · Throw or reject with a useful message. The daemon stops the process after 2.5 seconds and limits output to 512 KiB. It rejects invalid results and discards results if project approval changed during the call.

```js
module.exports = request => {
  const handlers = { view, action, command, event, context }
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
| name | <code>string</code> | Model label within this provider. |
| reasoningEfforts | <code>Object.&lt;string, string&gt;</code> | Supported effort IDs and labels. Use an empty object for a fixed effort. |

<a name="Request"></a>

## Request

The daemon supplies every field. Treat the request as read-only.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| type | <code>string</code> | One of `view`, `action`, `command`, `event` or `context`. |
| name | <code>string</code> | Declared action, command or event name. Empty for views and context. |
| input | <code>string</code> | Action or CLI text. Defaults to empty text. |
| settings | <code>Object.&lt;string, string&gt;</code> | Saved project values by setting key. Initially empty. |
| state | [<code>JsonValue</code>](#JsonValue) | This plugin's last saved value in this project. Initially `{}`. |
| steps | [<code>Array.&lt;Step&gt;</code>](#Step) | Matching saved steps for context. Empty for other calls. |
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

Only steps that reference this plugin appear in `request.steps`.

**Properties**

| Name | Type | Description |
| --- | --- | --- |
| id | <code>string</code> | Workflow step ID. |
| title | <code>string</code> | User-entered title. |
| fields | <code>Object.&lt;string, string&gt;</code> | This plugin's saved values by step field key. |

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
Absolute paths, traversal, symbolic links, duplicate file targets and
conflicting paths are rejected. The workflow (`skills.md`), `agents/project/`,
other plugins' folders, Multi-agent profiles, managed settings and state are
protected. The daemon validates the batch first. Writes are atomic per file.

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
Runs requests the same view at `GET /api/projects/PROJECT/runs/RUN/plugins/ID/view`
for opted-in plugins. Return empty text to hide a contribution.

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
To target one run, use `PUT /api/projects/PROJECT/runs/RUN/plugins/ID/actions/NAME`
with the same JSON input field. The handler may return `runData`.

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

From a registered project, run `dotvibe plugin <id> <command> [input]`.
Save the supervisor instructions, then run `dotvibe plugin review-kit status`.
The example prints `agent.saved`.
To attach a report, use `dotvibe run plugin RUN review-kit status Passed`.
A report can be updated after completion without changing progress.

**Input** · [<code>Request</code>](#Request) — The key from `commands` in `name` and remaining CLI arguments joined with spaces in `input`.

**Returns** · [<code>Result</code>](#Result) — Text printed by the CLI and optional state, directory or file changes.

**Errors** · A failed command reports the error and exits with a nonzero status. Undeclared names are rejected before dispatch.

```js
function command({ state, run, input }) {
  if (run && input) return { runData: { ...run.data, report: input } }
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
workflow requirements. If the manifest declares step fields, at least
one saved step must reference the plugin for this call to run. Without
step fields the plugin can supply project-wide text.

Set **Review focus** to `Tests` on a step titled `Review`, save and
click **Start**. The prompt includes `Review — Tests` under `Review kit`.

**Input** · [<code>Request</code>](#Request) — Matching steps in `steps`, plus the project settings and plugin state.

**Returns** · [<code>Result</code>](#Result) — Read-only text under the plugin name. Blank text adds nothing.

**Errors** · A handler error or a write request prevents prompt generation.

```js
function context({ steps }) {
  return { text: steps.map(step => step.title + ' — ' + step.fields.focus).join('\n') }
}
```
