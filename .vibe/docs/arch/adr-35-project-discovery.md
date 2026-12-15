# ADR-35 · Separate local discovery from code analysis

Proposed candidate for [DV-318](../../tickets/DV-318/ticket.md) under SPEC-DV-001 revision 5.

## Context

An existing project may lack specifications, architecture, tests or initialized modules. Observing the checkout must be possible without running repository code, sharing content or changing the project. An explicit, potentially long analysis needs a stable source of truth and a review boundary.

## Decision to evaluate

Use Git tree entries, gitlinks, local module status and paths for a provider-free preview. Only inspect the root and selected local modules. Preserve actual and pinned commits separately. Keep selected links and exclusions in discovery.yaml in the chosen knowledge store. Only the owner can initiate a model run from a capable viewer link. Treat the reviewed set of files, checkout selection, language settings and source revision as one precondition. Refresh it before starting.

Use the existing read-only Codex transport with one dedicated role and one selected model. Submit committed text in batches. The analyst receives data only and cannot choose output paths. Fresh contexts avoid exceeding a single context window. Reduce the reports in groups and preserve the batch evidence for human review. No automatic import, test execution or provider retry. Keep completed reports in the worker database so the owner can resume after interruption. Check the provider binding and input fingerprint before resuming.

Create a new source worktree per run, even with external knowledge. Write draft Markdown, a test marker sidecar and an optional gap ticket under its .vibe directory. Defer pinning a workflow for this draft ticket. The owner must review and adopt the outputs in the intended storage mode. Preserve older worktrees. Never advance the target ref. Separate per-project worker language preferences influence prompts, leaving IDs, public APIs and the viewer language intact.

## Limits

Local path-based classification is fallible. Listing all files is distinct from understanding all behavior. Unknown, changed, omitted, binary, private, oversized and unavailable content can limit conclusions. Explicitly review the input list for confidential material. External knowledge without a source blob is inventory-only. Live quality, large-project cost and other runner adapters require further evaluation. The source and project tree can be heterogeneous, so this design leaves test tagging in a reviewable sidecar.

## Guided setup and progress

[DV-319](../../tickets/DV-319/ticket.md) separates worker connection, input review and analysis. The owner may inspect a trusted installed Codex executable and enable a returned model on the same worker without restarting. The daemon verifies the executable, configuration revision and inspected program binding. The viewer supplies no executable or credential. Existing runner restrictions take precedence.

Resolve selected modules to the Git objects recorded by the parent when those objects exist locally. Report both the inspected and checked-out revisions. Exclude unavailable blobs and operational data. Exclusions are best effort. Never check out a different submodule revision during analysis.

The sidebar polls the current job during a run. Show files checked, exclusions, then comparisons made across batches. Configuration includes recent file paths and a rolling window of provisional findings. Only the completed report lists final draft files. Resume rebuilds the counters using cached reports for the same scope.

## [SPEC-TRC-001] References in draft text

[DV-320](../../tickets/DV-320/ticket.md) uses literal bracketed IDs for [REQ-TRC-004] and [REQ-TRC-005]. Each specification has one definition per requirement. The architecture repeats the same identifiers next to the findings from each report, including repeated findings in separate sections. A batch groups evidence and does not establish that each component implements every requirement listed there. Keep existing unbracketed definitions readable. Native test links need a separate check of the actual assertions. A comment describes intent and cannot supply an execution result.

## [DV-321](../../tickets/DV-321/ticket.md) · History during discovery

For [REQ-TRC-002] and [DV-SDD-01], include an optional evidence pass at the reviewed revisions. The viewer presents the choice before a new analysis. The checkpoint preserves it. Existing checkpoints and callers without an explicit history flag keep file-only behavior.

Read reachable Git history in topological order and compare merges with their first parent. For reviewed files, join path change counts to the commits that last changed current lines. Keep full commit IDs in the local draft trace, indexed from one within each repository. Only numeric references, counts, current line ranges and repository labels accompany eligible text. Old file contents, author metadata and subjects are outside the provider contract. A rename may retain line attribution from an earlier path without counts for that path. The pass reads local objects and runs no external diff or text conversion command.

Read one repository per batch before comparing reports. Use smaller batches to leave room for individual rules. Investigate related changes together, including reversions. Check findings against observed code. History alone cannot establish a requirement or a passing test. Shallow repositories, unavailable Git output and oversized evidence reduce coverage. Surface partial history and retain the current source analysis. Linking a candidate requirement to an implementation still requires review.

## [DV-322](../../tickets/DV-322/ticket.md) · Reproducible project analysis

