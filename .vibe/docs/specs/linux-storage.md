---
id: SPEC-XDG-001
parent: SPEC-DV-001
title: Linux project storage
revision: 1
status: draft
locale: en-US
---

# Linux project storage

Follow the [XDG Base Directory Specification](https://specifications.freedesktop.org/basedir/latest/) on Linux.

## REQ-XDG-001 — Resolve project paths automatically

Use a readable repository name and a stable suffix derived from its canonical common Git directory. Linked worktrees share the project. Separate clones with the same name must not share local state. With no override, init, doctor, start, view, status, stop and ticket operations use the same local paths. Show effective locations with dotvibe paths. Preserve explicit --home and DOTVIBE_HOME for legacy and isolated workers, with the flag taking precedence. A preview must not initialize a project.

## REQ-XDG-002 — Separate configuration and persistent data

Use absolute XDG environment values. Ignore empty or relative values and use the Linux defaults. Within each base, use dotvibe/projects/<project-key> for private per-project files.

| Base | Default | Contents |
|---|---|---|
| XDG_CONFIG_HOME | ~/.config | worker.yaml, projects.yaml and sandbox.yaml |
| XDG_DATA_HOME | ~/.local/share | runtime.sqlite, sessions, provider state, worktrees, audits and artifacts |
| XDG_STATE_HOME | ~/.local/state | logs and recovery state |
| XDG_CACHE_HOME | ~/.cache | disposable caches only |
| XDG_RUNTIME_DIR | Private fallback under the state directory | transient daemon connection information |

Keep the database and its single-writer lock together across logins. Use private directories outside the source tree. No cache loss may erase tickets, settings or analysis checkpoints. Keep versioned project knowledge in its configured location, normally .vibe. Avoid machine paths in shared records.

## REQ-XDG-003 — Restart an onboarding test safely

Provide a reset script that targets only the current embedded project, stops its worker, backs up local files and untracked knowledge, removes only verified disposable audit checkouts and branches, and starts a fresh initialization. Refuse tracked knowledge, unmerged work, unrelated checkouts in the managed folders or unexpected changes instead of forcing removal. Preserve other projects, source history, local source edits and the installed CLI. Display the backup location and the new private viewer link. Never run a model during reset.
