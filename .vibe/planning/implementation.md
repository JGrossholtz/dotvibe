# R1 implementation review

Baseline on December 12, 2026 at `ee1f8a0789a49a45caad60313ec8a53e3086cf32`. The [release record](../releases/VER-001.yaml) and [ranked task index](index.md) own scope and order. The [runtime proposal](../docs/arch/adr-07-runtime.md) is open for review.

## Starting point

- The bootstrap reader can check links, list the plan, show requirements and cases, add attributed notes and regenerate the HTML and trace matrix. Its seed-only checks require a rank, pinned specs and tests. They cannot validate an unplanned prototype in an empty project.
- The baseline links 158 requirements across 19 draft specs, 24 tracking epics, 100 tasks, 116 related procedures and 104 agentic definitions. R1 has 53 tasks and nine mandatory child paths. The two prior reader candidates belong to the historical bundle. No release has acceptance evidence.
- The offline graph is an editable JSON draft with a simulator. The Git lab makes real worktrees on sample data and starts one immediately. The two-tab demo persists local JSON snapshots and scripts replies. The reference policy selects sessions from supplied facts. None of these establishes product integration.
- A production CLI, daemon, viewer, recovery journal, index, enforcement of review gates, runner adapters, GitHub synchronization and cross-platform packages are missing at this revision.

The local baseline passed `python3 tools/dotvibe.py check`, `python3 tools/dotvibe.py list`, `python3 -m unittest discover -s tools` (35) and `node --test tools/test_reader.mjs demo/test-app.mjs demo/test-git.mjs demo/test-dialog.mjs` (31). The CSV matched `python3 tools/dotvibe.py matrix`. Linux, Git 2.53.0, Python 3.14.4, PyYAML 6.0.3, Node 22.22.1 and 24.22.3. The shell lacked the `python` alias. Restricted loopback and child processes caused EPERM before the native rerun. These are bootstrap results only.

## Delivery and acceptance

Within each row follow the task list, check the actual prerequisites and keep approval separate from implementation. Each row has an observable outcome and a repeatable exercise.

| Outcome | Tasks in order | Acceptance exercise |
|---|---|---|
| Save an idea before creating a workspace | DV-200 | Select `trial` while on `main`, omit the version and reload. Compare ticket ID, pinned workflow, refs, worktrees and adapter requests as in AG-200. |
| Try a change without losing work | DV-201, DV-202 | Open the selected base twice, edit tracked and untracked files, refuse a foreign folder, abandon and reopen. Check both edits and the reason survive with no delivery. |
| Use a local board across storage modes | DV-206, DV-207, DV-208, DV-209, DV-210 | Preview setup, run Doctor, restart the worker and reopen typed cards and attributed messages. Compare the source before and after external setup. |
| See questions immediately | DV-226 | Disable Git transport. Send 100 updates to two viewers, reconnect and verify one saved message per sequence. Measure local display p95 against 250 ms and show inference separately. Comments start zero runs. |
| Clarify with an actual provider | DV-212, DV-215, DV-221, DV-222, DV-227, DV-213, DV-228 | Run three turns, race two replies, correct one, restart and expire the handle. Check incremental context, one continuation and a separate human decision on the exact proposal. |
| Review selected changes and findings | Follow the ranked list through DV-205 | Test a failing change and its correction, reject stale evidence, select one change on a clean candidate, review a separate spec proposal and restore the original workflow. DV-204 needs DV-202, DV-249 and DV-250. DV-203 needs DV-201 and DV-235. DV-205 needs DV-201 and DV-225. |
| Verify daily use | DV-025 and the remaining R1 tasks through DV-214 | Exercise the editor, both providers, documentation, artifacts and external recovery on supported platforms. Use two real prototypes and a live discussion on dotvibe. Require AG-R1, MT-LOT-001 and a human decision on the tested SHA. |

## Candidate branches

On December 12, 2026 the project owner authorized preparing stacked development candidates from verified SHAs and pushing them to GitHub. Keep `main` as the integration target. Compare each increment with the preceding candidate and retain the actual base and test revisions. Direct development work may supply evidence while the workflow awaits review. A candidate branch is not an integrated dependency. Confirm the final target, repeat affected checks and obtain the required human decisions before integration. No merge or approval was authorized.

[DV-276](https://github.com/JGrossholtz/dotvibe/tree/dotvibe/DV-276/.vibe/tickets/DV-276) proposes the graph clarification on a separate planning branch. The current release inventory remains unchanged on the development stack until review.

## Reconciliation

- REQ-SELF-002 points at DV-025, already awaiting review for the bootstrap subset. Use that reader immediately. The ordered plan and explicit assignment start product work at DV-200. Keep end-to-end self-use pending.
- The original checkout had only `master` while the manifest and ticket targets use `main`. The owner requested `main` and an initial push. Remote publication of a branch grants no workflow approval or merge permission.
- The manual prototype can reopen after abandonment and delegate completion to the standard workflow. REQ-GRAPH-003 and REQ-GRAPH-004 require terminal resolutions and reachable completion. Define how to validate this boundary before activating edited workflows. Keep existing spec pins intact until review.
- REQ-PLAN-005 illustrates distinct routes for bugs and features. The seed maps both to the same workflow. Exercise custom routes with a separate test registry in DV-219.
- The stage policy `fresh` starts a **visit**. Calling the bootstrap policy for every reply would reset context. DV-227 must resume within that visit and DV-228 must recover from a verified checkpoint.