For [DV-SDD-01] and [REQ-TRC-005], bind the reading and synthesis instructions, language policy and optional history guidance to a prompt digest. Keep the requested effort on the job. Refuse to mix a previous prompt with new results on resume. A fresh run keeps the prior worktree and starts without cached reports.

Read source first. A reading report describes individual behaviors and cites the exact current path and one-based line. Check the location against that batch, including spans that split a line. Count exact duplicates once. A summary reconciles reports and adds no draft IDs. Record the model, effort, prompt digest, candidate and in-range citation counts, calls, provider time and markers needing a location check in the draft trace. The counters include settled attempts, including interrupted requests, and exclude cache hits. They measure observed work only. Semantic correctness, completeness and native test execution require separate evidence.

## [DV-331](../../tickets/DV-331/ticket.md) · Consolidate observations before assigning IDs

For [DV-SDD-01] and [REQ-TRC-005], the owner requested functional outcomes that can survive an implementation change. Keep the full set of distinct observations in the draft trace. The previous one-to-one mapping between observations and requirement IDs applies only to runs bound to the earlier prompt.

A new analysis compares reports and then groups observations with an in-range implementation citation. A second pass across batches sorts proposed outcomes by area and reconciles related claims. Each response can reference only IDs from its own input. Reject malformed proposals, merge exact normalized outcomes, and expand accepted references back to their original observations. Record counts, rejected proposals, source locations and architecture links. Reconciliation is bounded by the size of each group. A reviewer still needs to check meaning, omissions and duplicates across groups.

A separate owner action can reuse a completed checkpoint at the recorded commit. Read only the saved reports and the missing-citation map. Earlier checkpoints keep this map in their original trace header. Verify the prompt, draft and revision before using it. Copy the reading reports into a new checkpoint, with an empty functional response cache. Link to the original branch for detailed file and history records. Never send new source spans or edit the original draft during this action. Existing pause and resume controls apply to both paths.

## [DV-332](../../tickets/DV-332/ticket.md) · Configuration navigation

[DV-335](../../tickets/DV-335/ticket.md) updates the original placement. General owns language preferences. Agents hosts ticket sessions, access and profile files. Project init owns the analyst instructions, connection, model, effort, workflow setup, scope, progress and draft review. Keep pending scope and analyst selections mounted across tab changes. The analysis shortcuts open Project init. Opening a tab or saving defaults never starts a run.

## [DV-334](../../tickets/DV-334/ticket.md) · Project init instructions

Project init is the name of the initialization tab. Separate the editable project brief from the worker's response contract and evidence rules. Install the project analyst brief in `agents/project_init.agent.md`. A project without this file uses the packaged default. Display the project instructions and combined reading, comparison and consolidation text before a new analysis. Show the pinned instructions separately, including the two original phases for older checkpoints. The dedicated analyst receives no ticket-specific instructions.

An owner save checks the configuration revision and writes only the project brief. Freeze the selected text with the checkpoint and verify the full instruction digest on resume. A new consolidation uses the latest saved brief. Opening the editor and saving do not start an analysis.

The worker sends a JSON output schema with each request and checks the returned report before accepting it. It derives comparison progress from completed report groups and persists counters locally. A model cannot advance the counter by reporting its own percentage. The sidebar polls status every 1.5 seconds and the detail page every second while the worker is running.

## [DV-336](../../tickets/DV-336/ticket.md) · Read the analysis draft from Specs

The Specs viewer opens the current discovery draft when the project tree is empty. With project documents present, the viewer keeps project navigation and deep links as the default. Analysis draft opens a separate, read-only view. A running analysis reports its state until the generated file is ready. A paused analysis links back to Project init.

The authenticated viewer reads `GET /v1/discovery/specs` without submitting a path. Derive the expected filename from the registered branch. Verify the worktree root, HEAD, branch, output list, draft header, origin revision, markers and count. Reject redirected files. Compare legacy entries with their saved observations in order and flag citations outside the original batch. Display plain text only.

Group earlier observations by source folder and file. Group consolidated requirements by functional area. These are navigation groups. They confer no parent IDs, approvals, coverage or changes to the project tree described in [ADR-23](adr-23-specifications.md). Keep the original marker and source with each entry. The viewer filters the current draft locally and renders one page of results at a time. Consolidation still requires a separate owner action.

## [DV-337](../../tickets/DV-337/ticket.md) · Edit analyst phases

Extend DV-334 to support separate edits to the shared role, reading, comparison and functional consolidation. Keep the existing Markdown brief as the body. Store only customized sections in optional YAML front matter identified by `dotvibe_analyst: 1`. Validate the sections, check the owner and configuration revision, and atomically replace one file. Plain briefs still use packaged defaults.

