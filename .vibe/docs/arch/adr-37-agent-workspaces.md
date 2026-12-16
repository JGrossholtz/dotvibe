# ADR-37 · Agent access to ticket worktrees

Implementation candidate for [SPEC-WS-001](../specs/agent-workspaces.md) and DV-343 through DV-345. Human review is pending.

## Context

A code review or an architecture inventory often crosses modules. Fixed excerpts can omit the source of a behavior. The user also needs to recognize the ticket's folder and control which local tools can see the checkout.

## Decision

Use the Git worktree registered to the ticket. Derive a safe folder name from its initial title and append the stable ticket ID. Keep old registrations and the separate branch naming policy. Materialize local submodules in detached worktrees at the recorded Git links. A missing local dependency blocks preparation. Never fetch dependencies implicitly.

On Linux, persist approved PATH and additional directories in the worker database for this repository and knowledge store. Expose read-only mounts for the checkout and common Git directory. Full access includes other refs, previous revisions, Git configuration and committed files outside the inventory filters. Grant directories only on a trusted worker. A user who cannot share the entire checkout with the configured provider should leave the sandbox unconfigured.

Codex can request a command through the worker's workspace_shell tool. The native session can use the same tool through its ticket command channel. Each command runs in a separate offline Bubblewrap namespace with a private temporary filesystem. Mount selected directories read-only, set PATH in selection order, and provide the base shell and runtime libraries. Keep login files in the separate provider transport. The Print Studio Claude reviewer gets read tools and no shell. Git writes and approval gates stay with the worker. Use the [commit guide](../../../templates/agents/commits.md) for agent-authored prose. Existing automatic worker messages keep their own format.

This extends [ADR-36](adr-36-ticket-source-access.md) for configured projects. The filtered source tools remain available. Record the grant in the session scope. Do not silently widen the access of a paused discovery job.

## Discovery

For a new full-worktree run, extend [ADR-35](adr-35-project-discovery.md) with one overview followed by a request for each primary goal. Persist the overview in the audit worktree before asking for child outcomes. The analyst uses the same checkout and the saved file as context. The worker validates hierarchical names and source line ranges, assigns stable keys within the run, links draft specifications and architecture, and collects test evidence and gaps. Invalid reports pause the run. Preserve prior reports to resume. Never infer test success from a citation.

### Recover an invalid overview (DV-346)

The provider response schema uses an array of typed requirements. Each entry supplies its name, area, outcome, checkout-relative file and one-based integer line. Main entries also supply a functional domain. The worker attaches child names to the current parent. It validates citations against the saved inventory and continues to require a diagram. A rejected report stores a safe diagnostic and an item number when available. Send that feedback only on retry of the same step. Count tool calls without storing commands, raw tool output or provider transcripts.

On explicit resume, a rejected first pass with a matching previous prompt, no cached reports and no outputs can adopt the typed response format. Preserve the role, project instructions, selected revisions, branch and sandbox grant. Older jobs with accepted reports retain their original format. Restarting the worker alone makes no model request.

## Consequences

The UI can show progress by parent goal and browse the result in Specs. Existing filtered runs retain their own prompt and evidence format. A model can still miss a feature, cite the wrong behavior or produce invalid diagram syntax. Human review is required. A private temporary directory lasts one command, so multi-command builds must share a single invocation. Persistent writable build directories and general-purpose Claude ticket execution are outside this candidate.

## Codex tool dispatch [REQ-WS-002] [DV-AGT-01]

DV-350. Some standalone Codex builds route even a single dynamic tool through the bundled code mode host. For app-server requests with project tools, bind that executable read-only from the CLI installation using the same file checks as the runner. Include its identity in the reviewed program and recheck it at launch. Mount no installation directory. Probes, native sessions and requests without project tools keep the host disabled. The provider shell stays disabled. The worker still validates tool names, call IDs and arguments and runs workspace commands in a separate offline namespace.

To reproduce the transport check without an account, use a temporary home and a loopback Responses fixture with the installed CLI. Emit a Sol custom tool call in the functions namespace using exec to invoke workspace_shell. Verify that app-server requests the dynamic tool, the fixture receives its synthetic result and the final turn completes. A model simulation cannot verify live inference.

