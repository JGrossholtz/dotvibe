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
 * @property {Object<string,ConfigurationField>} [configuration] - Declare account fields to add a Configuration link to the installed plugin in Home. Omit or leave empty to hide it.
 * @property {Object<string,string>} [settings] - Project setting labels. Defaults to an empty map. Explicit project deactivation clears only `settings.json`. Profile metadata, instructions and plugin state survive.
 * @property {Object<string,string>} [stepFields] - Step field labels. Defaults to an empty map. Values live in `step.plugins[pluginId]`. Inactive plugin values are ignored on Start and dropped on the next workflow save.
 * @property {Object<string,StepContribution>} [stepContributions] - Optional badge and prompt templates keyed by a declared step field.
 * @property {boolean} [notifications] - Request a notification zone above each saved step. Defaults to false.
 * @property {boolean} [currentStep] - Contribute to Current step in a running or paused run. Defaults to false.
 * @property {boolean} [stepHistory] - Contribute to completed visits in Previous steps and Final step. Defaults to false.
 * @property {string} [launcher] - Set `"codex-cli"` to offer a tracked launch from Start and continuation from Runs with the locally installed Codex CLI. Start runs directly when the saved supervisor model selects this provider and manual start is off. The host checks project approval, ChatGPT sign-in, saved inputs and session identity. It pauses on failed turns. No executable path, flags or callback are accepted. For example, add `"launcher": "codex-cli", "resumeCommand": ["codex", "resume"]` to a manifest with a name and version and export `module.exports = () => ({})` from index.cjs.
 * @property {string[]} [resumeCommand] - An integration can declare the fixed words of a command to reopen a bound chat, e.g. `["chat-cli", "open"]`. Only the enabled integration whose ID matches the recorded provider can supply it. Use 1–16 words of 1–128 ASCII letters, digits, periods, underscores or hyphens. Begin the executable name with a letter or digit. The host appends the session ID as one POSIX shell argument, quoting it when necessary. It hides the command if the ID starts with a hyphen or contains Unicode control or format characters (Cc or Cf).
 * @property {string} [resumeLink] - Add **Open chat** beside the copy action. Requires `resumeCommand`. Any provider for local Codex threads can declare `"resumeCommand": ["codex", "resume"], "resumeLink": "codex://threads/{sessionId}"`. This is the only supported template. Other values fail manifest validation. The host substitutes the bound UUID (8-4-4-4-12 hex digits) and hides the link for incompatible IDs. The browser hands it to the desktop app on the viewing device only when clicked. The command remains available independently.
 * @property {string} [view] - Panel title. Empty or omitted disables the view.
 * @property {ProjectTab} [projectTab] - Show a separate tab in each enabled project. Requires a nonblank `view` unless the plugin supplies `assignments`.
 * @property {Object<string,string>} [actions] - Button labels by action name. Defaults to an empty map.
 * @property {Object<string,string>} [commands] - CLI descriptions by command name. Defaults to an empty map.
 * @property {string} [alias] - Optional CLI shortcut following the plugin ID rules. Exact IDs win. Ambiguous active aliases fail.
 * @property {string[]} [events] - Subscribe to `agent.saved`, `workflow.saved`, `run.started`, `run.advanced`, `run.paused`, `run.resumed` or `run.completed`. Defaults to no subscriptions.
 * @property {Object<string,Model>} [models] - Offline model catalog keyed by model ID. Available only in projects that enable this provider.
 * @property {Assignments} [assignments] - Supply a profile editor and assignment controls. Requires a project tab and the assignment handlers below.
 * @property {boolean} [runData] - Opt into isolated per-run data for explicit calls and run events. Defaults to false.
 * @property {boolean} [context] - Append text to the supervisor prompt on Start. Defaults to false.
 * @example
 * ```json
 * {
 *   "name": "Review kit",
 *   "version": "1.0.0",
 *   "configuration": {
 *     "prefix": { "type": "text", "label": "Review label", "description": "Label above the active review in Runs." }
 *   },
 *   "settings": { "heading": "Panel heading" },
 *   "stepFields": { "focus": "Review focus" },
 *   "notifications": true,
 *   "currentStep": true,
 *   "stepHistory": true,
 *   "stepContributions": {
 *     "focus": { "badge": "{value}", "textColor": "#9c2353", "icon": "M4 12L9 17L20 6", "prompt": "Check {value} before approval." }
 *   },
 *   "view": "Review status",
 *   "projectTab": { "title": "Reviews", "icon": "M4 12L9 17L20 6" },
 *   "assignments": {
 *     "heading": "Reviewers", "create": "New reviewer", "save": "Save reviewer",
 *     "saved": "Reviewer saved", "label": "Seat", "title": "Seats",
 *     "newInstance": "New seat", "instanceName": "Seat name", "add": "Add seat",
 *     "description": "Assign a seat to a review step.", "icon": "M2 12H22",
 *     "textColor": "#116853", "supervisorTextColor": "#5b3fc0"
 *   },
 *   "actions": { "create": "Create reviewer", "update": "Update reviewer" },
 *   "commands": { "status": "Show the last save" },
 *   "alias": "review",
 *   "events": ["agent.saved", "workflow.saved"],
 *   "runData": true,
 *   "models": { "swift": { "name": "Swift", "reasoningEfforts": { "low": "Low" } } },
 *   "context": true
 * }
 * ```
 */

