# DV-327 verification

Source and tests at `da197668b56922992b15625fca22ba4721c92838` on Linux with Node.js 22.22.1. The developer ran the following checks on December 15, 2026.

- **PASS** for the build and 47 automated checks across 13 files. The tests use offline protocol fixtures, disposable Git repositories and Chromium. They cover submodule revisions, content filtering, ticket type, independent reviewer access, editing, exact diff review, stale approval, idempotency, restart and unchanged target refs.
- **PASS** for manual inspection of the synthetic review capture. The changed file, requirement, revision and removed and added lines are visible in local evidence `DV-327-54fb6fe5-d219-46eb-832c-81207abb5cb7/pending`.
- **PASS** for an offline tool registration check with Codex CLI 0.177.4. An empty isolated thread accepted `project_files`, `read_source` and `edit_specification`. No model turn was requested.
- **NOT RUN** for live model behavior, independent AG-327, full product regression and release acceptance.

## Reproduce the automated checks

Use a checkout with development dependencies installed, Git, Bubblewrap and a Chromium executable selected by `DOTVIBE_BROWSER`. Run in Bash.

```bash
npm run build
node --test --test-concurrency=4 test/{spec-agent,project-sources,spec-edits,discussion-grant,turns,native-terminal,finding-assist,specification-ui,start-specification-ui,spec-approval,developer-session,stage-gates,specification}.test.mjs
```

The existing stage test initially expected the provisional branch. It failed on the parent revision too. The regression now checks the name selected by the analyst after Spec. The bootstrap reader and demo tests require `python3 tools/dotvibe.py build` first. The first attempt lacked the generated HTML. After generation all 35 reader and demo checks passed. The Python tools passed 37 checks.