## Local source citation checks [REQ-WS-004] [REQ-WS-002]

DV-352. For full-worktree reports, validate paths against the saved inventory. Accept relative paths, the sandbox alias and the exact audit checkout prefix. Count lines locally on the selected Git blob, including trailing blank lines. Never read a path supplied by the analyst directly from disk. Exclude out-of-scope paths, empty files and binaries. Keep the existing content filters on source reads, batch analysis and command output.

The analyst can call check_source_location with file and line before submission. It returns validity and, for eligible text, the canonical relative path and line count. The worker repeats the check on submission. A range error identifies the item, eligible citation and valid line range. An unknown path is never echoed. On explicit resume only the failed step receives the correction instructions. Earlier accepted reports keep their keys. The first rejected overview must be generated again. A verified line range does not establish that the text supports the proposed behavior.

## Requirement names during discovery [REQ-WS-004]

DV-353. The 78-character marker path includes the domain, parent and separators. Tell the analyst the remaining child name length for each group. The check_requirement_names tool accepts the proposed names together, including domains for the overview. Run the same normalization, length, format and uniqueness checks on submission. Report the item number and relevant lengths without copying rejected content into diagnostics. Never truncate names or silently suffix duplicates.

Attach these rules after looking up the original report key. An explicit resume keeps the original prompts, branch and earlier reports. Send correction guidance only to the rejected step. An older generic failure cannot establish which name check failed.

## Two reading paths [REQ-DOCREV-005]

DV-354. The functional index links domains and nested topics. A requirement has a single definition in its domain when the source belongs to the project root. Retain the subproject owner or shared root for cross-repository navigation. Render the last marker segment as an initial title of at most ten words, keeping the complete behavior and citation separate. The analyst may refine the title when reviewing the draft. Earlier headings remain readable.

The system overview identifies people and boundaries. Ask the analyst to reuse block names as module headings across reports. Group exact matches and use the cited source file as a fallback for unnamed modules. Collect references to the implemented requirements at the module heading. Preserve coverage findings in the consistency report. Use the existing documentation review to reconcile cross-cutting accounts against code. No extra inference on read or migration of stored drafts.

## Local diagram rendering [REQ-DOCREV-005]

Lazy-load beautiful-mermaid only for fenced technical diagrams. A local dependency keeps Mermaid editable in Git and supplies SVG layout without a hosted renderer. Render the SVG in an image context and remove external font imports. Never insert project SVG into the page. A separate keyboard-accessible control over a rectangular block can select a matching heading in the same document. Ignore diagram-defined actions. Provide enlargement and source text, including a text fallback when rendering fails. This renderer supports a subset of Mermaid. Verify the source before relying on ambiguous notation.

## Shared documentation practice [REQ-DOCREV-005] [REQ-WS-004]

DV-355. Ship one US English guide with a fictional worked example. Copy it into initialized projects for reference. Like commit conventions, the worker supplies its packaged copy to discovery, documentation review and ticket agents, including reviewers. Keep project-specific choices in the editable instructions. Treat examples as illustrations only. Preserve the active response schema, language and tool restrictions. Include the guide in the preview and freeze it with new analyses so changes do not silently alter a resumed analysis.

## Module navigation [REQ-DOCREV-002] [REQ-DOCREV-005]

DV-356. Combine the overview and detail reports under the first matching module heading in generated technical drafts. Compare second-level headings case-insensitively within one architecture root. Preserve introductory paragraphs before child sections, including references. Ignore headings inside code fences. Apply the same grouping to the rendered view of previous analysis drafts. Keep their source and review identity intact.

## Owner review and analyst discussion [REQ-DOCREV-003] [REQ-DOCREV-004]

DV-357. An owner may validate the digest of a completed full-worktree draft directly. Reuse the private audit commit path with an empty edit buffer. Verify the resulting clean checkout before recording validation. Keep provider access independent. Questions and targeted corrections share one documentation conversation per audit. Only a correction can edit the document buffers. Bind later decisions to the resulting candidate.