/**
 * Each plugin declares its own fields. Open Home → Plugins → Configuration
 * after installation. The page reads the installed manifest and saves
 * account values without running the plugin or approving any project.
 * Every approved call receives this plugin's values in `request.configuration`.
 * Use `request.settings` for separate project preferences. The daemon keeps
 * values in plain text outside the project. Never store credentials here.
 * Reinstalling from the same source restores declared fields. Home
 * revalidates their types before dispatch and keeps invalid entries
 * editable. Ask the user to correct them before retrying a blocked call.
 *
 * Try the Review kit example. Enter Checklist for Review label and save.
 * Open a run whose current step has the review focus Tests. The
 * `currentStep` example below displays Checklist — Tests.
 *
 * @typedef {object} ConfigurationField
 * @property {string} type - `text` for a single line or `url` for an HTTP or HTTPS address without embedded credentials. Both accept empty text.
 * @property {string} label - Nonblank name displayed above the input.
 * @property {string} [description] - Optional plain text help shown below the label.
 */

/**
 * A nonblank field activates the contribution on its own step. Include
 * a badge, a prompt or both. Each plain text template accepts one optional
 * `{value}` placeholder and up to 4096 characters. The host inserts the
 * literal field value once and preserves the user's editable prompt.
 *
 * @typedef {object} StepContribution
 * @property {string} [badge] - Text on the workflow card or label for an icon above the step.
 * @property {string} [placement] - Defaults to `card`. Use `above` with both `icon` and `badge` to place a labeled icon beside run numbers. Selecting it opens the step inspector.
 * @property {string} [textColor] - Optional `#RRGGBB` color for the badge, its icon and the instruction preview in the step inspector. Omit to use the host colors.
 * @property {string} [icon] - Optional SVG path for the badge, using the same rules as ProjectTab.
 * @property {string} [prompt] - Instructions appended only to this step in manual starts and frozen workflows.
 */

/**
 * The host renders the tab only after project activation. Opening a text tab requests the read-only `view` operation. The host treats the result as plain text.
 * For an assignment editor, the host displays a profile form instead.
 * A profile is the agent's name, instructions and preferences. Only the
 * name and preference keys are visible to assignment handlers.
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
 * [Deactivation](../spec/plugins.md#a-disabled-plugin-contributes-nothing)
 * removes all contributions from the project. The host never depends
 * on a cleanup callback. It discards in-flight results under the old
 * approval and restores the default behavior of each extension point.
 *
 * Opening the panel dispatches a `view` request. Opening an assignment
 * editor uses the narrower requests described below.
 *
 * @callback Handler
 * @since 0.1.0
 * @param {Request|AssignmentRequest} request - A snapshot of this plugin's data in one project.
 * @returns {object|Promise<object>} The daemon awaits the handler and validates the result for the requested operation.
 * @throws {Error} Throw or reject with a useful message. The daemon stops the process after 2.5 seconds and limits output to 512 KiB. It rejects invalid results and discards results if project approval changed during the call.
 * @example
 * module.exports = request => {
 *   const handlers = { view, action, command, event, context, notifications, currentStep, stepHistory, editor, profile, resolve }
 *   return handlers[request.type](request)
 * }
 */

