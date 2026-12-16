# dotvibe

**Design 0.8 · December 12, 2026 · US English**

**[Resume development in Codex](START_HERE.md)** · [Task index](.vibe/planning/index.md) · [Spec and test links](.vibe/planning/spec-index.md) · [Seed conventions](.vibe/planning/record-format.md)

Open [dotvibe.html](dotvibe.html) for the offline project reader. Open **Release plan** to browse the four groups. Use [Agent context](dotvibe.html#context) to explore what happens when a test fails, the worker changes or an independent review begins. The seven examples are computed from [the reference policy](tools/session_policy.py). They run without a model. Open [the linked ticket](dotvibe.html#DV-034) or [the session specification](dotvibe.html#SPEC-CTX-001) directly.

The files under [`.vibe`](.vibe/project.yaml) describe the development of dotvibe itself. They include 19 specifications, 24 epics, 141 tasks, 145 agentic cases and 117 related procedures. The reader is a generated snapshot. The project is still in design and development. No product release has shipped.

## Set up a local Git project

Build the CLI from this checkout with Node.js 24 and `npm ci && npm run build`. Replace `PROJECT` with the path to a Git working tree that has at least one commit. Start with the preview.

```sh
node dist/apps/cli/dotvibe.js init --repo "PROJECT"
node dist/apps/cli/dotvibe.js init --repo "PROJECT" --apply
node dist/apps/cli/dotvibe.js doctor --repo "PROJECT"
```

Check the proposed branch and file list. Setup includes a standard workflow, a manual prototype route, type mappings and four agent profiles with unconfigured runners. Review these project files before authorizing any execution. `--apply` creates missing files and preserves custom content. Omit `--install` to skip installation. To request a global npm installation of one missing runner, add `--install codex` or `--install claude` to the apply command. Run the displayed sign-in command separately when ready. Doctor checks local tool versions, storage access and configured model selection. Use `doctor --check-auth` to request account and GitHub checks, which may contact those services. Warnings leave local features available. See the [setup contract](.vibe/docs/detailed_design/contracts.md#5-cli-for-people-and-agents) for details.

### Linux project storage

Run `dotvibe paths` from the main checkout to see the locations used by this project. The installed CLI resolves them automatically. Linked worktrees share the same key. Other clones use separate keys. Under each [XDG base directory](.vibe/docs/specs/linux-storage.md), look for `dotvibe/projects/<name>-<hash>`.

- `~/.config` holds worker, project registry and sandbox settings.
- `~/.local/share` holds `runtime.sqlite`, provider data, worktrees, audit checkouts and artifacts.
- `~/.local/state` holds logs and the private runtime fallback. A suitable `XDG_RUNTIME_DIR` holds the worker connection file.
- `~/.cache` is reserved for disposable data.

Absolute XDG overrides are honored. Keep the bases separate. Existing workers can still use their original `--home` or `DOTVIBE_HOME` with `runtime/runtime.sqlite`. The flag takes precedence. There is no implicit migration. Moving the repository changes its key.

### Restart an onboarding trial

From the main checkout of an initialized Linux project using the default paths, run `dotvibe-reset` (Python 3.9 or later and the installed CLI on PATH). Finish any running work first. This command immediately stops the project worker, backs up untracked knowledge and local state under `$XDG_STATE_HOME/dotvibe/backups` (default `~/.local/state/dotvibe/backups`), retires clean merged audit worktrees, initializes the project and starts a fresh worker. It prints a private owner link. Keep the backup private. It can contain provider state.

The script refuses tracked knowledge, unmerged or modified audit work and other managed worktrees. If interrupted after backup begins, check the printed backup directory before retrying. It preserves local source edits and never resets Git history. Use `dotvibe view --allow-spec` to reconnect without resetting.

### Review an existing project

After setup, start the worker and keep that terminal open. In a second terminal, open a private viewer with the same project and worker home.

```sh
dotvibe start --repo "PROJECT"
# In another terminal
dotvibe view --repo "PROJECT" --allow-spec
```

### Configure agent access

The first owner view of a new project opens **Configuration → Project init → Agent sandbox**. On Linux, select trusted PATH entries such as `/usr/bin` for Git and common commands. Optionally add absolute directories, one per line. **Save sandbox** stores these settings on the worker. Reopen them under **Configuration → Agents**. Saving does not start an analysis.

Agents can inspect the complete checkout and common Git directory, including old revisions and files outside the inventory filters. Check for secrets before granting access. The worker runs Codex shell requests offline through Bubblewrap with read-only mounts and a fresh writable `/tmp` per command. Claude review uses read tools. The worker retains Git writes and approval gates. Ticket checkout names use the title and stable ID. A local submodule must be available at its pinned revision. See the [commit guide](templates/agents/commits.md).

### Discover architecture and functional requirements

On **Project init**, select locally available submodules. Use **Check Codex models** and **Enable model** if the worker has no model. Save the analyst model and reasoning effort. **Analyst instructions** lets you edit the shared role and project instructions and preview the two phases.

Choose **Review analysis**. Check **Analyze the full worktree with sandboxed commands**, the target revision, branch and directory. **Start analysis** sends evidence to the model and can consume quota. The analyst maps the system and the main functional requirements first. It then reads the saved overview and explores one parent at a time. Follow progress on **Project init**. Open **Specs** after completion to browse domains, parent goals, child outcomes and source citations. Inspect the UML, protocols and test evidence in the displayed audit worktree under `.vibe/docs`. Review accuracy before adopting any drafts.

### Filtered batch analysis and previous runs

Leave the sandbox unconfigured or clear the full-worktree checkbox in the review to use the filtered batch path described below.

Choose **Review existing project** on the board or **Configuration → Project init** at any time. Review the detected categories, select locally available submodules and search for missed paths. Choose a category in a file row to link that original path. Clear **Include in analysis** for files that must stay local. Save the configuration. Paths and exclusions live in the knowledge store. Use **Configuration → General** to choose separate conversation and code languages for this project on this worker. Changing them does not translate existing files or the viewer.

Local discovery makes no model calls. On a Linux worker with bubblewrap and a trusted Codex executable, choose **Set up analysis → Check Codex models** to inspect the account and model catalog. Choose an advertised model, then **Enable model** to save it on this worker. A new connection uses the local CLI login and network access. No source is sent during account setup. An existing offline or explicitly disabled runner keeps its restrictions. You can also edit worker.yaml as described below and restart the worker. No ticket profile change is needed.

Open **Configuration → Project init → Analyst instructions** to edit the project brief and **Shared role** for all phases. Select **Reading**, **Comparison** or **Consolidation** to edit that phase. **Preview full prompt** shows the combined text including the worker’s fixed evidence and response rules. **Restore default** resets the selected section in the editor. **Save instructions** writes all changed sections to `.vibe/agents/project_init.agent.md` without starting a run. **Instructions for this run** shows the text pinned to the current or completed job. A later edit applies to the next analysis or consolidation. Comparison progress counts completed groups of two or three reports.

In **Configuration → Project init**, choose the Codex model and reasoning effort and select **Save analyst settings**. The project reuses these defaults for the next analysis review. Use **Manage Codex models** to enable another model offered by the connected account.

1. Under **Configuration → Project init**, choose **Review analysis**. Check HEAD, the selected module commits, the eligible file list, branch and worktree. Check for secrets yourself. Automatic detection is incomplete. Only start if you can share all included committed text with Codex. The check can consume significant quota. **Include Git history** is checked by default. Clear it for a file-only analysis.
2. **Start analysis** reads the committed files in batches. Watch the sidebar for the file count and then the number of comparisons. Open **Configuration → Project init** to inspect the current paths, exclusions and recent provisional findings. The view can close while the worker runs. Pause and resume in Configuration. After an interruption review the inputs before resuming. Changes to a checkout, provider or selected scope can require a new run.
3. Review the draft specification, architecture, findings, test marker map and possible technical backlog ticket in the displayed worktree. No native test is edited or run. Files are left uncommitted for review. The original board will see the ticket only after adoption. For external knowledge stores, explicitly transfer the reviewed artifacts into that store.

For a clean comparison, choose **Run consistency check** and review the model, **Reasoning effort**, revisions and file list. The worker checks the selected effort against the connected model before inference. A new run uses a separate branch, worktree and empty report cache. **Resume analysis** continues the same run with its selected effort and prompt. A changed prompt requires a new analysis.

The [project analyst instructions](packages/core/audit-prompt.ts) separate observations from functional requirements. The worker reads source first, compares the findings and asks the analyst to group evidence by observable outcome. Only proposals citing in-range implementation observations can receive a draft ID. Review the counts in Configuration and compare the requirements with the source locations. The trace retains every distinct observation, including technical details and unsupported locations. Matching coordinates alone cannot establish correctness or test coverage.

Choose **Consolidate findings** after a completed analysis to revisit its saved observations. Review the original commit, the selected model and the new worktree before starting. The file access checkbox lets the analyst search and read native tests, sources and documentation at the original reviewed revisions during all phases. Clear it to limit consolidation to saved observations. To revisit tests omitted during setup, open **Review previously omitted files**, choose **Include omitted tests** and check the paths. This grants access to the selected files only for this consolidation. Private paths, suspected secrets and binaries remain blocked. Proposed test references are unverified. Review possible gaps in one draft backlog ticket. This uses provider quota and keeps the original drafts intact. The original trace holds the file and history maps. Keep it alongside the new trace. A new consistency check replaces the current checkpoint, so consolidate before starting another analysis.

**Browser preview** is optional on Linux with bubblewrap and a Chromium distribution. Set `DOTVIBE_BROWSER` to its executable before starting the worker if detection fails. Choose one static or Vite app when reviewing file access. The analyst can replay local interactions and receive screenshots and visible text. For Vite, install the app's dependencies separately before the review. The extra build checkbox admits filtered or omitted code, styles and public asset images to the local preview. Only use it with trusted code and dependencies after checking what the app may display to Codex. The preview has no external network, production login or live backend. An unavailable screen does not imply a missing feature.

For multi-project drafts, start with the project index under `.vibe/docs/specs`. Follow its links to selected Git modules and top-level packages. Shared outcomes have one definition in the index. The subproject documents point back to it. In **Specs**, expand a document to browse its functional areas.

New drafts use readable markers such as `[SPEC-0013-DEVICE-MANAGEMENT.FIRMWARE-UPDATE]` and `[REQ-0143-DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY]`. Search by the complete marker or its stable key. Use `git grep -F '[REQ-0143-'` to find tracked references across a rename. Keep the assigned number when editing a path. Git trailers and YAML links can use `REQ-0143`. Preview a native test reference with `dotvibe trace mark REQ-0143 tests/update.test.ts` before adding `--apply`. Legacy markers keep working. Consolidate a saved analysis to generate a separate numbered draft.

With history enabled, Configuration shows how many reachable commits changed the reviewed files and how many still account for current lines. Each repository has its own counters. The analyst receives local commit numbers, change counts and current line ranges alongside smaller batches of committed text. This can take more time and quota. The history pass sends no commit messages, author details or older file versions. **Partial history** flags an incomplete local history or missing evidence.

In the draft worktree, open `.vibe/trace/audit-*.yaml`. For a file, look up each `changes[].commit` in the matching repository's `history[].commits` list, counting from 1. The root is `.`. Each pair in `lines` gives the first and last current line, inclusive. Use `git show COMMIT` in that repository to check intent locally. A merge can repeat earlier edits. A change count cannot establish how many distinct requirements exist or whether a test verifies them.
4. **Run consistency check** prepares a new branch and replaces the previous resume point. Earlier worktrees remain available. Uncommitted files, external knowledge without a source blob, links, binaries, suspected secrets and files over 8 MiB are outside the analysis. Check the coverage report before drawing conclusions.

### Use the eleven-stage board

On a standard version 4 project with no pending workflow edits, open **Configuration → Review 11 stages**. Inspect the proposed workflow, then choose **Publish for new tickets** to activate it locally. Existing tickets keep their pinned workflow. Canceling the review leaves a private draft. Review it again or discard it in workflow settings.

The columns follow Backlog → Spec → Architecture → Test definition → Development → Review → Global tests → Human validation → Merge → Deploy → Done. Abandoned stays separate. Development includes fixes and the project's required checks. Configure your own `project.checks` action before using that gate. Use **Stage actions** to record test definitions, full-suite evidence or a failure that returns to Development. Deployment is a manual confirmation after local integration. No Print Studio code, checks, push or deployment script is installed.

### Keep knowledge outside the source checkout

Use a separate worker directory when comparing modes on the same clone. Pick one registration per clone and worker. The default is Embedded. For External Local, choose the actual directory where tickets should live. For External Git, first prepare an independent Git checkout with the desired documentation branch active, then select its `.vibe` directory.

```sh
node dist/apps/cli/dotvibe.js init --repo "PROJECT" --storage external-local --knowledge "NOTES" --home "WORKER"
node dist/apps/cli/dotvibe.js init --repo "PROJECT" --storage external-git --knowledge "DOCS/.vibe" --home "OTHER-WORKER"
```

Repeat the chosen command with `--apply`. Later commands need only the same `--repo` and `--home`. Run `doctor` and compare the reported paths with the actual folders. Read `project.yaml` and `tickets/<id>/ticket.md` directly from the selected directory while offline. No submodule, staging, commit or push is involved. External Git currently supports ticket records. Opening a trial there also requires paired worktree preparation.

### Language and portable output

The viewer requests the browser's language. In the CLI, pass `--locale fr-CA` or set `DOTVIBE_LOCALE`. The explicit option takes precedence. US English is the only supported language in R1. An unavailable locale falls back to English. Run `ticket list` for a readable count or `ticket list --json` for the same stable fields regardless of language. Workflow exports preserve technical IDs and do not include translated labels.

Run `npm run check:catalog` to check the [US English messages](locales/en-US.json) and their named parameters before a build. See [ADR-15](.vibe/docs/arch/adr-15-localization.md) for the fallback order and formatting rules.

## Inspect a local worker

Use `start` in a foreground terminal and keep it open. Use the same worker root in another terminal for `status` and `stop`.

```sh
node dist/apps/cli/dotvibe.js start --repo "PROJECT" --home "WORKER" --capability test-bench --offline
node dist/apps/cli/dotvibe.js status --home "WORKER" --json
node dist/apps/cli/dotvibe.js stop --home "WORKER"
```

The worker listens on an ephemeral port at `127.0.0.1`. Its ID and declared capabilities persist under `WORKER/worker.yaml`. Restart with `--offline` to skip optional executables and use local records. The remote state stays stale until a successful refresh is available. Model declarations and equipment names grant no permissions. The private runtime directory contains the local access grant. Keep it outside Git. Node may report an experimental warning for its built-in SQLite module.

## Work in a ticket

Open a card to read the original request on the left. The ticket heading shows the stage beside the ticket type. The assigned agent and ticket status appear above the conversation. A separator marks each stage visit in the conversation, including returns. Approved decisions stand out beside their reviewed context. Choose **View approved commit** to inspect the exact diff when the decision recorded a commit. Hover over the agent name or focus it to see the runner, model, effort, and session policy. Hover over the short ticket reference to see the full ID. Expand the specification answers where available. Follow a specification, architecture definition, validation artifact or commit to inspect it separately. The branch and target version appear with the request. The regular project viewer loads Git history on **Show commits**. Print Studio lists the commits as each stage finishes. Select a commit to view the diff. Press Escape to return to the ticket.

The right side shows the current stage, agent activity, conversation and available actions. The position counts the stages in the saved route, including Backlog and Done. It follows the ticket back after a correction. On a small screen, use **Ticket info** and **Current stage** to switch views without losing a draft.

## Choose agents and stage prompts

New projects include **Spec analyst**, **Developer**, **Reviewer** and **Integration and deployment manager**. Their Markdown files and the shared [dotvibe guide](templates/agents/agent.md) live under [templates/agents](templates/agents). Setup copies them and [stage tasks](templates/stages) into the project knowledge store. No account or model is selected by default.

Open **Configuration → Agents → Agent files**. Choose **Shared instructions** to edit the guide or select a profile to edit its role. Older projects can use **Add missing defaults** to fill missing profiles, guidance and stage tasks without changing existing assignments or instructions. In Kanban, use a column's gear to edit its stage task even before assigning an agent. The editor saves a new Markdown revision and updates its reference. Repeating setup preserves custom files.

Open **Configuration → Agents → Sessions**. Each agent has a default session for each ticket. Drag a stage into a session. You can also select its handle, then choose **Place here** at the destination. **New session** adds a separate conversation for that agent. **Reasoning effort** on a stage overrides the profile default for that stage. Open **Steps without an agent** to drag an unassigned step or select it to edit its settings.

In a regular project, choose any saved profile for any stage. For example, drag **Validation** into the session containing **Spec**, or select **Validation**, choose **Spec analyst** and select the session containing **Spec**. Save the stage prompt. Choose **None** to remove an optional advisor. A profile still needs a configured runner and model. The fixed Print Studio exercise has its own role constraints.

On a prepared ticket opened with `dotvibe view --allow-spec`, enter an optional question in the composer, then choose **Ask for advice**. Check the model, session, candidate commit and input. **Continue from Spec** means the worker verified the original conversation. **Send to agent** requests a read-only opinion. The reply appears in the discussion and the local run log. Approval remains a separate human action. The regular advice runner currently supports Codex. Assignment alone cannot run checks, merge, deploy or reopen a ticket.

Use **New agent** above the table in **Agent files**. Choose a starting role, name the agent, edit its Markdown and select a model. The new profile can stay unassigned. In Print Studio, choose **Shared author** to let Spec, Architecture and Development share a conversation. Test definition starts with its own author. To reuse the architecture conversation, drop Test definition into the Technical designer’s Architecture session. Independent review always starts fresh. Use the Kanban gear to edit the stage prompt.

- Open the **Model** picker to see the choices reported by the configured Codex or Claude Code installation. Use **Refresh models** after switching accounts or updating the installation. Where the catalog reports reasoning efforts, the picker shows the model's choices. **Allow this model on this worker** adds the selected model to the worker's local allowlist. Project agent access still controls which ticket content reaches the provider.
- Choose an **Agent**. To give one stage different settings, choose **Duplicate agent** and name the copy. A shared profile shows all affected stages. Select a model allowed by the local worker. **Model default** leaves effort to the runner. Codex checks requested effort against its model catalog before starting a turn.
- The agent receives the shared guide, its role and the stage task. **agent.md** defines its reusable role. **Stage prompt** adds the project rules and expected output for this step. In Spec, check that each proposed ticket explains who benefits and how to verify the result. For a bug, look for a reproducible defect and a regression check. **Agent files** also lists profiles that are currently unused. Keep personal information, credentials and executable paths out of both fields.
- Choose **Fresh on entry** or **Resume on return** for an author. In the regular workflow, **Fix** can also **Continue from Development** when both use the same compatible developer. Replies in Spec stay together during that visit. Independent review always starts fresh. In Print Studio, Human validation continues the developer who made the current change.
- In a regular project, choose **Save**. The next agent session uses the saved defaults, including on an existing ticket. Conversations already in progress keep their original instructions. Edited Markdown is versioned under `.vibe/agents/revisions/`. Route and gate changes still require workflow review.
- In Print Studio, **Save changes** applies the defaults to discussions that have yet to start. Settings live under `agents/` beside the sample project. The authorization screen lets you inspect the model, effort and custom instructions again. Saving alone never calls a provider. The offline practice scripts do not interpret natural language instructions.

## Try Print Studio

Use a fresh private folder for this exercise. After building, start the worker in a terminal and keep it open.

```sh
node dist/apps/cli/dotvibe.js lab --home ../my-print-lab
```

Open the private single-use link within two minutes. Use `lab view --home ../my-print-lab` in another terminal for a new tab. Stop with Ctrl+C or `lab stop --home ../my-print-lab`. Restart with the original command and folder. Keep the project and worker together. Never share the link. The local rule-based agents use no provider or network account.

1. Open **Choose a paper size and margins** in Backlog. Choose **Start specification**. The history icon opens **History** with the branch and worktree. The local analyst starts automatically when the ticket enters Spec.
2. Send **A5** and then **10 mm** to the analyst. Try **A4** to revise the same proposal. The print example understands Letter, A4, A5 and integer margins from 1 to 50 mm. Find the dimensions in **History**. **Internal note** has no effect on the proposal.
3. Choose **Review diff** to compare the changed requirements. Press Escape to return to the conversation with your draft intact. **Approve & commit Spec** in the review window creates the first local commit and opens Architecture. Open **Review diff** again. Choose a block or **IF-PAGE**, edit its description and select **Update architecture**. Review the updated proposal before **Approve & commit Architecture**. That decision creates the second commit and hands both revisions to Test definition. In **History**, select either commit ID to read its exact changes.
4. After Architecture, follow **Test definition** and **Development** automatically. In **History**, expand the initial failing run, inspect the test commit, then expand the focused result on the new implementation. The unit, integration and system checks exercise this change only. A passing tree becomes a code commit.
5. To practice a correction, create another local task. Choose **Contradictory test** or **Failed first implementation** under **Ticket details** → **Practice case** before starting. Close the window with Escape. Check that the test-only fix includes the rationale or that the failed implementation attempt has no commit. The next developer visit reuses its own local context.
6. Each independent review reads the approved criteria, design, candidate diff, permitted source and focused results in a new restricted process. Try **Design review finding** and inspect the revised IF-PAGE contract before a second Architecture decision. **Missing system test** and **Duplicated validation rule** return to the test author and developer automatically.
7. **Global tests** runs the entire print suite on the reviewed candidate. Inspect the compatibility checks for explicit paper sizes. Choose **Guided correction loop** on a fresh ticket to see a test correction, a code review finding and an actual regression. The developer receives the failing evidence and the next reviewer starts fresh. **Exhausted retry budget** stops after five attempts. Inspect the failure and start another ticket to try a different case.
8. At **Human validation**, open **Review feature**. Compare your two rendered pages and the developer's summary. Save either picture as a PNG. Choose **Try it** to run this exact version on the local worker. For a 10 mm minimum, try 9 mm and check that printing stops. Try Letter with a 50 mm margin. Choose **Back to comparison**. **Ask developer** returns to the chat. The practice agent understands the approved settings only.
9. Choose **Return to development** with a reason for another pass through checks, review and validation. In practice mode this repeats the approved settings with a simpler implementation. **Accept feature** records your decision about those exact results and opens Merge. Neither action updates the target. Find earlier decisions in **History**.
10. At **Merge**, choose **Review local merge**. Read the full change and compare the candidate with local main. If the code repeats a calculation, you can choose **Simplify layout**. Inspect the new implementation, focused checks, fresh review and global results. The approval waits for you again. Choose **Merge into local main** to apply that exact revision. **Download tested page** saves the SVG at the actual paper size, with a dashed outline of the printable area.
11. At **Deploy**, choose **Review deployment**. Read the script sources, target, commit and ordered actions. **Run deployment** runs the checked scripts and requests a single local push. Check the results under **Delivered locally**. Only the private bare repository in this exercise receives the push. Earlier projects on routes 5 and 6 keep **Review local push** and **Push to delivery.git**.
12. Open **Specs** to see the integrated requirements. A second tab on the current document follows local main. A link to an earlier revision stays on that revision. Under **History**, look for **Spec approved locally**. Choose **Open ticket** beside that revision to check the Spec commit and the decision in the ticket. The document remains a candidate for release. Choose **New task** from Specs and create a P0 task titled **Change the margin to 12 mm**. Press Enter to open its highlighted card in Backlog. The print Backlog lists tickets that have yet to start. Find ongoing work in Kanban, All tickets or My decisions. The new task starts with the latest settings and custom descriptions. Its first authorized analyst turn uses the title and description. A clear request produces a draft. You can revise it in chat. The new ticket has its own branch and role contexts.

The [ticket](.vibe/tickets/DV-287/ticket.md) keeps the conversation visible. **History** shows each exit, test result and Git change. **Route & agents** on the board explains the [fixed route](.vibe/tickets/DV-280/route.md). When a decision is pending, closing the tab leaves it open. Restart the same project and worker to reconcile a lost receipt. If a Git effect is still uncertain, inspect both repositories before choosing **Recheck and finish the confirmed action**. An unresolved edit or moved target must be reconciled first. Do not delete the worktree.

New projects use [Human validation](.vibe/tickets/DV-293/validation.md). Projects pinned to version 5 keep their original path from Global tests to Merge. Review images stay private to the worker for 30 days. If a picture disappears before your decision, choose **Capture images again** and review the new pair. The trial runs an isolated copy of the tested module. It needs no separate server. Open **History** for the test results, exact revisions and code diff.

Inspect a completed change from the exercise folder with `git -C project log --oneline` and `git -C delivery.git rev-parse main`. The latter prints the delivered commit. The controller keeps its ticket records in `project/.vibe/tickets`. They stay outside the pushed history. Use a fresh folder when upgrading from a partial exercise.

### Configure deployment for Print Studio

New projects on route 7 have a [local deployment plan](.vibe/tickets/DV-294/deployment.md). Open **Route & agents** and copy the path to `deployment/plan.yaml`. The folder sits next to `project`. Edit the files in a text editor. This keeps local deployment settings out of the ticket branch and agent prompts. Never store secrets in them.

The [default plan](templates/print/deployment/plan.yaml) checks the page, reproduces the reviewed image from the integrated code, pushes the exact commit to `delivery.git` and verifies its `main` ref. To add a check, save the following as `deployment/maximum.mjs`.

```js
import assert from 'node:assert/strict';
import { layout } from './layout.mjs';

assert.equal(layout('A4', 50).innerWidth, 110);
```

Add this item under `steps` before the deployment script.

```yaml
  - id: maximum
    name: Check the largest margin
    action: check
    script: maximum.mjs
```

Use unique IDs. Place up to nine checks before one `deploy` module, then keep `git.push` and `git.verify` last. Scripts are isolated Node modules on Linux with Bubblewrap. Each receives its own source, the integrated `layout.mjs` and read-only `release.json` with the commit, destination, branch, example arguments and expected image digest. The [deployment module](templates/print/deployment/deploy.mjs) returns one JSON request on standard output. Only the worker performs Git operations. A script has ten seconds to exit and cannot write to the checkout or use the network.

Choose **Reload plan** in the deployment review after editing a file. A failed check leaves the destination alone. Inspect the exit code, fix the script and review the plan again. Earlier attempts stay in **History**. A pending push must be reconciled before a retry. External services and application rollout are outside this exercise.

### Work on a sample ticket with Codex

Use a **separate, new folder** on Linux with Bubblewrap, user namespaces and a trusted, signed-in Codex CLI. Run the following command after building.

```sh
node dist/apps/cli/dotvibe.js lab --agents codex --home ../my-agent-lab
```

Before granting access, add the following settings to `../my-agent-lab/worker/worker.yaml`. Preserve its generated ID. Supply the absolute executable path and use only models available to the account. The dedicated CLI process uses a private home and a read-only mount of the local CLI login. Its network access can consume account quota. Do not copy credentials. The [technical decision](.vibe/docs/arch/adr-29-workflow-agents.md) describes the scope of each role.

```yaml
runners:
  codex:
    enabled: true
    executable: "<absolute path to the trusted Codex CLI>"
    models: ["gpt-6.3-astra", "gpt-6.2-sol"]
    allow_network: true
    use_cli_login: true
```

1. Open the private link. Request a fresh one with `node dist/apps/cli/dotvibe.js lab view --home ../my-agent-lab`. Open **Improve the print layout** and choose **Start specification**. These steps alone send nothing to a provider.
2. If the ticket needs permission, use **Open Agents** directly above its chat to reach **Project agent access**. Inspect the providers, models and instructions there. Choose **Authorize project access** once for matching tickets. Return to the ticket to continue. Tickets with matching access start their agent automatically on entry. Return to Agents to revoke access. Chat replies and automatic steps consume provider quota. Continue the conversation without renewing access after a set number of calls. **Internal note** never sends a message to Codex. Use fictional data only.
3. Answer the analyst in chat. The local work branch initially uses the ticket title. The Spec analyst chooses its final name in the first response, with a 30-character maximum including `dotvibe/`. For example, ask for a new optional landscape flag in `layout` and `print` that preserves existing calls. Reply again to revise a proposal. If the ticket is updating when you press Enter, the viewer waits for the update. Editing cancels a waiting send. If the question or recipient changes, review the unsent draft before sending it again. For a request that fits one change, choose **Review diff** and inspect the new requirements. For a broad request, read the recommended split, ticket goals, and prerequisites in chat. Ask the analyst to refine the plan. Choose **Review epic plan** to inspect the current draft. Edit the functional outcomes, choose an epic color, and select **Send to Architecture**. Discuss shared work and dependencies with the architect. Review the combined plan, edit technical tasks or add one, and choose **Convert to epic and create tickets**. Only this last step creates tickets. A manual Architecture stage lets the owner complete the same review without invoking a provider. The children share that pastel background in Kanban. Their ticket headers carry the same color and display the parent epic's name. The parent stays available in All tickets. Search for its name to find the tagged children. **Waiting for integration** identifies a prerequisite. Open it to see its progress. A technical task approved in the plan offers **Start architecture**. A standalone or materially changed task starts in Spec. Dependents unlock when the worker can verify the integrated commit on their target branch. **Approve & commit Spec** commits just that proposal. Discuss the technical impact with the designer and review its separate diff before **Approve & commit Architecture**.
4. Watch the test author, developer and fresh reviewer in the conversation. The worker runs generated tests and code in offline isolation. **History** shows attempts and evidence. **Stop agent** interrupts a running call. A previously limited ticket needs a one-time review before its next provider call. An unavailable model or invalid response stops the ticket.
5. When global checks pass, the original developer returns in **Human validation**. Open **Review feature**. Read the guide and try the result in the running worker. Use **Ask developer** to continue that conversation. A question leaves the tested code unchanged. **Return to development** sends a change request and requires another review. **Accept feature** opens Merge. A stopped guide requires an explicit retry. Restore missing developer state before retrying.
6. At Merge, choose **View code diff** to open a separate window. Send feedback in chat to resume development and repeat verification. Alternatively, inspect **Review local merge**. Integration and **Run deployment** each require a separate decision. Inspect the [deployment steps](#configure-deployment-for-print-studio) before continuing. The sample never targets a GitHub repository.

Stop with `node dist/apps/cli/dotvibe.js lab stop --home ../my-agent-lab`. Restart with the original launch command. Use the same mode and folder. Keep the existing offline example separate. This exercise supports changes to one sample JavaScript module and its tests. It cannot run arbitrary repositories or publish deployments.

### Choose Claude Opus 5.5 for independent review

Keep the Codex settings above for the authors. To use the [Claude Code reviewer](.vibe/tickets/DV-298/review.md), add this block under the same `runners` key in the **private worker file**. Use an installed native Claude Code executable and a signed-in Claude subscription. Keep keys, tokens and personal settings out of the project.

```yaml
  claude:
    enabled: true
    executable: "<absolute path to the trusted Claude Code binary>"
    models: ["claude-opus-5-5"]
    allow_network: true
    use_cli_login: true
```

1. Restart the lab after editing worker settings. Open **Agents → Review** or the gear on **Review**. To keep the current profile as an alternative, choose **Duplicate agent** and name the copy.
2. Select **Claude Code**, **claude-opus-5-5** and **High**. Edit **agent.md** and the **Stage prompt** as needed. Choose **Save changes**. Only new discussions use the selected profile. Ordinary projects can save the reviewer profile. The executable Claude review path is specific to the live sample.
3. Open **Configuration → Agents → Project agent access**. If prompted, sign in with `claude auth login` from your terminal, choose **Refresh access status**, then authorize the configuration. This checks local login status. The actual request still depends on model access and quota. If you start with Codex while signed out of Claude, the ticket will wait at Review for your permission.
4. Each review starts with a fresh, restricted context. It sees the approved inputs, candidate changes and test evidence. A finding goes back to the appropriate author. Following a successful review and global tests, the **developer** resumes the implementation conversation for Human validation. A stopped review or model mismatch stays at Review. Inspect the reason and retry explicitly.

Use only fictional data in this exercise. See [ADR-34](.vibe/docs/arch/adr-34-claude-review.md) for the account and isolation checks.

## Open the Kanban board

With the worker running, open a second terminal and run the following command.

```sh
node dist/apps/cli/dotvibe.js view --home "WORKER"
```

Open the printed link in a local browser within two minutes. Keep it private. Each link works once. Reload the tab to reuse the current connection for up to eight hours. After a restart, request a fresh link. The board and its assets run locally.

Choose **New task** and enter a title, description, type, priority and Git target. Print Studio supports Feature, Bug and Documentation on its fixed route. Regular projects also support Prototype. Under **Target version**, keep **Unscheduled**, choose a version or select **New version** at the bottom. Enter a name and description. Keep the generated ID or enter a stable one. **Create version** saves the version separately, selects it and keeps your draft. Escape cancels the version editor. Frozen versions are read-only. Choose **Create task** to add the ticket. Filter by type, version or branch and open a card to inspect the record. Choose **Start specification** to enter Spec on an eligible backlog task. This prepares a local branch and worktree. A remote target needs an online worker. A [separate confirmation](#start-a-specification-discussion-in-the-viewer) grants provider access. For a manual trial, choose **Prototypes**, select **New prototype** and pick a local branch. Open the worktree and copy its path. To pause, choose **Abandon trial**, enter a reason and confirm. Reopen the same card to recover the directory. Terminal access and cleanup remain CLI actions.

## Rank versions and move a ticket

Open **Backlog** or select the project name and **Versions**. Choose **New version** and give the version a display name and description. Keep the generated ID or enter a stable ID such as `VER-210`. The ID stays fixed when you edit the name. A suggested branch is advisory.

Create two versions. Drag the second group above the first or focus **Move version up** and press Enter. Clear filters before reordering. On a child ticket choose **Move to version**, pick a destination and optional neighbor, then enter a reason. Verify the Git target and select **Save move**. Open the ticket to inspect **Target history**. Check its parent for a split and the dependent tickets for later prerequisites. Move a ticket to **Unscheduled** the same way.

Run `node dist/apps/cli/dotvibe.js backlog show --json` to inspect the portable order. Use the same repository and worker options as for initialization. [ADR-13](.vibe/docs/arch/adr-13-backlog.md) covers conflicts and interrupted writes. Keep the ticket, release files and shared backlog together when committing a plan. The bootstrap project has extra inventory checks. Use a disposable project for cross-release examples.

### Filter work and handle urgent tickets

Combine status, priority, type, Git target, version and search. Switch between Kanban and Backlog to keep the selection. The [local preview](.vibe/tickets/DV-296/intake.md) hides ticket assignments, personal filters and decision deadlines. It preserves [assignment sources](.vibe/docs/detailed_design/contracts.md#2-ticket-and-conversation), local identities and existing dates. The CLI and stored record formats remain compatible.

Clear filters to change the order. On a regular backlog ticket choose **Make immediate**. Move it within **Immediate** or change its target version. The ticket stays visible once, with its normal priority and source group. **Restore priority** also works in filtered results. It returns the ticket to its saved rank, or its new rank after a move. Open the ticket for **Priority history**.

Use **Next check** to see which queued project check is ready for review, including work outside your filters. Expand the reasons to see skipped prerequisites, manual stages, tracking epics and resource limits. Recheck the recommendation after a change. The worker still requires an exact CLI grant. Previously authorized discussion replies use the shared order when a slot opens. Ranking alone never starts a run.

## Browse an analysis draft

Open **Specs** after an analysis. An empty project opens **Analysis draft** directly. If you have existing specifications, switch between **Project specs** and **Analysis draft**. The draft stays in the worktree shown in **Configuration → Project init**.

For older analyses, expand a source folder or select a file to filter observations. **Check citation** flags a source reference the worker could not verify. To group observations into functional requirements, open **Project init → Consolidate findings** and review the model and inputs before starting. Consolidation uses provider quota. Its draft groups proposals by functional area. Search either kind of draft by marker, text or source path. Browsing never starts a run or adopts a proposal.

## Read a specification by ID

Open **Specs** and search for `REQ-DOC-002` or a phrase from the requirement. Select a match to focus its paragraph. **Markdown** shows the source. **Related** opens current tickets, procedures, commits and coverage. **History** compares two available revisions. Check the author, recorded approval reference, parent path and changed requirement IDs before opening either side.

```sh
node dist/apps/cli/dotvibe.js spec list --text "compare revisions"
node dist/apps/cli/dotvibe.js spec show REQ-DOC-002 --revision 2
node dist/apps/cli/dotvibe.js spec history SPEC-DOC-001
node dist/apps/cli/dotvibe.js spec compare SPEC-DOC-001 2 working
node dist/apps/cli/dotvibe.js spec related SPEC-DOC-001 --subtree
node dist/apps/cli/dotvibe.js spec check-parent SPEC-DOC-001 root
node dist/apps/cli/dotvibe.js view --link '#spec=SPEC-DOC-001&revision=working&requirement=REQ-DOC-002'
```

**Copy link** keeps the ID and optional requirement anchor. A working link follows moves. A Git link pins the knowledge commit. After a restart, start the worker for the same project and pass the quoted link or fragment to `view --link`. Open the fresh private URL it prints. Keep that one-time URL private.

For published scope use `spec show ID --target-version VERSION` with a [published manifest](.vibe/docs/detailed_design/integration.md#example-published-manifest). External Local directories have only the working copy. To check a proposed parent without changing the files, replace `root` with the new parent's ID. The [reader](.vibe/docs/detailed_design/integration.md#specification-history) reports the path through a cycle.

## Propose a documentation revision

Open **Record links** in a ticket or in **Specs → Related**. Choose a requirement, implementing block or test. Follow the relationship in either direction and check its source file and digest. **Include descendants** groups each related record once. Missing records keep their IDs.

In a task, select **Documentation changes → Propose revision**. Choose a specification, edit the Markdown body and describe the impact. **Preview diff** shows changed requirement IDs and affected links. Switch between **Baseline**, **Proposed text** and **Diff**. **Submit for review** saves the proposal under the ticket. An unsent editor draft is local to the open dialog.

The following commands use an existing task and a file containing the revised body without YAML front matter. The first proposal command is read-only. With the local worker running, repeat it with the displayed revision to save the proposal.

```sh
node dist/apps/cli/dotvibe.js spec related REQ-DOC-004
node dist/apps/cli/dotvibe.js spec propose SPEC-DOC-001 --ticket DV-235 --impact "Clarify the review steps" --text - < revised-body.md
node dist/apps/cli/dotvibe.js spec propose SPEC-DOC-001 --ticket DV-235 --impact "Clarify the review steps" --text - --authorize "$REVISION" < revised-body.md
node dist/apps/cli/dotvibe.js spec proposals --ticket DV-235 --json
```

A retry uses the same revision as its request ID by default. For a deliberate new submission of identical text, supply a fresh `--request-id`. Review the draft in the viewer, enter a reason and confirm the exact diff to approve it. Reject a competing proposal before approving overlapping text. After a baseline change, **Compare with current** keeps the draft for a fresh comparison. **Reload baseline** handles a further change during editing.

A [documentation decision](.vibe/docs/detailed_design/integration.md#documentation-proposals) records the review on this worker. Reference text changes only at release. Imported records are visible without local approval authority.

## Find a requirement with grep

Discovery uses a heading such as `# [SPEC-TAX-001] Tax` and defines each requirement once, for example `## [REQ-TAX-001] — Round cents`. Each architecture section repeats the IDs from the corresponding findings. Keep a reference wherever the same rule applies. A reference records a relationship. It does not certify coverage or a passing result.

After checking that a test exercises the requirement, preview its exact comment and then add it to the selected tracked test in your working tree. The test stays in place. Discovery itself never edits tests.

```sh
dotvibe trace mark REQ-TAX-001 tests/tax.test.ts
dotvibe trace mark REQ-TAX-001 tests/tax.test.ts --apply
git grep --untracked -nF '[REQ-TAX-001]' -- .vibe/docs tests
```

The example inserts `// [SPEC-TAX-001] [REQ-TAX-001]`. Python, shell and Ruby files use `#`. Repeat the command for additional requirements or files. Reapplying the same pair does not add a duplicate. For a test in a separate checkout, use its own `--repo` and point `--knowledge` at the directory containing `docs/specs`. For nested Git worktrees, search with `grep -rnF --exclude-dir=.git '[REQ-TAX-001]' .vibe/docs tests module/tests`. Review the diff before committing.

## Follow a change from a ticket or requirement

Choose **Commit links** inside an open ticket. Pick a change to see its author, full ID, files, patch and linked records. Select a requirement to see its other changes. **Back** retraces your steps. Escape returns to the ticket with the draft comment intact. **Project details → Commit links** also accepts a ticket, spec or requirement ID.

```sh
node dist/apps/cli/dotvibe.js trace index --offline
node dist/apps/cli/dotvibe.js trace links DV-237
node dist/apps/cli/dotvibe.js trace links SPEC-TRC-001 --subtree --json
node dist/apps/cli/dotvibe.js trace commit dotvibe "$(git rev-parse HEAD)"
```

Use the repository ID from the index. Local history starts at HEAD. **Include child records** counts a shared change once even when several children reference it. Check the indexed revisions and any warnings before relying on the results. Unconfirmed PR suggestions stay separate. To link an older commit without changing its message, see [manual annotations](.vibe/docs/detailed_design/integration.md#current-commit-links).

## Compare test results with the current candidate

Open **Project details → Test coverage** or choose **Test coverage** from a requirement in **Commit links**. Select a specification or version, expand a requirement and pick a check. Compare **Current procedure** with a recorded run. Inspect the tested revisions, evidence IDs and any reason for a rerun. Choose **Refresh results** after editing files or recording another result.

```sh
node dist/apps/cli/dotvibe.js test list
node dist/apps/cli/dotvibe.js test show AG-239
node dist/apps/cli/dotvibe.js coverage show --requirement REQ-TRC-005 --target-version VER-001
```

To add a result, [register the test and complete a private report](.vibe/docs/detailed_design/integration.md#current-test-evidence). Preparing a report leaves the test unrun. Recording a passing result still leaves required human decisions outstanding. In Embedded mode, committing the receipt creates a new revision. Select the original run to see what was tested.

## Discuss a task

Open a card and post a comment. Choose **Correct** under one of your comments to add a linked revision. The original stays in the timeline. Updates arrive directly from the local worker. After an interruption, the viewer reconnects and reloads the saved timeline. Use **Refresh discussion** to check it manually. Failed delivery leaves a draft in the open form.

With the worker running, use the same project and worker directories for CLI notes.

```sh
node dist/apps/cli/dotvibe.js ticket comment ID --text "I verified the current input." --repo "PROJECT" --home "WORKER"
node dist/apps/cli/dotvibe.js ticket thread ID --repo "PROJECT" --home "WORKER" --json
```

When the daemon is stopped, add `--offline` to either command. This acquires the worker lock for one operation without starting a server. A running daemon retains the lock.

The local browser represents `local:owner`. CLI notes are marked `agent:cli`. An author label alone grants no approval authority. Keep the viewer link with the trusted reviewer. Keep secrets out of the thread. Messages become individual Markdown files ready for review in the chosen knowledge directory. Check for pending exports before handing off.

### Attach and inspect a file

Open a ticket and select the paperclip in **Discussion**. Choose a UTF-8 TXT, static PNG, MP4 or PDF. Use **Link to message** to select a question, comment or prototype finding. **New message** creates a standalone receipt. Select **Attach** to store a private copy. Adding a file leaves your drafts and any pending question in place.

Choose **Inspect** in the thread to view the ID, size, source commit, worker, expiration and SHA-256. Read text, zoom an image or play a video. A PDF may contain active content. Review its details and use **Download copy** only if you intend to save it. The viewer never opens a PDF. A separate download stays on your device after the worker's copy expires.

With a running worker, use the same project and worker directories for the CLI. Replace `MSG` with an earlier message ID, or omit `--message MSG` for a new receipt. Replace `ART` with the returned attachment ID. Pick a new output file outside the project, Git checkouts and worker storage.

```sh
node dist/apps/cli/dotvibe.js ticket artifact ID "FILE.png" --message MSG --repo "PROJECT" --home "WORKER" --json
node dist/apps/cli/dotvibe.js artifact list --ticket ID --repo "PROJECT" --home "WORKER" --json
node dist/apps/cli/dotvibe.js artifact read ART --ticket ID --output "NEW_COPY.png" --repo "PROJECT" --home "WORKER"
```

When the worker is stopped, add `--offline` to each command. Supply `--sha256 DIGEST` to check a known hash on capture and `--request-id KEY` to retry the same attachment after a connection loss. The [local contract](.vibe/docs/detailed_design/contracts.md#ticket-attachments) keeps a generated label and references in Git. Someone with only a clone needs the original worker to inspect the file.

The [proposed defaults](.vibe/docs/arch/adr-06-artifacts.md) allow 16 MiB per file and 256 MiB per project. To reduce them, set `artifacts.max_file_bytes` and `artifacts.quota_bytes` in `.vibe/project.yaml`. Set `artifacts.retention_days.attachment` to a positive whole number of days for new files. The default is seven days. Reads stop at expiration. Automatic test capture and the full cleanup and extension workflow are separate tasks.

### Ask for a decision

Open a standard task's worktree to enter Spec. With the worker running, an explicit CLI question pauses the ticket for input.

```sh
node dist/apps/cli/dotvibe.js ticket question ID --repo "PROJECT" --home "WORKER" --text "Which paper size?" --suggestion A4 --suggestion Letter
node dist/apps/cli/dotvibe.js ticket thread ID --repo "PROJECT" --home "WORKER" --json
```

Open **My decisions** in the board to see the question. Choose a suggestion or write a free-text answer, then select **Send answer**. A suggestion fills the field and still needs an explicit send. **Post comment** leaves the question open. An accepted answer queues a continuation. A CLI follow-up must cite the queued answer ID with `--after`. Manual follow-ups do not call a model or approve the specification.

### Review pending decisions

In **My decisions**, check the recipient and priority. File expiration dates remain visible. Open a row or use its **Revision** link in the authenticated viewer. A question opens its thread. A specification review opens the comparison. A ticket without a live visit can still request a review of its written plan.

Two decisions can belong to the same ticket. For example, a review stays visible alongside an expiration notice. Notices use the [artifact manifest](.vibe/docs/detailed_design/contracts.md) and the project's `artifacts.warn_before_hours` setting. The default comes from the [48-hour example](.vibe/examples/retention.yaml). They show the evidence ID and source revision. For a ticket attachment, choose **Inspect expiring file** to check the selected copy. Extensions have their own acceptance task. Refresh the board after changing a manifest directly in Git.

## Check a workflow before use

With a project workflow and registry in place, inspect the active configuration or validate a separate YAML file.

```sh
node dist/apps/cli/dotvibe.js workflow show --json
node dist/apps/cli/dotvibe.js workflow show --workflow prototype
node dist/apps/cli/dotvibe.js workflow show --ticket ID --json
node dist/apps/cli/dotvibe.js workflow validate draft.yaml --json
node dist/apps/cli/dotvibe.js workflow export --locale fr-CA
node dist/apps/cli/dotvibe.js workflow export --workflow prototype --json
```

`workflow export` validates the active workflow against its registry and writes the source YAML with LF line endings to standard output. Add `--json` for the same fields as a JSON object. Draft edits remain private. To inspect the normalized instructions and assignments for a particular ticket, use `workflow show --ticket ID --json`.

Replace `ID` with a ticket created in an initialized project. Its workflow snapshot keeps the original stage assignments when project settings change. Look for `used_by` to see which stages share a profile. A profile with three null runtime fields is unconfigured. Select **None** by omitting `agent_id` on a manual stage, action, gate or event. Assisted and autonomous stages need a compatible profile. Validation checks assignments and destinations without saving the draft or running commands.

In the viewer, open **Settings → Agents**. Choose **Developer** to check the instruction path and both affected stages. To try a change, set the runner, provider and model together, then choose **Save draft**. Switch to **Stages**, choose **Design**, change **Mode** to **Assisted** and pick a compatible agent. View the session policy separately.

Reopen Settings to recover a saved draft on the same worker. Saving a draft leaves active YAML, tickets and permissions unchanged. If the underlying files change, restore the original inputs to resume editing or explicitly discard the draft. Keep account information outside the profile registry.

### Edit stages and outcomes

Open **Settings → Workflow editor**. Start in a disposable project. The entry marker and the selected card are independent. **Add stage** creates a new step. Type a name, check the suggested permanent ID and choose a mode. Set the role, agent and session separately for assisted work. **Start here** sets the entry. Select **Create stage**.

- Move a card by dragging it or pressing the arrow keys while it has focus. Hold Shift for a larger step. You can also edit both coordinates and choose **Apply changes**. Drag the background or use arrows on the focused canvas to pan. Use the zoom buttons or press +, − or 0 to fit the graph.
- Drag from a card's plus to a destination, or press Enter on the plus and choose **Destination**. Enter an **Outcome** and choose **Create exit**. Try Passed to Review and Failed to Fix on a separate Test card. Two exits can share a destination. Each source needs distinct outcome names. A typed name becomes a stable outcome key, such as `request_changes`.
- Select an arrow, its label or the entry in the inspector. Rename, redirect or remove the exit. **Insert stage** preserves the original outcome and adds a `completed` exit to its old target. To rename a card, change **Stage name** and choose **Apply changes**. Its ID stays fixed.
- **Save draft** keeps the graph on this worker. Reopen Settings to continue. Closing with unsaved edits offers a choice. On a conflict, keep the current window open and compare the newer draft before replacing it. **Review draft** checks whether the worker can publish the route. An isolated stage or unsupported effect can remain in a draft.

With the worker running, inspect the same graph as YAML or JSON.

```sh
node dist/apps/cli/dotvibe.js workflow draft > proposal.yaml
node dist/apps/cli/dotvibe.js workflow draft --json
node dist/apps/cli/dotvibe.js workflow draft proposal.yaml --revision REVISION --request-id my-first-edit
```

Edit the exported file first. Replace `REVISION` with its first-line digest. Use a fresh request ID for a different proposal. Use `-` for standard input. A successful save updates the private draft. Keep the existing workflow ID, version and registry revision in the file. The worker assigns the proposed version. To read the active source use `workflow export`.

### Rehearse a route

In **Settings → Workflow editor**, start from the standard workflow in a disposable project. Choose **Check draft**. Set two visits per stage and 20 total transitions, then choose **Apply limits**. Select **Simulate**. Use **Restart simulation** before each new route.

1. Choose `start → approved → completed → completed` to reach Test. Repeat `failed → completed` twice. The history ends at the second Fix. The attempted third visit to Test is blocked.
2. Return to Test from the start. Try `failed → abandon` and, on another run, `passed → ready → abandon`. Both finish at Abandoned. Try `passed → ready → revise_spec` for a new Spec visit.
3. At Test try `passed → ready → rejected → completed → passed → ready → approved → merged`. Confirm that Completed and Abandoned are different outcomes. All choices stay in the browser. The simulation cannot start a runner, grant an approval or move a branch.

Choose **Back to editor**. Select Fix and **Remove stage**. Inspect the five exits before confirming. **Check draft** lists the missing outcomes for Test, Review and Validation. **Undo** restores the stage and all connections. Try **Redo**, then undo again. Redirect Fix's `completed` exit to Fix and remove its `abandon` exit. Inspect the closed loop. Undo restores a path to an end. The editor keeps up to 60 changes in the open window. Use Ctrl or Command with Z to undo and Shift+Z to redo outside text fields.

Choose **Export JSON** to keep a local copy with all positions, including unresolved routes. **Open JSON** checks a UTF-8 file up to 128 KiB against the current workflow version and registry. You can undo the import. **Save draft** is separate. A connected graph may still contain exits that the worker cannot execute. Review the exit warnings before requesting publication.

### Abandon a standard ticket

Open an unfinished standard ticket and choose **Abandon ticket**. Enter a reason and select **Confirm abandonment**. Choose **Cancel** to keep working. The card moves to the **Abandoned** lane. Its discussion, branch, commits and working files remain available. Stop active work before confirming. Abandonment is an owner decision and does not run another stage. Abandoned work cannot satisfy a delivery dependency. Prototypes keep their **Abandon trial** and **Reopen trial** actions.

### Publish for new tickets

Try this in a disposable initialized project. Open one feature ticket first. In **Settings → Stages**, choose **Fix**, select **Fresh on entry** and save the draft. In **Agents**, select **Developer**. For new instructions, add a separate Markdown file under `.vibe/agents/` and enter its relative path. Keep the earlier file for active tickets. Save the draft.

Open **Review draft**. Compare the policy, instruction paths, affected stages, YAML differences and revision hashes. **Cancel** returns to the saved draft. **Publish for new tickets** updates the local project files. It leaves existing ticket visits alone. Create another ticket and compare the two workflows with `workflow show --ticket ID --json`.

### Migrate a single ticket

On an open standard task, choose **Migrate workflow** or run `ticket workflow-migration ID --json` with the worker running. Review sessions, earlier decisions, files, visits and checks. Close the preview to leave everything as it is. If a local file changes, choose **Refresh preview** and review the new state. Only the viewer can choose **Restart at Spec**. This retires the earlier sessions and pending answers, keeps their history and preserves the same branch and local edits. Repeat the required reviews and tests for the new visit.

### Reuse a developer conversation after a failed test

On an assigned assisted Development or Fix visit with a configured developer profile, use `ticket ask ID --text -`. Inspect the text, model, instruction digests, mode, previous run and any failed check before sending the same request with `--authorize REVISION`. The runner receives the reviewed request and a short verified failure summary. It can [inspect project sources](#ask-codex-a-read-only-question). An online turn may consume provider quota. This question grants no editing rights or transition authority.

A return through Test can continue the same implementation conversation if the binding and worktree still match. A fresh policy opens a separate conversation on entry. A missing binding or stale failure pauses reuse. The worker refuses an implementation request during independent review. The [local exercise](test/developer-session.test.mjs) uses a protocol peer and no provider account.

## Authorize one local check

Use this preview for a task queued in **Test** or a [prepared prototype](#review-selected-changes) on its assigned worker. The worker must be running. A capability label makes the worker eligible for selection. It grants no access to real equipment. Use **Stage actions** to queue the check from Development or Fix. The disposable [action checks](test/actions.test.mjs) provide a complete example.

Declare the files for `project.checks` in the active `.vibe/project.yaml`. Paths are relative to the ticket worktree.

```yaml
actions:
  project.checks:
    script: checks/smoke.mjs
    inputs: [button.txt]
```

Run `node dist/apps/cli/dotvibe.js ticket run ID --json` with the same project and worker as the daemon. Review the selected worker, branch, candidate, workflow, script and every input in the assigned worktree. Compare the SHA-256 digests. If you authorize those exact bytes, repeat the command with `--authorize REVISION` using the preview's `revision`. A changed input requires another review. Repeating a used grant retrieves the old receipt. To run again, inspect a new preview.

This adapter requires Linux, Bubblewrap at `/usr/bin/bwrap` and working user namespaces. A check gets a read-only view of the listed files at `/workspace`, without external network access. Process output is discarded. The worker records the exit code privately. The card stays in place. If the worker cannot confirm an interrupted run's outcome, reconcile it before starting more work. The board, discussion and manual prototype commands have no Bubblewrap dependency. Windows and macOS verification is pending.

## Review a stage change

On an open standard task, select **Stage actions**. Review the candidate and the current visit. An explicit approval in **Specification review** lets the local reviewer continue to Architecture in a separate step. Give a reason when handing work to Development or queuing a check. Only a separate owner grant starts the check. Open **Request history** to inspect the actor, time, revisions, reason and evidence.

After running a check, review the run ID, outcome and destination. Use **Apply result** or submit the same outcome from the CLI. Replace `ID`, `RUN` and `KEY` with the ticket ID, the checked run ID and a fresh request ID.

```sh
node dist/apps/cli/dotvibe.js ticket transitions ID --json
node dist/apps/cli/dotvibe.js ticket complete-stage ID --result failed --run RUN --request-id KEY
node dist/apps/cli/dotvibe.js ticket complete-stage ID --result completed --reason "Corrected the page dimensions."
```

The example follows a failed check into Fix. Make the correction in the assigned directory before using the last command. Authorize the new check separately. A verified `passed` outcome normally leads to Review. A changed checkout requires fresh evidence. Reuse an identical request ID and arguments after a lost response. A new request for an already applied run records a duplicate.

After the new check, apply its result with `ticket complete-stage ID --result passed --run NEW_RUN` if it passed. Open **Stage actions** and expand the two entries in **Applied checks**. Compare the tested commits, script and input hashes, command, environment and original visits. A late copy of the first failure appears in **Request history**. It leaves the ticket in Review. Use `ticket transitions ID` to compare commands in the terminal.

Use `ticket pause ID --reason "Need the original measurement."` to request intervention on an idle visit. The reviewer can explain the decision and **Resume visit**. A retry limit requires separate reconciliation. See the [stage command contract](.vibe/docs/detailed_design/contracts.md#current-stage-requests).

## Review and integrate a local change

Use a dedicated local target branch with no upstream, outside every worktree. For an isolated trial, create it with `git branch trial HEAD` in a disposable repository and select `trial` when creating a standard task. Commit the changes and all check inputs in the ticket directory. Run and apply the passing project check. For additional required procedures, prepare and record each report with `--ticket ID` from the primary checkout. See the [candidate contract](.vibe/docs/detailed_design/contracts.md#local-candidate-review).

1. Open **Stage actions** in Review. Read the base, candidate, full diff and **Supporting evidence**. Give a reason and select **Recommend for approval** or return the ticket to Fix.
2. In Validation, the responsible person checks the revision, enters a reason, confirms the exact candidate and selects **Approve candidate**. This records the decision and leaves the branch unchanged.
3. In Merge, recheck the branch and commit. Only when authorized, enter a new reason, confirm the local update and select **Fast-forward branch**. Inspect the receipt in Done. Use `ticket transitions ID` for hashes or add `--json` for details.

A changed candidate requires new checks and review. A stale grant in Merge or an uncertain Git operation needs reconciliation. Keep the worktree and worker journal. Refresh the stage before retrying. Remote branches, paired repositories and targets checked out elsewhere cannot use this operation. No push, pull request or deployment follows a local update.

## Ask Codex a read-only question

Use a disposable project first. Set the analysis profile in `.vibe/agents/index.yaml` to `runner: codex`, `provider: openai` and an exact model ID before creating a feature task. Review the project, ticket and profile instructions. Open the task in Spec. Use an isolated worker home outside Git and preserve its existing ID. Add these settings to `WORKER/worker.yaml` and replace both placeholders.

```yaml
runners:
  codex:
    enabled: true
    executable: "<absolute path to the trusted Codex CLI>"
    models: ["<approved model ID>"]
    allow_network: false
    use_cli_login: false
    interactive: false
```

### Check the active Codex installation

Run `node dist/apps/cli/dotvibe.js doctor --models codex --repo "PROJECT" --home "WORKER"` with the worker settings above. This explicitly queries the configured CLI's account and visible model catalog. It may contact the provider when networking is enabled. It sends no prompt. Add `--offline` to refuse online settings, or `--json` for the resolved executable, version, visible catalog, allowed intersection and missing IDs.

Two installations can report different models for the same login. Use `type -a codex` in Bash to identify the installed launchers. Compare the resolved version from Doctor with the CLI you intended. Set the trusted absolute path on this worker. For example, when Doctor lists `gpt-6.2-sol` and `gpt-6.3-astra`, you can allow both and choose one exact ID in the project's analysis profile. Open **Settings → Agents** and choose a worker model to fill the draft. The buttons show local declarations. Saving a draft leaves the active profile and pinned tickets unchanged. A missing model blocks the request. The worker never substitutes another family or version.

### Review one turn

By default, use a dedicated Codex login under `WORKER/providers/codex`. Keep that directory private and free of custom configuration and hooks. On Linux, `use_cli_login: true` instead mounts the current user's owner-only `~/.codex/auth.json` read-only inside a separate provider home. A login that needs renewal must be refreshed outside dotvibe. Give the CLI access only to an authorized account. Set `allow_network: true` only if you authorize the trusted CLI to contact the provider. Restart the worker after changing settings. An online profile requires a worker started without `--offline`.

```sh
node dist/apps/cli/dotvibe.js ticket ask ID --text - --json
node dist/apps/cli/dotvibe.js ticket ask ID --text - --authorize REVISION
node dist/apps/cli/dotvibe.js ticket runs ID
node dist/apps/cli/dotvibe.js ticket cancel ID --run RUN_ID
```

Supply identical standard input to the first two commands. Use the same project and worker as the daemon. Review the preview and every listed instruction before using its revision. An online turn can send instructions, your request and retrieved source to the provider and consume quota. The isolated Linux adapter requires Bubblewrap and user namespaces. A standalone answer remains in the private run history. The ticket stays at its current stage.

The worker provides **project_files** and **read_source** on demand to eligible Codex ticket agents, including an independent reviewer in a fresh session. Check the revision and the source scope before granting access. The worker reads tracked text from the ticket commit and locally available submodules at their recorded revisions. It also includes local specification files missing from that commit. Uncommitted code, private paths, symlinks, oversized files and binary content are excluded. Secret detection is incomplete. Only authorize a provider that may receive project sources.

Open the card to see **Local sessions**. Select a run, expand its log to check progress and choose **Stop turn** to interrupt it. Reload to verify its final status. Only the owner CLI can launch a standalone turn.

## Take over a ticket from a native terminal

On a Linux worker with the isolation support above, set `runners.codex.interactive` to `true` in the private worker file and restart the worker. Use an open standard ticket with an eligible Codex profile, such as a feature in Spec. Use the same CLI installation, project and worker home as the daemon.

1. Open **Take over → Pause automation**. Wait for **Workspace reserved**. An interrupted turn may require recovery. An unconfirmed process keeps the workspace reserved.
2. Select **Review Codex access**. Inspect the requested model, login, network, instructions, task and visit messages. An online session can send those inputs and what you type to the provider and consume quota. Confirm the model in Codex before sending a prompt.
3. Choose **Open GNOME Terminal** if available on the worker. Otherwise choose **Use my terminal** and run the displayed command in a local terminal within two minutes. From a source checkout use `node dist/apps/cli/dotvibe.js ticket attach ID --run RUN_ID`. Append the same `--home` and project options if needed.
4. Ask Codex to read the ticket and add a specific note with the dotvibe tool. Check its arguments before allowing it. The isolated session can read the reviewed ticket, messages and permitted project sources and post a plain comment. It has no stage controls or approval rights.
5. Exit Codex or select **Stop native session**. Compare the note ID and ownership history with `dotvibe ticket takeover ID --json`. Review the files in the ticket worktree, including untracked files. Select **Resume workflow** separately. The stage visit stays open and any previously authorized reply can continue.

This handoff records session events and attributed notes. The native terminal controls its own dialogue and model changes. Never paste secrets into the terminal. Reviewers and stages requiring other tools cannot start this session.

## Start a specification discussion in the viewer

1. Open a local viewer. To start a discussion with the selected provider, the worker owner runs `dotvibe view --allow-spec --home "WORKER"` or `node dist/apps/cli/dotvibe.js view --allow-spec --home "WORKER"`. Keep the link private. Ordinary viewer links still allow manual work.
2. In **Backlog**, open an eligible feature, bug or documentation task. Choose **Start specification** above the description. This enters Spec and prepares the branch and worktree without starting an agent. **Copy path** gives you the local folder. On a later visit, **Open worktree** uses that same folder.
3. With the owner link, inspect the separate discussion review. **Not now** keeps the visit and leaves the agent idle. Use **Review discussion** in the same ticket to return. Check the pinned analyst, model, input, requirements, instructions, [source scope](#ask-codex-a-read-only-question), editing rights, worker, account and network. A draft profile alone cannot run. A ticket needs a verified workflow snapshot and an eligible [Codex worker](#ask-codex-a-read-only-question).
4. Choose **Start discussion** once. The agent can ask a question or suggest criteria. Answer a question to continue the same Spec discussion. Your answers can also share new comments and corrections. Online work can use account quota. You can stop an active request in **Local sessions**.
5. Look for **Specification review** when a proposal arrives. Only a separate human decision can approve it. A changed input before launch needs **Refresh review** and another explicit confirmation.

If you started on an older version with a fixed number of replies, the owner reviews access once before the next provider request. Your answer stays in the ticket. Choose **Review discussion**, inspect the pending text and choose **Resume discussion**. An interrupted or uncertain request still needs separate recovery.

## Continue a specification discussion

Set up the analyst and worker as above. Start with a feature ticket in Spec with an open worktree and no pending question. Use the same project and worker for each command.

```sh
node dist/apps/cli/dotvibe.js ticket discuss ID --json
node dist/apps/cli/dotvibe.js ticket discuss ID --authorize REVISION
node dist/apps/cli/dotvibe.js ticket thread ID
node dist/apps/cli/dotvibe.js ticket runs ID --json
```

The first command previews the request. Review the ticket, instruction files, pinned requirement IDs and messages identified by `discussion.sent`. The initial input includes the ticket type and linked requirement sections. The analyst can look up related requirements and code outside those links. Recheck the ticket pins if a revision, ID or source cannot be verified. The second starts the discussion for this Spec visit. Each matching answer can send the answer and new local comments and corrections to the selected provider. Use only material authorized for that provider.

Open the ticket in the viewer. Check the provider and model above the answer box. Answer the current question or post a separate comment. Only an answer resumes the agent. Leave the ticket open or restart the worker while it waits. A message accepted during inference waits for the next answer. Inspect the sent message IDs, acknowledged cursor and session mode in `ticket runs`. A failed binding or uncertain run requires reconciliation. A proposed specification stays in Spec for human review.

### Recover a queued answer

When a native conversation is unavailable, expand **Handoff** under the last question. Check the recorded base and candidate, changed files, answers and local checks. An earlier check can become stale. Inspect the failure in **Local sessions** or `ticket runs ID --json`. Keep the same worker home. Preview a fresh session with `ticket recover ID --json`. Check the checkpoint ID, source run, current candidate, refreshed sources, selected requirements and answer IDs. If these facts may be shared with the selected model, repeat the command with `--authorize REVISION`.

The fresh session uses the verified answer pairs and current question on the same visit. Only current results are sent. Review `discussion.recovery.stale_results` for checks to rerun. After launch, **Show session log** identifies the recovered session. Missing local changes, uncertain processes, altered portable records or missing requirement revisions need reconciliation first. Restore the original edits or records before retrying. Reuse the same authorization revision if a receipt was lost.

### Correct an answer and review the proposal

Choose **Correct** under an answer, edit it and select **Save correction**. The thread retains both versions. Saving the correction leaves the agent idle. Any other open question stays available. You can finish answering it, or ask for an updated draft first.

```sh
node dist/apps/cli/dotvibe.js ticket revise ID --json
node dist/apps/cli/dotvibe.js ticket revise ID --authorize REVISION
```

Check the proposed model, current worktree, effective answer IDs, requirements and checkpoint before using the second command. It authorizes one new session for a replacement proposal. An outdated draft, a missing session or a prior provider error does not permit automatic resubmission. Use `ticket recover` for an already queued answer.

Open **Specification review → Review changes** to compare the answers and proposals. Resolve any remaining question before approval. **Recheck proposal** verifies the current sources. Only the local reviewer should use the viewer link. Check the revision and candidate before confirming.

- With embedded storage, a writable Spec analyst can create and revise Markdown under `.vibe/docs/specs/`. Inspect every file in the diff. Select **Approve and commit** to let the worker commit those edits on the ticket branch. Check the resulting commit ID in the decision. The target branch stays unchanged.
- For a proposal without edits, such as a bug already covered by an existing requirement, select **Approve criteria**. This creates no commit.

A change to the answers or the checked inputs invalidates the decision. The decision stays in the timeline and the current gate appears in **Specification review**. The ticket stays in Spec until the stage transition.

## Inspect session selection

Use the [sample scenario](.vibe/examples/session-replay.yaml) to inspect why a worker would start, resume or pause.

```sh
node dist/apps/cli/dotvibe.js session replay .vibe/examples/session-replay.yaml
```

The test action leaves development available for a compatible fix. The reviewer gets a separate session. The last row shows a second ticket with the same profile. In a copy of the scenario, set `resume_available` to `false` and inspect the reason on Fix. Replay uses simulated facts and an in-memory registry. No runner, account or running worker is needed.

Run `node dist/apps/cli/dotvibe.js ticket fingerprint ID --repo "PROJECT" --home "WORKER" --json` on an open checkout. Compare the base, HEAD, tracked and untracked digests before and after a test. An edit or staging change can invalidate a session even if HEAD stays the same. The digests cannot restore files.

## Create a typed task

Choose an existing Git branch. With `--remote`, creation checks the locally cached remote branch. Omitting it selects a local branch. Use `--home` consistently with setup.

```sh
node dist/apps/cli/dotvibe.js ticket create --repo "PROJECT" --type feature --priority P1 --title "Support release builds" --description "Check the selected target." --remote origin --branch release --assignee local:alex --target-version VER-003
node dist/apps/cli/dotvibe.js ticket list --repo "PROJECT"
node dist/apps/cli/dotvibe.js ticket open ID --repo "PROJECT"
```

Features, bugs and documentation tasks enter the standard workflow. Opening a task explicitly checks the remote ref against the local tracking ref before creating a worktree. If either is missing or they disagree, inspect the target and refresh it before retrying. A new task moves to Spec for review. No agent, approval or draft PR starts automatically.

### Open one draft pull request

Use a standard task on a verified GitHub.com remote. Start the worker online. Use an authenticated GitHub CLI and SSH access to the repository. Open the task and commit the intended changes in its worktree. From the project directory, request a preview and review every commit that would be shared.

```sh
node dist/apps/cli/dotvibe.js ticket draft-pr ID --repo "PROJECT"
```

Check the account, repository, both branches and commits, title and body. With no committed tree difference the preview stops locally. To authorize the displayed change, add `--authorize REVISION` with that preview's digest. This can create a **remote branch and a GitHub draft PR**. A matching remote tip is reused. A different tip blocks publication. The command shares the committed history, title and ticket reference. Keep private data out of those inputs.

After a lost response, repeat the same command with the original revision. Check the host if the result is uncertain. Reopen the card to see the saved link and target. The browser does not publish on its own. A prototype stays local to this workflow. See [draft recovery and limits](.vibe/docs/arch/adr-08-github.md).

### Check a linked pull request

Open **Review and checks** on a linked task. Compare the local candidate and selected target with the observed PR head and base. Expand **Previous observations** to see which commit an earlier review covered. The worker keeps this history locally. To request a read from GitHub.com, select **Refresh from GitHub** with an online worker and an authenticated GitHub CLI.

```sh
node dist/apps/cli/dotvibe.js ticket pr-review ID --repo "PROJECT"
node dist/apps/cli/dotvibe.js ticket pr-review ID --repo "PROJECT" --refresh --json
```

Only a new refresh can report the host conditions as met. Opening the panel or reading saved results requires no remote access. A different commit, missing check origin, draft state or unresolved host protection leaves the candidate pending. Reviewing the evidence never approves or merges the change. See [the review rules](.vibe/docs/arch/adr-08-github.md#review-a-linked-commit).

## Switch a task to prototyping

Open a feature, bug or documentation task with a registered worktree on the current worker. Choose **Switch to prototyping** to compare the stages, agent profiles, branch and checks to repeat. The CLI shows the same preview with `dotvibe ticket migration ID --json`.

1. Choose **Cancel** while a turn is running. The turn continues. To try the change, open the preview again and choose **Pause automation**. Wait for **Workspace reserved**. Closing now keeps the pause. **Resume without switching** returns control to the same visit.
2. Review the files and choose **Confirm switch**. The card keeps its type and appears in **Prototypes**. Unsent comments stay in the open page. The old visit's answers stay in history. They cannot start another agent.
3. Choose **Open folder** or use `dotvibe ticket open ID`. Edit the same checkout and [record a finding](#turn-findings-into-a-specification). Exit any `ticket terminal` shell before the next step.
4. Choose **Resume normal workflow**, review the changes and select **Restore workflow**. This returns all edits to a fresh Spec visit on the original branch. To keep only part of the work, [prepare a selection](#review-selected-changes) instead. A linked pull request requires a direct return.

Compare the two messages in the discussion and check `dotvibe ticket transitions ID --json`. A changed file or conversation invalidates a preview. Refresh and review it again. The original workflow revision stays pinned even after project edits. A differing live definition can block new runs pending [explicit migration](.vibe/tickets/DV-216/ticket.md). Neither return path launches a run, creates a pull request or approves work.

## Save a manual prototype

Build the product CLI with Node.js 24 and npm. The Python fixture creates a disposable repository with separate `main` and `trial` commits. This example keeps the ticket outside that checkout.

```sh
npm ci
npm test
python3 tools/fixture.py
```

Replace `LAB` with the directory containing the printed `fixture.json`, then replace `ID` with the ID from the first command.

```sh
node dist/apps/cli/dotvibe.js ticket create --type prototype --title "Prevent repeated button events" --branch trial --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe"
node dist/apps/cli/dotvibe.js ticket show ID --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --json
```

The same ID, `prototype@1` and `trial` survive a restart. No branch, worktree, agent or pull request starts at creation. Use `--target-version VER-210` for an explicit version. The worker registration selects the knowledge directory. For an unregistered checkout, the default is the repository's `.vibe` directory. Keep ad hoc experiments out of dotvibe's ranked seed data. See the [CLI contract](.vibe/docs/detailed_design/contracts.md#5-cli-for-people-and-agents) and [implementation review](.vibe/planning/implementation.md).

To start the trial, use the same ticket ID and roots.

```sh
node dist/apps/cli/dotvibe.js ticket open ID --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --home "LAB/worker"
```

Open the returned directory in a terminal or editor. Edit `button.txt`, create a file and run the same command again. Both files stay in the original worktree. Keep the private worker directory outside the source and knowledge roots. Omitting `--home` uses `DOTVIBE_HOME` or the platform default. See [Linux project storage](#linux-project-storage).

### Pause a trial without losing edits

Start a shell in the experiment. Keep it open while working, then use `exit` to release the writer lock. In this example cleanup should refuse to remove the edited folder.

```sh
node dist/apps/cli/dotvibe.js ticket terminal ID --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --home "LAB/worker"
node dist/apps/cli/dotvibe.js ticket abandon ID --reason "Keep the timing measurements for later" --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --home "LAB/worker"
node dist/apps/cli/dotvibe.js ticket cleanup ID --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --home "LAB/worker"
node dist/apps/cli/dotvibe.js ticket reopen ID --repo "LAB/button-lab" --knowledge "LAB/knowledge/.vibe" --home "LAB/worker"
```

`ticket show` keeps the local account name, UTC time and reason. Closing has no delivery effect. Cleanup is a preview until repeated with `--confirm`. Confirm only after closing all external editors and background processes. The CLI coordinates its own sessions and cannot detect arbitrary applications. A clean removal retains the branch. Explicit reopen then creates a fresh checkout with a new private identity.

### Turn findings into a specification

Use an [initialized project](#set-up-a-local-git-project) with its worker running. Create and open a prototype, then exit any `ticket terminal` shell. On the trial card, enter a measurement and select **Record finding**. Record another measurement. **Post comment** remains available for a general note.

1. Choose **Propose a spec**. Check one finding and optionally an evidence reference. Each observation keeps the trial commit and indicates uncommitted changes. A reference alone cannot verify access to a file.
2. Choose **New child spec**, supply a new ID and title and choose the parent. For an amendment, choose **Revise existing** and select the document. Include a testable heading such as `## REQ-PRINT-002 — Warn about clipping` in the Markdown body and describe the impact.
3. **Preview diff** separates the selected behavior from the proposed wording. Check the source ticket, observation IDs, revisions and changed requirements. **Submit for review** saves the proposal without changing the branch, trial stage or approved text.
4. A reviewer can reject a draft with a reason. **Revise proposal** starts a separate draft. After abandoning a trial, open **Documentation changes** to see either record. Follow the message link to revisit a finding. If a selected finding changes, reload the baseline and choose the current findings before resubmitting.

Run the installed `dotvibe` command or substitute `node dist/apps/cli/dotvibe.js` from this checkout. Replace `ID` with the trial ticket and `MSG` with a current observation. Choose an existing parent and supply a Markdown body on standard input.

```sh
dotvibe ticket observe ID --text "The caption clips at a 12 mm margin."
dotvibe ticket findings ID
dotvibe spec propose SPEC-PARENT-001 --ticket ID --observation MSG --child SPEC-PRINT-001 --title "Margin warnings" --impact "Warn before printing." --text -
dotvibe spec proposals --ticket ID --json
```

Omit `--child` and `--title` to amend the named spec. Repeat `--observation` and `--artifact` for additional IDs. Repeat the preview command with identical input and `--authorize REVISION` to submit. Reuse the same request ID on a retry. To resubmit identical text after rejection, provide a new `--request-id`.

**Optional drafting help.** If the [analysis profile and worker](#ask-codex-a-read-only-question) were configured before creating the trial, use **Ask for drafting help** or run `dotvibe ticket ask ID --observation MSG --text -`. Review the exact input and instruction sources before repeating with `--authorize REVISION`. This authorizes one read-only text turn. An online request may consume provider quota. The worker sends no attachment payload or other findings. Read the output in **Local sessions** or `dotvibe ticket runs ID` and choose what wording to use. The suggestion creates no proposal or approval.

### Review selected changes

Use an [initialized project](#set-up-a-local-git-project) with its worker running. Create and open a prototype there. Commit two independent changes in the trial folder, for example a paper size and a color several lines apart. Exit any `ticket terminal` shell. Open the card and choose **Prepare integration**.

1. Choose **Hunks** or **Commits**. Select just the paper change. **Save selection** pins the committed trial revision. Uncommitted files and later commits stay in the trial.
2. Check the saved diff, then choose **Prepare candidate**. Copy the new folder path. Compare the candidate diff with the selection. The target stays in place. For a remote target, explicitly check its live branch with an online worker.
3. If the target also changed the paper size, resolve the listed conflicts in the candidate folder. Edit only the conflicting lines. Run `git add -- FILE` for each resolved file, **Refresh**, review the staged diff and choose **Accept staged resolution**. If the target moves again, prepare again. The earlier folder remains available.
4. [Review and authorize the project check](#authorize-one-local-check) on the final candidate. The script and all its inputs must be committed there. Refresh and verify that the check covers the displayed SHA. Supply current evidence for linked mandatory tests. **Return to trial** lets you change the selection.
5. To continue, choose the standard workflow in **Next workflow**. Review the required stages and confirm the candidate before choosing **Resume normal workflow**. This starts a new Spec visit on the same ticket. The trial remains accessible. Checks, review, human approval and branch rules apply again.

To reproduce the selection from the terminal, run these commands from the initialized project with the same worker home. Use `dotvibe` below for the built CLI. Replace `ID` and `HUNK` with the ticket and hunk IDs. Read the new `revision` after each change.

```sh
dotvibe ticket selection ID --json
dotvibe ticket select ID --revision TRIAL_REVISION --hunk HUNK
dotvibe ticket selection ID --json
dotvibe ticket prepare-integration ID --revision SAVED_REVISION
dotvibe ticket selection ID --json
```

Repeat `--hunk` or use one or more `--commit OID` options. After resolving and staging conflicts, inspect the latest selection and use `ticket resume-integration ID --revision RESOLUTION_REVISION`. The [selection contract](.vibe/docs/detailed_design/contracts.md#prototype-selection) covers supported changes and recovery. No selection command pushes a branch or merges a change.

## Clarify a spec inside a ticket

Open [Ticket discussion](dotvibe.html#dialogue) and try the offline example. Reply to the first question, send an ordinary comment, correct an answer and simulate a lost session. The right panel shows exactly what the scripted agent receives. Free text is stored as supplied. The scripted follow-ups do not interpret it. The offline thread resets on reload.

For the live two-tab example, use Node.js 24 and run `node demo/dialog.mjs` from the extracted root. Open the printed address in two tabs on the same machine. Reply in one and watch the other update. Stop with Ctrl+C. Restart to recover the thread from `.dotvibe-demo-v06/thread.json` in your home directory. Use sample text only. If a crash leaves `dialog.lock` behind, check that the process is no longer running before clearing the stale lock. No agent credentials, GitHub access or extra packages are needed.

Read [DV-039](.vibe/tickets/DV-039/ticket.md), [the interaction spec](.vibe/docs/specs/dialogue.md) and [the delivery contract](.vibe/docs/detailed_design/dialogue.md). Run `node --test demo/test-dialog.mjs` to check delivery, reconnection, restarts and the context payload. The prototype uses a script and local snapshots. Actual runner integration, Git synchronization and measured browser latency remain pending.

## Edit and simulate a workflow

Open [Workflow](dotvibe.html#workflow). The graph has 11 stages and 15 named exits. Select an arrow or its label to change the source, outcome or destination. You can also insert a stage on an existing path. Choose **Add stage** for a separate card. Drag from the green plus on one card to another, or choose **Draw arrow**, select two cards and name the outcome. **+ Exit** in the inspector provides a keyboard alternative.

1. Select **Tests** and follow **Failed** to **Fix**. The **Completed** exit returns to **Tests**. Select **Human approval** to see how to return to the spec, request a fix, approve or abandon.
2. Select **Simulate** and choose each result. A simulated ticket can reach **Done**, reach **Abandoned**, or pause at a visit limit. This preview runs no real checks and grants no approval.
3. Drag a card or select it with Tab and use the arrow keys to move it. Drag the background to pan. Zoom with the buttons or Ctrl/Command and the mouse wheel. **Fit** recenters the graph.
4. Removing a stage shows the connected exits that will disappear. Undo or redo any edit. **Check** identifies unreachable stages, missing exits and loops without an exit. Set the two traversal limits there.
5. Use **Export** before closing the page. **Open** reloads a JSON draft including its layout. Reloading the page otherwise returns to the packaged example. The editor does not publish to Git or modify active tickets.

The [viewer specification](.vibe/docs/specs/viewer.md) describes the target workflow editor. Drawing a return arrow does not reverse a merge or other external side effect. Deployment, real gate enforcement, provider configuration, live worker checks and workflow migration remain outside this offline editor.

## Expert consultations and worktree contexts

Open [DV-035](dotvibe.html#DV-035) to inspect how a logical context survives a checkout change. [DV-036](dotvibe.html#DV-036) adds local expert consultation. [DV-037](dotvibe.html#DV-037) and [DV-038](dotvibe.html#DV-038) cover reviewed knowledge and distributed routing. Read the [registry design](.vibe/docs/detailed_design/context-registry.md) or inspect the [Git expert](.vibe/agents/experts/git-worktrees.agent.md). These are proposed capabilities. The bootstrap project checks the profile registry and the local session decision rules without running an expert.

The bundled Git history is the earlier 0.3 development snapshot. The current files include 0.4 through 0.8 design additions outside that history. The daemon must verify registry revision 2 before executing an updated workflow. The package has no active sessions.

## Try a reusable profile

Open [Workflow](dotvibe.html#workflow). **Implementation** and **Fix** use one Developer profile and the same session group. Select **Fix → Session → New session**. The profile stays assigned and its conversation starts fresh. Set **Agent → None** to make the step manual. Select **Design** to assign the Developer or Spec analyst profile. Inspect the draft, download it as JSON or reset the preview. The saved project stays unchanged and no agent runs.

[The profile registry](.vibe/agents/index.yaml) refers to versioned instructions. Runtime fields are unset until a worker is configured. [The workflow](.vibe/workflow.yaml) references the profile IDs. This design snapshot uses revision 4 for the standard workflow, with no active sessions. A live project would require explicit migration of active tickets.

## Releases

Read the [release plan](.vibe/planning/roadmap.md) and [acceptance procedures](.vibe/tests/manual/lots.md). The first two required journeys are [live spec dialogue](.vibe/tickets/DV-039/ticket.md) and [manual prototyping](.vibe/tickets/DV-026/ticket.md). R2 requires [roles](.vibe/tickets/DV-005/ticket.md) and [shared work](.vibe/tickets/DV-100/ticket.md).

| Plan | Tasks | Outcome |
|---|---:|---|
| [R1 · Foundations](.vibe/releases/VER-001.yaml) | 59 | Take one idea from a live conversation or an isolated prototype to a tested, human-reviewed change. |
| [R2 · Team collaboration](.vibe/releases/VER-002.yaml) | 17 | Let two people share one project on separate machines and hand off a ticket safely. |
| [R3 · Release management](.vibe/releases/VER-003.yaml) | 22 | Determine which revision can ship and explain what still blocks it. |
| [R4 · Future](.vibe/releases/VER-004.yaml) | 8 | Investigate uncertain capabilities independently before scheduling implementation. |

The [project requirements](.vibe/docs/specs/product.md) are the root of the specification tree. The [release scope](.vibe/docs/specs/roadmap.md) tracks the 24 planning proposals. The [self-use specification](.vibe/docs/specs/self-hosting.md) distinguishes a planned deliverable from an accepted release. The design revision is independent of release numbering.

## Try it locally

| Task | Entry point |
|---|---|
| Explore the plan without installing anything | [Open the reader](dotvibe.html). Select a release, a ticket, a specification or a test procedure. |
| Inspect when to reuse an agent session | Open **Agent context** or run `python tools/session_policy.py` with Python 3.10 or later. |
| Try a sample backlog in a browser | [Open the in-memory demo](demo/backlog.html). It simulates Git and resets on reload. |
| Create a real isolated worktree in the sample project | Run `node demo/start.mjs` and open the printed address. Follow the [lab guide](demo/README.md). |
| Work on the actual project records | Use the bootstrap reader below. It reads the same files that produce the offline plan. |

### Bootstrap commands

Run these commands from the extracted root with Python 3.10+ and PyYAML 6. The build also needs Pandoc on the executable search path. On systems where the command is named `python3`, use that name throughout.

```sh
python tools/dotvibe.py check
python tools/dotvibe.py list
python tools/dotvibe.py brief DV-200
python tools/dotvibe.py case AG-200
python tools/dotvibe.py indexes
python tools/dotvibe.py build
```

To add a note to a working copy, use `python tools/dotvibe.py note DV-034 --author local:reviewer --text "Compare the two correction paths."` and rebuild. The author is a local label. A note cannot grant access, approve a candidate or move a card. Build only from trusted source files. The template is executable HTML.

The [ticket about continuity](.vibe/tickets/DV-034/ticket.md) links to the [specification](.vibe/docs/specs/context.md), [workflow](.vibe/workflow.yaml), [example handoff](.vibe/examples/context.yaml), [policy guide](.vibe/docs/detailed_design/session-policy.md) and [planned trials](.vibe/tests/manual/context.md). The reference policy takes verified inputs. A future daemon will check those inputs and start runners.

## Where to make changes

| Project record | Purpose |
|---|---|
| [Project manifest](.vibe/project.yaml) · [Instructions](.vibe/AGENTS.md) | Storage, source locale, approved work and evidence boundaries |
| [Backlog order](.vibe/planning/backlog.yaml) · [Planning rules](.vibe/docs/specs/backlog.md) | Release order, per-ticket ranks and the Immediate queue. Each ticket owns its target version. |
| [Ticket types](.vibe/ticket-types.yaml) · [Prototype workflow](.vibe/workflows/prototype.yaml) | The normal route and a manual experiment with explicit handoff |
| [System architecture](.vibe/docs/arch/system.md) · [Component catalog](.vibe/docs/arch/catalog.md) · [Flows](.vibe/docs/arch/flows.md) | Components, contracts, diagrams, and data ownership |
| [Technical contracts](.vibe/docs/detailed_design/contracts.md) · [Integration](.vibe/docs/detailed_design/integration.md) | Proposed daemon operations, Git behavior, event triggers and evidence retention |
| [Language policy](.vibe/docs/specs/localization.md) · [English catalog](locales/en-US.json) | US English is the only supported locale. Stable keys and source revision links prepare for future translations. Some preview labels still use English literals. |
| [Architecture decisions](.vibe/docs/arch/decisions.md) · [Historical comparison](.vibe/docs/specs/competitive-matrix.md) | Open design choices and the earlier market survey |

## Checks and boundaries

```sh
python -m unittest discover -s tools
node --test demo/test-app.mjs demo/test-git.mjs demo/test-dialog.mjs tools/test_reader.mjs
```

The local tools check project references, session selection and sample Git behavior. The [acceptance procedures](.vibe/tests/manual/project.md) require real product execution. This project uses the Git remote in the manifest. The bootstrap tools do not start a provider, publish changes or deploy. The trace example, release window, retention controls and device backlog use sample data. The live demo uses only its own local repository.

The bootstrap format is a proposed contract. The packaged reader supports this project schema. It does not implement the complete daemon, workflow editor, distributed locking, hosted synchronization, user administration or a fully localized UI.

## A local change made with this project

The project reader was used to inspect DV-034 and record a note. In a separate Git worktree, the direct-link regression check first failed. Commit 6c7183a adds links to the context example, specifications and tickets. The five reader checks then passed. The [run record](.vibe/trace/commits/dotvibe/6c7183ac461d1ccf46dfee73b71e65b4a3018fe2.yaml) links the change to DV-025, DV-034 and three specs. Human review is pending. No remote was configured.

The [Git bundle](history/dotvibe.bundle) preserves the two initial local commits and the follow-up profile change for inspection. It is an optional development snapshot. The profile change is on branch `dotvibe/DV-029`. The final package includes later evidence, notes and generated HTML outside the captured revisions. To inspect the candidate independently in a new directory, run the following commands from the extracted root.

```sh
git clone -b dotvibe/DV-034 history/dotvibe.bundle dotvibe-inspect
git -C dotvibe-inspect show --stat HEAD
```

### Explore documentation

Under **Documentation**, use **Specs** for the requirement tree and **Technical** for architecture and design. Expand a file and choose a heading to read that section. Draft files show their audit branch. Project files live under `.vibe/docs/specs`, `.vibe/docs/arch` and `.vibe/docs/detailed_design`.

From the checkout root, including a linked audit checkout, use the following read-only commands. Add `--json` for scripts. Substitute an ID from the list.

```sh
dotvibe docs list
dotvibe docs show SPEC-TAX-001
dotvibe docs show REQ-TAX-001
dotvibe docs links REQ-TAX-001
dotvibe docs links SPEC-TAX-001
dotvibe docs check
```

In a full-worktree sandbox, dotvibe supplies a read-only documentation CLI at `/opt/dotvibe/bin/dotvibe`. It comes first on PATH even with no host tools selected. No installation in the project is needed. It reads the granted checkout from any subdirectory. Pending edits are visible only through the analyst's `documentation` tool. Native ticket sessions need a workspace grant for these queries. Claude reviewers use Read, Glob and Grep to follow the same markers without a shell.

Links follow bracketed markers in technical Markdown. Check lists unresolved markers and requirements without design references. A link alone cannot establish that the implementation is correct.

### Validate a project analysis

Complete a new full-worktree analysis from **Configuration → Project init**. Read the initial drafts under **Documentation → Specs** and **Technical**. Return to the analysis and choose **Validate documentation** to commit and validate exactly those files on the local analysis branch. This does not call an agent. If the files changed, inspect the current draft first.

Alternatively, choose **Prepare documentation for review** to start a Codex authoring session with the selected analyst. This uses provider quota. The agent checks the documents against the checkout and can edit their Markdown. It submits a private commit through the worker. The original source SHA stays visible.

Use **Ask for documentation updates** to describe a correction. The same authoring session checks the edits and amends the private commit. Compare the candidate with its parent using `git show HEAD` in the displayed audit worktree. Choose **Validate documentation** only after reading the current revision. Validation is local. It neither merges nor pushes. Keep the branch and worktree intact during review. A new analysis replaces the active checkpoint. The reset helper refuses an unmerged audit commit.
