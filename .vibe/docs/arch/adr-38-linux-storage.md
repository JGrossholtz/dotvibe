# ADR-38 · Linux worker storage

Candidate for [SPEC-XDG-001](../specs/linux-storage.md) and DV-347. Human review is pending.

## Context

A shared worker directory makes it easy to stop the wrong project or discard another project's saved analysis during a trial reset. A runtime directory can disappear at logout.

## Decision

Use the canonical Git common directory to identify a local clone. Combine its readable parent name with the first 12 hexadecimal digits of its SHA-256 digest. Reject overlapping project directories, symlink redirection into a repository and insecure project directories. Separate private configuration, durable data, state and disposable caches as specified in REQ-XDG-002. Keep the SQLite lease next to the database so switching login sessions cannot start a second writer. Use a private state subdirectory when the runtime base is unavailable or unsafe.

For this layout, sandbox settings move from the database described by ADR-37 into a versioned YAML format in the private configuration directory. Keep the single-directory layout for explicit legacy workers and non-Linux defaults.

## Consequences

Moving a clone changes its key. Inspect paths before moving it. Existing shared or custom workers require explicit selection or a deliberate migration, including any Git worktree registrations. No automatic import, deletion or provider call occurs on first use. A reset backs up local data outside the active project directories. The owner manages retention of private backups.