/**
 * The provider is identified by the plugin ID. Use stable IDs across releases.
 * The manual startup prompt omits preferences. dotvibe supplies Default.
 *
 * @typedef {object} Model
 * @property {string} [cliModel] - Optional CLI model name for launcher plugins. Use up to 128 ASCII letters, digits, periods, underscores and hyphens, beginning with a letter or digit. Defaults to the catalog key.
 * @property {string} name - Model label within this provider.
 * @property {Object<string,string>} reasoningEfforts - Supported effort IDs and labels. Use an empty object for a fixed effort.
 */

/**
 * The daemon supplies every field. Treat the request as read-only.
 *
 * @typedef {object} Request
 * @property {string} type - One of `view`, `action`, `command`, `event`, `context`, `notifications`, `currentStep` or `stepHistory`.
 * @property {string} name - Declared action, command or event name. Empty for other operations.
 * @property {string} input - Action or CLI text. Defaults to empty text.
 * @property {string[]} [args] - Original CLI arguments in order for command calls. Empty strings and spaces are preserved.
 * @property {object[]} [assignments] - Commands of the enabled assignment editor receive `stepId`, `instanceId`, `agent`, optional session `name` and `fields` for each assignment. The fields map contains only this plugin's saved step values, including explicit overrides. It defaults to `{}`. Run commands use the frozen workflow. No provider session IDs are included.
 * @property {Object<string,string>} [configuration] - Account values for this plugin across approved projects. Initially `{}` for plugins declaring fields. Absent otherwise.
 * @property {Object<string,string>} settings - Saved project values by setting key. Initially empty.
 * @property {JsonValue} state - This plugin's last saved value in this project. Initially `{}`.
 * @property {Step[]} steps - Matching steps for context, all saved steps for notifications, the single frozen step for currentStep or recorded visits for stepHistory. Otherwise empty.
 * @property {number} [visit] - Current visit number for currentStep and calls with `run`. Starts at 1 for the first recorded step. On `run.advanced` this is the newly entered visit. After completion it is the final visit. Absent for older completed runs without recorded visits.
 * @property {object[]} [runs] - Notifications receive `id`, `number`, `title`, `status` and `currentStep` for running and paused runs matching the saved workflow. Ordered by run number.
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
 * Ordinary context handlers see only matching steps. An assignment
 * editor sees all saved steps, including steps assigned to `primary`.
 *
 * @typedef {object} Step
 * @property {string} id - Workflow step ID.
 * @property {string} title - User-entered title.
 * @property {string} [instance] - Stable workflow instance ID for the assignment editor only.
 * @property {Object<string,string>} fields - This plugin's saved values by step field key.
 * @property {number} [visit] - Only for stepHistory. Stable visit number in this run, even if a step repeats.
 * @property {string} [transitionId] - Only for stepHistory. The exit taken on this visit.
 * @property {string} [completedAt] - Only for stepHistory. ISO timestamp of the exit.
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
 * Reject empty components, `.`, `..`, backslashes, colons, ASCII control
 * characters U+0000 through U+001F and components ending in a dot or space.
 * Absolute paths, symbolic links, duplicate file targets and conflicting
 * file and directory paths are invalid. The host reserves the top-level
 * `.vibe` and `skills.md` names, `agents/project/` and all other plugins'
 * directories. Under `plugins/<your-id>/` it reserves `settings.json`,
 * `agents.json` and `state.json`. These checks ignore case. Never use
 * `agents` or `plugins/<your-id>` as file targets.
 *
 * Existing files must be regular files of at most 2 MiB. The separate
 * 512 KiB handler output limit covers the entire serialized response,
 * including every `previous` and `text` value. The daemon checks the
 * batch before writing. Each file is replaced atomically.
 *
 * @typedef {object} FileWrite
 * @property {string} path - Relative file name, for example `agents/reviewer/AGENT.md`.
 * @property {string} text - Full new UTF-8 content.
 * @property {string} [previous] - Omit to create. To update, match the exact prior text, including line endings. A mismatch or a missing original causes a conflict.
 */

