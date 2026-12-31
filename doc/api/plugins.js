/**
 * Declare contributions in `plugin.json`. The folder name is the plugin ID.
 * IDs and map keys start with a lowercase ASCII letter, use lowercase letters,
 * digits or hyphens and have at most 63 characters. The key `constructor` is
 * reserved. Each map pairs a key with its display label. Brackets in the tables
 * mark optional fields.
 *
 * @typedef {object} Manifest
 * @property {string} name - Nonblank display name.
 * @property {string} version - Nonblank plugin version shared by projects on this daemon.
 * @property {string} [description] - Catalog summary. Defaults to empty text.
 * @property {Object<string,string>} [settings] - Project setting labels. Defaults to an empty map.
 * @property {Object<string,string>} [stepFields] - Step field labels. A saved value requires the plugin at Start. Defaults to an empty map.
 * @property {string} [view] - Panel title. Empty or omitted disables the view.
 * @property {ProjectTab} [projectTab] - Show the plugin's view in a separate tab in each enabled project.
 * @property {Object<string,string>} [actions] - Button labels by action name. Defaults to an empty map.
 * @property {Object<string,string>} [commands] - CLI descriptions by command name. Defaults to an empty map.
 * @property {string[]} [events] - Subscribe to `agent.saved`, `workflow.saved`, `run.started`, `run.advanced`, `run.paused`, `run.resumed` or `run.completed`. Defaults to no subscriptions.
 * @property {Object<string,Model>} [models] - Offline model catalog keyed by model ID. Available only in projects that enable this provider.
 * @property {boolean} [agentSessions] - Reserved for the bundled Multi-agent package. Enables host-rendered agent and assignment controls after project activation. No worker receives supervisor write access.
 * @property {boolean} [runData] - Opt into isolated per-run data for explicit calls and run events. Defaults to false.
 * @property {boolean} [context] - Append text to the supervisor prompt on Start. Defaults to false.
 * @example
 * ```json
 * {
 *   "name": "Review kit",
 *   "version": "1.0.0",
 *   "settings": { "heading": "Panel heading" },
 *   "stepFields": { "focus": "Review focus" },
 *   "view": "Review status",
 *   "projectTab": { "title": "Reviews", "icon": "M4 12L9 17L20 6" },
 *   "actions": { "create": "Create reviewer", "update": "Update reviewer" },
 *   "commands": { "status": "Show the last save" },
 *   "events": ["agent.saved", "workflow.saved"],
 *   "runData": true,
 *   "models": { "swift": { "name": "Swift", "reasoningEfforts": { "low": "Low" } } },
 *   "context": true
 * }
 * ```
 */

/**
 * The host renders the tab only after project activation. Opening a text tab requests the read-only `view` operation. The host treats the result as plain text.
 *
 * @typedef {object} ProjectTab
 * @property {string} title - Nonblank tab label.
 * @property {string} icon - SVG path data for a 24 by 24 view box, starting with M or m. Use path commands, digits, spaces, signs, commas and decimal points. Maximum length is 2048 characters.
 */

/**
 * Export one function from `index.cjs`. The daemon starts a fresh Node.js
 * process for each call. Only installed plugins approved in this project
 * receive requests. Return JSON data directly or resolve a promise. Use
 * the result to persist changes and keep stdout free for the response.
 *
 * In the example, opening the panel dispatches a `view` request. All five
 * helpers below follow this signature and share these limits.
 *
 * @callback Handler
 * @since 0.1.0
 * @param {Request} request - A snapshot of this plugin's data in one project.
 * @returns {Result|Promise<Result>} The daemon awaits the handler. An empty object requests no changes.
 * @throws {Error} Throw or reject with a useful message. The daemon stops the process after 2.5 seconds and limits output to 512 KiB. It rejects invalid results and discards results if project approval changed during the call.
 * @example
 * module.exports = request => {
 *   const handlers = { view, action, command, event, context }
 *   return handlers[request.type](request)
 * }
 */