The phase editor and the run review use the same composition function as the worker. Keep the evidence boundary, output contract, citation format, language and optional history policy under worker control. Preserve the earlier prompt bytes for unmodified projects and both earlier checkpoint formats. A new job snapshots the selected sections and brief. Resume checks the original instruction digest. Neither editing a prompt nor viewing a draft authorizes a model request.

## [DV-339](../../tickets/DV-339/ticket.md) · Consult evidence across batches

Extend the earlier observation-only contract through a reviewed source option. Reuse the ticket tools in [ADR-36](adr-36-ticket-source-access.md) against the frozen inventory. Search literal contents at the inspected Git commits and return excerpts only from eligible object IDs, including native tests in selected modules. Preserve omissions by default. At consolidation review the owner can explicitly reselect omitted paths from the original inventory, individually or by group. Recheck path and content exclusions before disclosure. Record the grant in the checkpoint and trace for this job only. It never changes the inventory, the browser build or future grants. Never grant local specification overlays or a newer checkout through this option. An older checkpoint or a caller without the option retains the previous scope.

All enabled phases can ask for more evidence. Only input observation IDs can form draft definitions. Keep proposed test assertions, conflicts and gap scenarios from consolidation with the review. Collect missing scenarios in one draft ticket. No source comment edits, native test results or adoption are implied.

## [DV-340](../../tickets/DV-340/ticket.md) · Subproject documents

For new functional drafts, identify selected Git modules and direct root packages with a Node, Python, Rust or Go manifest. Use the most specific path for each implementation citation. Keep each definition in one document. Index project and shared outcomes at the root and reference shared markers from each relevant child. A child with no local definitions makes no coverage claim. This structure organizes evidence for readers without requiring functional areas to mirror repository boundaries.

Preserve a manifest of IDs, filenames and hashes on the checkpoint. Verify every document before combining entries in Specs. Keep earlier single-document previews readable. The worker continues assigning numeric draft IDs. A proposed follow-up would bind immutable internal IDs to readable hierarchical aliases, preserve old aliases on moves, and reject collisions before adoption. No renaming or alias migration is part of this change.

## [DV-341](../../tickets/DV-341/ticket.md) · Explore an offline web app

The owner can select one committed web entry point when reviewing a new run with file access. Save the choice and the optional additional build scope with the job. A separate opt-in admits filtered or omitted application modules, styles and public asset images to the local build, including source code implementing exports. Preserve path exclusions for credential files and data dumps. This does not grant source search or read access to omitted files. Inspect the selected code before opting in because any content the app renders may reach the model.

Stage the selected Git objects in a temporary directory. Replace recognized client credentials in the disposable build. Run the server, driver and a fresh Chromium profile in a dedicated Linux bubblewrap namespace with no host network, home directory or provider account. Use installed Vite dependencies in test mode when available. They are local inputs and can differ from the historical lockfile. Otherwise serve static files. No package installation, arbitrary shell, live backend or reuse of a running browser. Restrict navigation to the local origin. Accept CSS-based interactions and return visible text, controls and one JPEG per call. Cancel and time out the child and discard its files. A preview is evidence only for the displayed interaction in this environment.

## [DV-342](../../tickets/DV-342/ticket.md) · Numbered markers

For new functional drafts and ticket specification edits, make the first two segments the stable key. Store the key in YAML and display the complete marker in Markdown. For example, [REQ-0143-DEVICE-MANAGEMENT.FIRMWARE-UPDATE:INSTALL.LOW-BATTERY] resolves to REQ-0143. Names describe a functional path, independent of the current file, display order or locale. A rename keeps the key. Resolve duplicate definitions by rejecting the tree. Prior unnumbered identifiers remain valid.

Agents propose English paths. Only the worker assigns numbers, with separate SPEC and REQ sequences starting at 0001, growing beyond 9999. The project worker shares SQLite reservations across local worktrees and scans current specs and reachable specification history for a minimum high-water mark. A canceled reservation can leave a gap. Committed numbers remain recoverable from Git. Uncommitted reservations require the original worker database. Disconnected clones cannot coordinate new reservations. Reject collisions on integration and review affected references.

A new audit is an independent draft. When reconsolidating the same source audit, use its original branch and normalized outcome to recover the same reservation regardless of order or a renamed path. Renaming an existing definition through the ticket editor retains its numeric key. Rewording an observation during a fresh inference can result in a new draft number. Review proposed matches before adoption. Never infer identity solely from similar wording across audits.

Keep the original prompt digest and output scheme for interrupted jobs. New runs accept a fourth path field after the existing source IDs, area and outcome. Preserve the inputs and verified citation boundaries, including for old observations. Domain pages point to single definitions in the project or subproject documents. Carry complete references into architecture, trace and user-requested native test comments. Automatic analysis never edits native tests.