/**
 * The project panel requests the view declared by `view` when it opens
 * or refreshes. The initial text in this example is `Review: No saves`.
 * Runs requests the same view with `request.run` for plugins that declare
 * `runData: true`. Return empty text to hide a contribution.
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
 * When the host supplies `request.run`, the handler may also return
 * `runData` for that run. Use the command example for a CLI entry point.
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
 * In a registered project, `dotvibe plugin` lists enabled commands.
 * Use `dotvibe plugin review` to list this plugin's commands or
 * `dotvibe plugin <id-or-alias> <command> [arg...]` to invoke one.
 * Save the supervisor instructions, then run `dotvibe plugin review-kit status`.
 * The example prints `agent.saved`.
 * To attach a report, use `dotvibe run plugin RUN review-kit status Passed`.
 * Both command forms print the handler's `text` directly. A handler
 * returning a JSON string produces JSON on stdout. Parse it once.
 * An omitted `text` produces a blank line.
 * The example saves a run summary and a separate result for the current
 * visit. Update the report before advancing to the next step. After
 * completion the same command updates the final visit and the summary.
 *
 * @callback command
 * @since 0.1.0
 * @param {Request} request - The key from `commands` in `name` and separate arguments in `args`. For compatibility `input` joins those arguments with spaces.
 * @returns {Result} Text printed by the CLI and optional state, directory or file changes.
 * @throws {Error} A failed command reports the error and exits with a nonzero status. Undeclared names are rejected before dispatch.
 * @example
 * function command({ state, run, visit, input }) {
 *   if (run && input) {
 *     const runData = { ...run.data, report: input }
 *     if (visit) runData.results = { ...run.data.results, [visit]: input }
 *     return { runData }
 *   }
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
 * workflow requirements. If a regular plugin declares step fields, at least
 * one saved step must reference the plugin for this call to run. Without
 * step fields the plugin can supply project-wide text.
 * Tracked starts call this handler again at `run begin`. Return stable
 * text for unchanged inputs. A change to the text or delegated editor
 * invalidates a copied prompt. While running, the host locks the
 * contributing plugins' settings and activation until pause or completion.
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
 *   return { text: steps.filter(step => step.fields.focus)
 *     .map(step => step.title + ' — ' + step.fields.focus).join('\n') }
 * }
 */

/**
 * Declare `currentStep: true` to add information to Current step when
 * someone opens or refreshes a running or paused run in Runs. This is
 * independent of the project view. The example shows the review focus
 * saved when the run started. Without a focus it adds nothing.
 *
 * A plugin owning the frozen assignment can return `{ sessionCommand: true }`
 * to request the integration's `resumeCommand` and optional `resumeLink`.
 * The same rule applies to each visit returned by `stepHistory`.
 * The host keeps the bound ID out of plugin requests and never executes
 * the command. An unavailable integration or binding adds nothing.
 *
 * @callback currentStep
 * @since Unreleased
 * @param {Request} request - One step with its ID, title and your frozen fields, project settings and state. Only `runData: true` adds your own run data.
 * @returns {object} Optional plain `text` beneath the progress note and optional `sessionCommand` flag. With no text or available command the contribution stays hidden.
 * @throws {Error} Read-only. The host rejects writes, invalid text, changes to approval and results for a run that moved during the call.
 * @example
 * function currentStep({ steps, configuration }) {
 *   const focus = steps[0].fields.focus
 *   const label = configuration.prefix || 'Review focus'
 *   return focus ? { text: label + ' — ' + focus } : {}
 * }
 */

/**
 * Set `stepHistory: true` to receive a single read-only request for all
 * completed visits, oldest first, when someone opens or refreshes a run.
 * The host skips empty histories. It places each returned item under
 * its visit in Previous steps or Final step. Use the visit number to
 * distinguish retries, even if their step and transition IDs match.
 * The command example records each result in `run.data.results`.
 *
 * @callback stepHistory
 * @since Unreleased
 * @param {Request} request - Each entry in `steps` has a visit number, step ID, title, your frozen fields, transition ID and completion time. Only `runData: true` adds your own run data. The host withholds notes, prompts and conversation IDs.
 * @returns {object} Optional `items` array. Each item must have a recorded `visit` and may include plain `text` or `sessionCommand: true` under the same ownership rules as currentStep. Omit a visit to show nothing.
 * @throws {Error} The host rejects writes, duplicate or unknown visits, invalid items, and changes to approval or progress during the call.
 * @example
 * function stepHistory({ steps, run }) {
 *   const results = run.data.results || {}
 *   const items = steps.filter(step => results[step.visit])
 *     .map(({ visit }) => ({ visit, text: results[visit] }))
 *   return { items }
 * }
 */