/**
 * The provider is identified by the plugin ID. Use stable IDs across releases.
 * The manual startup prompt omits preferences. dotvibe supplies Default.
 *
 * @typedef {object} Model
 * @property {string} name - Model label within this provider.
 * @property {Object<string,string>} reasoningEfforts - Supported effort IDs and labels. Use an empty object for a fixed effort.
 */

/**
 * The daemon supplies every field. Treat the request as read-only.
 *
 * @typedef {object} Request
 * @property {string} type - One of `view`, `action`, `command`, `event` or `context`.
 * @property {string} name - Declared action, command or event name. Empty for views and context.
 * @property {string} input - Action or CLI text. Defaults to empty text.
 * @property {Object<string,string>} settings - Saved project values by setting key. Initially empty.
 * @property {JsonValue} state - This plugin's last saved value in this project. Initially `{}`.
 * @property {Step[]} steps - Matching saved steps for context. Empty for other calls.
 * @property {Run} [run] - Present only for opted-in plugins invoked for one explicit run.
 */

/**
 * dotvibe selects the project and run, checks approval and isolates each
 * plugin's records. Keep credentials, session IDs and transcripts out of data.
 *
 * @typedef {object} Run
 * @property {string} id - ID of the selected run in this project.
 * @property {object} data - This plugin's JSON object in this run. Initially `{}`.
 */

/**
 * Only steps that reference this plugin appear in `request.steps`.
 *
 * @typedef {object} Step
 * @property {string} id - Workflow step ID.
 * @property {string} title - User-entered title.
 * @property {Object<string,string>} fields - This plugin's saved values by step field key.
 */

/**
 * State can be a string, a finite number, a boolean, null, an array of
 * JSON values or an object whose properties are JSON values.
 *
 * @typedef {(string|number|boolean|null|Array|object)} JsonValue
 */

/**
 * Views and context may return text only. Actions, commands and events
 * may also request changes. The daemon rejects writes if the saved state
 * has changed since the request. Omit a field to leave its data alone.
 *
 * @typedef {object} Result
 * @property {string} [text] - Plain text for the caller. Defaults to empty text. Ignored for events.
 * @property {JsonValue} [state] - Replaces the entire plugin state. Spread the old object to keep unrelated fields.
 * @property {object} [runData] - Replace this plugin's object in user history. Only scoped actions, commands and events with `request.run` can write it. Omit to preserve. Missing opt-in, arrays, null or read-only calls fail. A concurrent change returns a conflict. Reload before retrying.
 * @property {string[]} [directories] - Folders to create under `.vibe/`. Existing folders are allowed.
 * @property {FileWrite[]} [files] - Text files to create or update. Missing parent folders are created automatically.
 */

/**
 * Use slash-separated paths relative to `.vibe/` for files and directories.
 * Absolute paths, traversal, symbolic links, duplicate file targets and
 * conflicting paths are rejected. The workflow (`skills.md`), `agents/project/`,
 * other plugins' folders, Multi-agent profiles, managed settings and state are
 * protected. The daemon validates the batch first. Writes are atomic per file.
 *
 * @typedef {object} FileWrite
 * @property {string} path - Relative file name, for example `agents/reviewer/AGENT.md`.
 * @property {string} text - Full new UTF-8 content.
 * @property {string} [previous] - Omit to create. To update, match the exact prior text, including line endings. A mismatch or a missing original causes a conflict.
 */

/**
 * The project panel requests the view declared by `view` when it opens
 * or refreshes. The initial text in this example is `Review: No saves`.
 * Runs requests the same view at `GET /api/projects/PROJECT/runs/RUN/plugins/ID/view`
 * for opted-in plugins. Return empty text to hide a contribution.
 *
 * @callback view
 * @since 0.1.0
 * @param {Request} request - Use the saved settings and state. Both `name` and `input` are empty.
 * @returns {Result} Read-only text displayed under the panel title.
 * @throws {Error} Returning state, files or directories fails the view.
 * @example
 * function view({ settings, state, run }) {
 *   if (run) return { text: run.data.report || '' }
 *   const heading = settings.heading || 'Review'
 *   return { text: heading + ': ' + (state.last || 'No saves') }
 * }
 */

