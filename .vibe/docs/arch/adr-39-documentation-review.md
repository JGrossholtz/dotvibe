# ADR-39 · Analyst verification and documentation decisions

Candidate for [SPEC-DOCREV-001](../specs/documentation-review.md) and DV-348. Extends ADR-35 and ADR-37 for new full-worktree analyses.

## Documentation queries [REQ-DOCREV-001] [REQ-DOCREV-002]

Use the same Markdown readers for CLI documentation queries and the sandbox documentation tool. Keep ownership separate from references. A requirement has a defining specification and may appear in multiple other specifications or design sections. Report missing references and design gaps. The analyst must assess the behavior and evidence.

### Sandbox command delivery [REQ-SBOXCLI-001] [REQ-SBOXCLI-002] [REQ-SBOXCLI-003]

DV-349 extends [ADR-37](adr-37-agent-workspaces.md). Bundle the documentation reader at build time with its dependencies and license notices. Mount the reader and Node runtime read-only. Prepend the private command directory to PATH to avoid relying on a host npm link. Resolve files under the fixed read-only checkout alias `/workspace`, independent of the current directory. The reader accepts only documentation queries. The native session uses its existing scoped command channel at the same executable path and delegates queries to the approved checkout tool. Without the workspace grant, that tool is unavailable.

The Claude reviewer still has only Read, Glob and Grep. Use these to follow markers. New analyst prompts explain the CLI and the pending-edit tool. Retain the previous prompt hash calculation for existing structured analyses.

## Analyst submission [REQ-DOCREV-003]

After discovery creates an initial outline and draft files, an explicit owner action starts a persistent Codex authoring session on the same audit checkout. The discovery passes remain ephemeral. Provide the project brief, commit guide, model, language settings and the reviewed sandbox. The analyst can edit the generated Markdown through unique replacements in a private buffer. The documentation tool sees pending edits. The shell sees the checkout. The analyst runs the check after the last edit and requests submission. The worker checks scope, identity, parseability and the candidate format before writing. It cannot certify the product behavior.

## Human validation [REQ-DOCREV-004]

Use an isolated Git index with the analyzed source as parent and only the recorded outputs. Keep the candidate SHA distinct from the source SHA. Move only the audit ref using its expected previous value. Revisions replace the candidate on that branch. Keep the private authoring session handle inside the worker checkpoint. Owner feedback, summaries, revisions and validation times survive worker restart. Recheck the branch, file hashes and worktree before accepting the exact candidate.

## Consequences

The owner can read both trees without authorizing another model call. Validation records a local decision. Adoption into the target remains a separate operation. Rewriting the branch outside dotvibe can invalidate the checkpoint and requires manual reconciliation. The authoring pass preserves stable definitions and filenames. Restructuring the hierarchy or changing the scope of discovery requires a new analysis. A fresh analysis replaces the current checkpoint.