/**
 * A notification belongs to the calling plugin's zone above one step.
 * Supply at least one of `shape`, `icon` or `text`. Both paths use the
 * same 24 by 24 coordinate system. The icon is drawn over the shape.
 *
 * @typedef {object} StepNotification
 * @property {string} stepId - Stable ID of a saved step.
 * @property {string} label - Accessible name and hover text, up to 512 characters.
 * @property {string} [runId] - Open a matching run currently on this step. Omit to open the step inspector.
 * @property {string} [shape] - Filled SVG path, using the same rules as ProjectTab.
 * @property {string} [shapeColor] - Fill in `#RRGGBB`. Defaults to the text color.
 * @property {string} [icon] - Stroked SVG path, using the same rules as ProjectTab.
 * @property {string} [text] - Plain text beside the symbol, up to 32 characters.
 * @property {string} [textColor] - Text and icon color in `#RRGGBB`. Defaults to the host accent.
 */

/**
 * Declare `notifications: true` to fill your plugin's zones above
 * workflow steps. Return an empty array to leave them empty. The host
 * can reuse a result while the inputs are unchanged. This example
 * draws a check inside a triangle on each step with a review focus.
 *
 * @callback notifications
 * @since Unreleased
 * @param {Request} request - Saved steps with your fields, matching runs, settings and project state.
 * @returns {object} An object with an ordered `notifications` array of StepNotification entries.
 * @throws {Error} Writes, unknown fields, invalid paths or colors and unmatched step or run IDs invalidate this plugin's response.
 * @example
 * function notifications({ steps }) {
 *   return { notifications: steps.filter(step => step.fields.focus).map(step => ({
 *     stepId: step.id, label: step.fields.focus.slice(0, 512),
 *     shape: 'M12 2L23 22H1Z', shapeColor: '#116853',
 *     icon: 'M8 15L11 18L16 12', textColor: '#ffffff'
 *   })) }
 * }
 */

/**
 * One enabled plugin can supply the assignment editor in a project.
 * dotvibe renders the controls and handles user edits to the instruction
 * files. The package supplies these labels and the fields returned by
 * `editor`. A separate `view` can still supply a text panel in Plugins.
 *
 * @typedef {object} Assignments
 * @property {string} heading - Profile list heading.
 * @property {string} create - New profile button.
 * @property {string} save - Save profile button.
 * @property {string} saved - Confirmation message.
 * @property {string} label - Step selector and singular instance label.
 * @property {string} title - Instance section and plural label.
 * @property {string} newInstance - New instance button.
 * @property {string} instanceName - Name input label.
 * @property {string} add - Confirm creation button.
 * @property {string} description - Help text above the list.
 * @property {string} icon - SVG path for a secondary owner on the profile and step. The supervisor uses the tab icon.
 * @property {string} [textColor] - Optional `#RRGGBB` color for the assignment marker and owner link in Workflow. Defaults to the host colors.
 * @property {string} [supervisorTextColor] - Override `textColor` for sessions owned by the supervisor. Use `#RRGGBB`.
 */

/**
 * Assignment handlers cannot request writes. They never receive
 * instruction text, conversation IDs or the daemon's authorization data.
 *
 * @typedef {object} AssignmentRequest
 * @property {string} type - Operation name.
 * @property {Object<string,string>} [configuration] - This plugin's account values when it declares configuration fields.
 * @property {Object<string,string>} settings - This plugin's project settings.
 * @property {object} [profiles] - For editor and profile, a map from stable IDs to saved names and preference keys.
 * @property {object[]} [providers] - For editor and profile, enabled providers with id, name and models.
 * @property {string} [id] - Profile being saved, including `project` for the supervisor.
 * @property {string} [name] - Trimmed display name submitted by the user.
 * @property {Object<string,string>} [values] - Draft preferences from the form.
 * @property {string} [stepId] - Current step from the frozen workflow for `resolve`.
 * @property {string} [instanceId] - Assigned workflow instance for `resolve`.
 * @property {boolean} [bound] - Whether that instance already has a conversation in this run.
 */