/**
 * Clicking a button declared in `actions` sends the current **Action input**.
 * Enter `Check the patch.` and click **Create reviewer**. The project gains
 * `.vibe/agents/reviewer/AGENT.md`. Change the input and click **Update
 * reviewer**. A manual edit to the file prevents the next update.
 * To target one run, use `PUT /api/projects/PROJECT/runs/RUN/plugins/ID/actions/NAME`
 * with the same JSON input field. The handler may return `runData`.
 *
 * @callback action
 * @since 0.1.0
 * @param {Request} request - The button key in `name` and text in `input`.
 * @returns {Result} A message for the panel and optional changes to state, directories or files.
 * @throws {Error} Explain invalid input. A stale `previous` causes a conflict and preserves the user's edit.
 * @example
 * function action({ name, input, state }) {
 *   if (!input.trim()) throw new Error('Enter reviewer instructions.')
 *   const file = { path: 'agents/reviewer/AGENT.md', text: input }
 *   if (name === 'update') {
 *     if (state.instructions === undefined) throw new Error('Create the reviewer first.')
 *     file.previous = state.instructions
 *   }
 *   return {
 *     files: [file],
 *     state: { ...state, instructions: input },
 *     text: 'Saved reviewer instructions.'
 *   }
 * }
 */

/**
 * From a registered project, run `dotvibe plugin <id> <command> [input]`.
 * Save the supervisor instructions, then run `dotvibe plugin review-kit status`.
 * The example prints `agent.saved`.
 * To attach a report, use `dotvibe run plugin RUN review-kit status Passed`.
 * A report can be updated after completion without changing progress.
 *
 * @callback command
 * @since 0.1.0
 * @param {Request} request - The key from `commands` in `name` and remaining CLI arguments joined with spaces in `input`.
 * @returns {Result} Text printed by the CLI and optional state, directory or file changes.
 * @throws {Error} A failed command reports the error and exits with a nonzero status. Undeclared names are rejected before dispatch.
 * @example
 * function command({ state, run, input }) {
 *   if (run && input) return { runData: { ...run.data, report: input } }
 *   return { text: state.last || 'No saves' }
 * }
 */

/**
 * The daemon notifies subscribers after saving an agent or workflow
 * and after explicit run progress commands. After a workflow save, reopening
 * the example view shows `Review: workflow.saved` with the default heading.
 *
 * @callback event
 * @since 0.1.0
 * @param {Request} request - The subscribed event in `name`. The saved document is not included.
 * @returns {Result} Optional state, directory or file changes. The daemon ignores returned text.
 * @throws {Error} A failed subscriber produces a warning. The original save remains committed.
 * @example
 * function event({ name, state }) {
 *   return { state: { ...state, last: name } }
 * }
 */

/**
 * With `context` enabled, **Start** asks for text after checking the
 * workflow requirements. If the manifest declares step fields, at least
 * one saved step must reference the plugin for this call to run. Without
 * step fields the plugin can supply project-wide text.
 *
 * Set **Review focus** to `Tests` on a step titled `Review`, save and
 * click **Start**. The prompt includes `Review — Tests` under `Review kit`.
 *
 * @callback context
 * @since 0.1.0
 * @param {Request} request - Matching steps in `steps`, plus the project settings and plugin state.
 * @returns {Result} Read-only text under the plugin name. Blank text adds nothing.
 * @throws {Error} A handler error or a write request prevents prompt generation.
 * @example
 * function context({ steps }) {
 *   return { text: steps.map(step => step.title + ' — ' + step.fields.focus).join('\n') }
 * }
 */
