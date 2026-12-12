# Executable checks

The [backlog and HTTP tests](../../../demo/test-app.mjs) and [worktree tests](../../../demo/test-git.mjs) exercise the local example only. [Project checks](../../../tools/test_project.py) cover the project records. The manual scenarios define additional product requirements.

## UT-READER-005 · Direct project links

Build the snapshot, then run `node --test tools/test_reader.mjs`. The case named “a project link opens the requested decision, spec or ticket” checks that each supported fragment selects the right view on opening and an unknown fragment falls back to the release plan. The recorded candidate has five reader checks. The current reader also tests the workflow draft.

The [session-policy suite](../../../tools/test_session_policy.py) uses synthetic inputs to cover missing or changed bindings, including the profile and session group. The [project checks](../../../tools/test_project.py) reject incompatible role assignments and invalid modes.

## UT-READER-006 · Workflow draft

Run `node --test tools/test_reader.mjs` after rebuilding the snapshot. The final case verifies stage selection, profile reuse, fresh sessions, manual work, independent review, human approval and restoring defaults. The script runs with a simulated DOM. Visual behavior and file download still require browser verification.