/**
 * The host adds Name and Instructions, keeps drafts local and uses
 * the file revision when saving. Each field adds a select with Default.
 * A `model` field grouped by `provider` lets the host offer Start manually
 * on the supervisor. The host disables that field and its dependent
 * choices in manual mode and preserves their saved values. The host
 * manages `start-manually` on the supervisor separately from plugin metadata.
 *
 * @typedef {object} ChoiceField
 * @property {string} key - Unique preference key other than `name`.
 * @property {string} label - Field caption.
 * @property {object[]|object} options - Array of choices with string value, label and optional group. For a dependent field, map each parent value to an array.
 * @property {string} [groupKey] - Split `group/item` into a group preference and the ordinary field value.
 * @property {string} [dependsOn] - Key of an earlier independent field. Changing the parent clears an incompatible choice.
 * @property {boolean} [stepOverride] - Set to true to offer the same choices in the step inspector. Default uses the saved profile and removes the step value. An explicit selection writes `step.plugins[pluginId][key]`. Use a single value without `groupKey`. Its key cannot also be a `stepFields` key or a parent for another choice. Defaults to false.
 * @property {string} [empty] - Warning for an empty list.
 * @property {string} [unavailable] - Message for a previously saved choice.
 * @property {string} [waiting] - Hint when no parent is selected.
 * @property {string} [fixed] - Hint for a parent with no choices.
 * @property {string} [reset] - Confirmation after clearing an incompatible choice.
 */

/**
 * Supply the profile form for this project. The installed package can
 * build choices from `providers` without inspecting project files.
 *
 * @callback editor
 * @since Unreleased
 * @param {AssignmentRequest} request - Profiles, providers and settings in the approved project.
 * @returns {object} An object with an ordered `fields` array of ChoiceField entries. Use an empty array for just Name and Instructions.
 * @throws {Error} Missing approval, invalid fields or a write request prevent rendering.
 * @example
 * function editor() {
 *   return { fields: [{ key: 'specialty', label: 'Specialty', stepOverride: true,
 *     options: [{ value: 'tests', label: 'Testing' }] }] }
 * }
 */

/**
 * Validate a single edit. The daemon checks the file and settings again
 * before saving the exact instructions the user submitted.
 *
 * @callback profile
 * @since Unreleased
 * @param {AssignmentRequest} request - The profile ID, proposed name and values, saved profiles, providers and settings.
 * @returns {object} An object with `metadata`, a map of string preferences. The daemon saves the user's name separately.
 * @throws {Error} Throw to reject an edit. A stale revision, a reserved name key in metadata or a write request prevents saving.
 * @example
 * function profile({ values }) {
 *   if (values.specialty && values.specialty !== 'tests') throw Error('Unknown specialty.')
 *   return { metadata: values.specialty ? { specialty: values.specialty } : {} }
 * }
 */

/**
 * For an assigned step, `dotvibe run resolve RUN STEP` calls the owning
 * plugin. Only the daemon can attach the stored conversation ID and the
 * frozen instructions to the response. The supervisor handles `primary`.
 * The host includes this protocol in Start even without `context`.
 * For `create`, the supervisor records the conversation with
 * `dotvibe run bind RUN INSTANCE PROVIDER SESSION` before the first
 * `dotvibe run advance RUN EXIT`. For `resume`, reuse the exact binding.
 * Use `context` to explain any tool-specific delegation instructions.
 *
 * @callback resolve
 * @since Unreleased
 * @param {AssignmentRequest} request - Step ID, instance ID and binding status from the current run.
 * @returns {object} Return `action` set to `create` on first use or `resume` for a bound instance.
 * @throws {Error} Throw to stop resolution. A conflicting action, revoked approval or concurrent run change invalidates the response.
 * @example
 * function resolve({ bound }) {
 *   return { action: bound ? 'resume' : 'create' }
 * }
 */
