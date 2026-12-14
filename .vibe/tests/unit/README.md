# Executable checks

The [backlog and HTTP tests](../../../demo/test-app.mjs) and [worktree tests](../../../demo/test-git.mjs) exercise the local example only. [Project checks](../../../tools/test_project.py) cover the project records. The manual scenarios define additional product requirements.

## UT-READER-005 · Direct project links

Build the snapshot, then run `node --test tools/test_reader.mjs`. The case named “a project link opens the requested decision, spec or ticket” checks that each supported fragment selects the right view on opening and an unknown fragment falls back to the release plan. The recorded candidate has five reader checks. The current reader also tests the workflow draft.

The [session-policy suite](../../../tools/test_session_policy.py) uses synthetic inputs to cover missing or changed bindings, including the profile and session group. The [project checks](../../../tools/test_project.py) reject incompatible role assignments and invalid modes.

## UT-READER-006 · Workflow draft

Run `node --test tools/test_reader.mjs` after rebuilding the snapshot. The final case verifies stage selection, profile reuse, fresh sessions, manual work, independent review, human approval and restoring defaults. The script runs with a simulated DOM. Visual behavior and file download still require browser verification.

## UT-READER-007 · Complete ticket details

[DV-025](../../tickets/DV-025/ticket.md) · REQ-SELF-001 · REQ-SELF-002 · [AG-025](../agentic/AG-025.yaml)

Build the project snapshot with `python3 tools/dotvibe.py build`, then run `node --test tools/test_reader.mjs`. The [ticket sections check](../../../tools/test_reader.mjs) opens DV-025, compares the acceptance criteria with the current scope and checks multiline text, untrusted markup and a ticket without headings.

## IT-PROTO-001 · Save and reopen a manual ticket

[DV-200](../../tickets/DV-200/ticket.md) · [REQ-PROTO-001](../../docs/specs/prototyping.md#req-proto-001--create-a-prototype-or-switch-an-existing-ticket) · [AG-200](../agentic/AG-200.yaml)

Run `npm ci` and `npm test` from the project root with Node.js 24, Git and Python 3. The [native tests](../../../test/prototype.test.mjs) use [temporary fixtures](../../../tools/fixture.py). They compare refs, the worktree inventory and checkout status, read the record in a new process and observe process launches and fetch requests. A separate [bootstrap regression](../../../tools/test_project.py) preserves titles containing triple dashes. Independent acceptance and switching an existing task are separate checks.

## IT-PROTO-002 · Prepare and verify a checkout

[DV-201](../../tickets/DV-201/ticket.md) · REQ-PROTO-002 · REQ-PLAN-006 · [AG-201](../agentic/AG-201.yaml)

Run `npm test` for the [worktree checks](../../../test/worktree.test.mjs). Open from a non-default branch, move the base, compare edited file hashes across processes and reject a foreign registration or replaced checkout. The tests use local Git repositories. Remote prerequisite integration and provider execution need separate evidence.

## IT-PROTO-003 · Retain experiments on closure

[DV-202](../../tickets/DV-202/ticket.md) · REQ-PROTO-003 · REQ-PROTO-005 · [AG-202](../agentic/AG-202.yaml)

Run `npm test` for the [terminal and cleanup checks](../../../test/abandon.test.mjs). An actual shell edits three classes of file and tries concurrent actions. Compare file hashes, the Git inventory and the sequence of closure and reopen decisions. Exercise staged, ignored, untracked and hidden work separately, Git locks, new commits and explicit clean removal. Interactive provider sessions, attaching evidence and later integration have their own acceptance paths.

## IT-PROTO-004 · Verify a selective integration candidate

[DV-204](../../tickets/DV-204/ticket.md) · REQ-PROTO-006 · [AG-204](../agentic/AG-204.yaml)

Run `npm run build` then `node --test test/selection.test.mjs test/prepare.test.mjs test/prepare-recovery.test.mjs test/prepare-remote.test.mjs test/prepare-checks.test.mjs test/prototype-workflow.test.mjs test/prototype-handoff.test.mjs test/prepare-cli.test.mjs test/selection-ui.test.mjs` on Linux with Bubblewrap and Chromium. Start with the [selection tests](../../../test/selection.test.mjs). Compare the original and selected text, move the target, stage a resolution and compare the final diff and SHA. Check a stale grant, a changed registration, a remote ref in a local bare repository and a worker restart. Verify the viewer handoff on a disposable project. Every run must leave the trial and target intact.

## IT-PROTO-005 · Propose a spec from trial findings

[DV-203](../../tickets/DV-203/ticket.md) · REQ-PROTO-004 · [AG-203](../agentic/AG-203.yaml)

Run `npm run build` then `node --test test/findings.test.mjs test/prototype-spec.test.mjs test/prototype-review.test.mjs test/finding-assist.test.mjs test/prototype-spec-ui.test.mjs` on Linux with Chromium and Bubblewrap. The [finding tests](../../../test/findings.test.mjs) compare clean, changed and hidden inputs on registered Git worktrees. Check the [child and amendment previews](../../../test/prototype-spec.test.mjs) and [review records](../../../test/prototype-review.test.mjs). Reject the first draft in a disposable fixture, resubmit, restart and abandon. Verify distinct IDs, original references and unchanged refs and baseline. Exercise a concurrent close, stale findings, unrelated evidence and competing IDs in the [viewer](../../../test/prototype-spec-ui.test.mjs). The [drafting checks](../../../test/finding-assist.test.mjs) use a synthetic offline peer for Sol and Astra. No live inference, project approval or release follows from these checks.

## IT-PROTO-006 · Switch a task to manual experimentation

[DV-205](../../tickets/DV-205/ticket.md) · REQ-PROTO-001 · REQ-PROTO-003 · [AG-205](../agentic/AG-205.yaml)

Run `npm run build` then `node --test test/migration.test.mjs test/migration-roundtrip.test.mjs test/migration-recovery.test.mjs test/migration-selection.test.mjs test/migration-ui.test.mjs` on Linux with Chromium and Bubblewrap. The [preview checks](../../../test/migration.test.mjs) compare a running feature, Git refs and evidence before and after declining. The [round trip](../../../test/migration-roundtrip.test.mjs) preserves local edits and attachments and reopens checks. Compare [recovery](../../../test/migration-recovery.test.mjs) after rollback, export interruption, stale answers and limits. Verify the [selected return](../../../test/migration-selection.test.mjs) on a bug with newer workflow defaults and check a linked pull request separately. In the [viewer](../../../test/migration-ui.test.mjs), exercise keyboard controls, a delayed refresh, a narrow display and the Prototypes board. These fixtures use a synthetic offline provider. Live inference, external publication and human project decisions remain separate.

## IT-INIT-001 · Set up and diagnose a project

[DV-206](../../tickets/DV-206/ticket.md) · DV-INIT-01, DV-INIT-02, DV-INIT-03 · [AG-206](../agentic/AG-206.yaml)

Run `npm test` for the [setup checks](../../../test/setup.test.mjs). Verify remote HEAD detection, no writes on preview, repeat setup with custom content, permissions, refusal of redirected files, redaction and missing tools. Disposable POSIX executables exercise installer and authentication boundaries including failure. Windows runners skip these shell fixtures. No installation, account, model request or real GitHub access is implied.

## IT-STORE-001 · Compare knowledge roots

[DV-207](../../tickets/DV-207/ticket.md) · DV-STORE-01, DV-STORE-02, DV-STORE-03 · [AG-207](../agentic/AG-207.yaml)

Run `npm test` for the [storage checks](../../../test/storage.test.mjs). Read a shared Markdown record after process restarts in all three modes. Check local registration, branch mapping, linked checkout routing, unchanged source status, refs and configuration, and refusal of missing, substituted or overlapping roots. External Git uses an independent repository without a submodule.

## IT-WORKER-001 · Restart a private worker

[DV-208](../../tickets/DV-208/ticket.md) · DV-WRK-01, DV-NFR-01, DV-NFR-03 · [AG-208](../agentic/AG-208.yaml)

Run `npm test` with local process and loopback access. The [daemon tests](../../../test/daemon.test.mjs) start real CLI processes and request the ticket over authenticated HTTP. Check declared and detected capabilities, offline operation, stale sync, read access, duplicate startup, shutdown preconditions and credential rotation after a hard stop. The optional executable sentinel uses a POSIX fixture. Hardware authorization, remote conflict management and real models need separate evidence.

## IT-BOARD-001 · Preserve task and target metadata

[DV-209](../../tickets/DV-209/ticket.md) · DV-TKT-01, DV-TKT-06 · [AG-209](../agentic/AG-209.yaml)

Run `npm test` for the [Git target checks](../../../test/targets.test.mjs). Create a feature and bug on two remote branches and compare metadata in a fresh process. Delete or move the remote ref behind a stale tracking ref and check for zero new checkouts. Verify one worktree on the unchanged branch. A local bare repository supplies the remote. Browser and platform coverage is separate.

## IT-BOARD-002 · Use the local Kanban board

[DV-209](../../tickets/DV-209/ticket.md) · DV-TKT-01, DV-TKT-06, DV-UI-01 · [AG-209](../agentic/AG-209.yaml)

Run `npm test` with Playwright Chromium, a Chromium executable on PATH or `DOTVIBE_BROWSER` set to its path. Browser tests report a skip if none is available. Inspect the skip count before reporting coverage. Exercise [one-time access and retry](../../../test/board.test.mjs) and the [browser flow](../../../test/kanban.test.mjs). Verify card metadata after reload, rejection after remote deletion and survival of a prototype checkout after abandonment. Screenshots from synthetic fixtures are local only. Repeat independently on Windows, macOS and Linux.

## IT-THREAD-001 · Preserve attributed messages

[DV-210](../../tickets/DV-210/ticket.md) · DV-TKT-02 · [AG-210](../agentic/AG-210.yaml)

Run `npm test` with Chromium and loopback access. The [thread exercise](../../../test/thread.test.mjs) compares Markdown records and a fresh worker import, retries after a lost response and tests immutable source conflicts. A POSIX test interrupts export with directory permissions and verifies recovery. A one-shot offline comment is replayed through the daemon and a competing writer is refused. The [browser exercise](../../../test/discussion.test.mjs) checks the correction link, actor labels, mobile layout and preservation of an unsent draft. The agent note is an explicit CLI operation. No model is involved.

## IT-CHAT-001 · Pause and answer within Spec

[DV-226](../../tickets/DV-226/ticket.md) · REQ-CHAT-001, DV-TKT-07 · [AG-226](../agentic/AG-226.yaml)

Run `npm test` for [question and answer checks](../../../test/questions.test.mjs). Verify assignment, three explicit questions in one visit, separate comments, protected authorship, restart, duplicate receipts and a two-client answer race. Inspect the portable ticket status and the worker's queued answer IDs. Change the pending decision in the fixture and verify a conflict without adding a reply. These are CLI-driven follow-ups without an inference call.

## IT-CHAT-002 · Observe saved messages in two browsers

[DV-226](../../tickets/DV-226/ticket.md) · REQ-CHAT-001, REQ-CHAT-002, DV-TKT-07 · [AG-226](../agentic/AG-226.yaml)

Run `npm test` with local Chromium and loopback access. The [live exercise](../../../test/live.test.mjs) opens two separate browser contexts with independent grants. Disable remote transport, test an explicit question and answer, then send 100 comments through the first viewer. Compare all saved IDs, queued turns and a disconnect with a later reconnect. POSIX runs guard the optional provider and GitHub CLI executables with launch sentinels.

The daemon records monotonic request receipt in `X-Dotvibe-Received-Ns`. A second viewer observes the saved row in the viewport, waits for a rendered frame and reports it over browser IPC to a test process using the same machine's monotonic clock. The elapsed time includes observation overhead. Inspect the 95th smallest measurement against the proposed 250 ms threshold. Check the TAP diagnostics for the ignored run's timings and screenshots. No provider latency is inferred.

## IT-CTX-001 · Select a session for a verified turn

[DV-212](../../tickets/DV-212/ticket.md) · REQ-CTX-001, REQ-CTX-002 · [AG-212](../agentic/AG-212.yaml)

Run `npm test` for the [session selection checks](../../../test/sessions.test.mjs). Inspect the redacted replay table and reopen the worker database after a simulated interruption. Change each compatibility input independently. Verify an isolated review, a compatible Fix and the lack of a session in a test action. These checks use private test handles without contacting a provider. The [workspace checks](../../../test/fingerprint.test.mjs) compare real Git index and filesystem changes, including same-size untracked replacements. A Linux link check verifies the external target stays outside the digest.

## IT-AGP-001 · Check stage modes and reusable profiles

[DV-215](../../tickets/DV-215/ticket.md) · DV-FLOW-01, DV-FLOW-02, DV-FLOW-06, REQ-AGP-001, REQ-AGP-002 · [AG-215](../agentic/AG-215.yaml)

Run `npm test` for [workflow validation](../../../test/workflow.test.mjs). Compare active files and refs before and after each draft. Verify profile reuse and six modes. Reject unknown, duplicate or unsafe profiles, missing instructions, unsuitable roles, agent settings on gates and invalid destinations. Create two tickets and verify a single immutable snapshot. Change the project revision and create another. Reopen the first ticket and check its old route. Damage the snapshot and verify the remaining checkout is refused. A successful load has no authority to activate a graph or execute a stage.

The [settings checks](../../../test/profiles.test.mjs) exercise invalid, concurrent and replayed draft requests across restart. In Chromium, inspect the Developer profile and change Design to assisted. Verify the affected stages, error messages, reload and mobile layout. Confirm that the active revision stays unchanged.

## IT-WORKER-002 · Authorize an isolated local check

[DV-221](../../tickets/DV-221/ticket.md) · DV-WRK-02, DV-NFR-02, DV-NFR-04 · [AG-221](../agentic/AG-221.yaml)

Run `npm run build` then `node --test test/actions.test.mjs` on Linux with Bubblewrap and user namespaces. The [exercise](../../../test/actions.test.mjs) uses a real worker and Git worktree. The fixture supplies the queued Test stage directly. Confirm the missing capability, protected owner route, stable preview, changed script refusal and one explicit grant. The test module checks the read-only worktree inputs, isolated loopback and inaccessible private settings. Compare refs, hashes and status. Inspect the recovered receipt, output suppression, duplicate request and crash reservation. Physical hardware and distributed exclusion are outside this exercise. Treat a missing isolation adapter as blocked for AG-221.

## IT-CODEX-001 · Supervise an authorized Codex turn

[DV-222](../../tickets/DV-222/ticket.md) · DV-AGT-01, DV-AGT-02, DV-UI-03 · [AG-222](../agentic/AG-222.yaml)

Run `npm run build` then `node --test test/turns.test.mjs` on Linux with Bubblewrap. The [transport checks](../../../test/turns.test.mjs) launch an offline protocol peer. Test preview invalidation after changing the executable, worker and synthetic login. Compare event order and replayed receipts, cancel one exact turn, inspect the released slot and refuse malformed, private or mismatched output. The fixture cannot establish provider acceptance. AG-222 requires a separate authorized live account and a disposable project with synthetic input.

The [browser exercise](../../../test/turn-ui.test.mjs) follows the same lifecycle in Chromium. Inspect the active session, keyboard log control, stop action, completed reply and restored history. Check desktop and phone layouts. The browser has no launch grant.

[Catalog checks](../../../test/models.test.mjs) cover an allowed model on the second page, a different default, a contradictory thread binding, hidden entries and a repeated cursor. On a separately authorized machine with multiple installations, run `doctor --models codex` in disposable worker homes pointing to each binary. Compare the visible count, requested model intersection and CLI versions. Discovery sends no inference turns.

## IT-CHAT-003 · Resume a clarification visit

[DV-227](../../tickets/DV-227/ticket.md) · REQ-CHAT-003, REQ-CHAT-004, DV-TKT-07 · [AG-227](../agentic/AG-227.yaml)

Run `npm run build` then `node --test test/codex-session.test.mjs test/continuation.test.mjs test/sessions.test.mjs test/continuation-ui.test.mjs test/board-order.test.mjs` on Linux with Bubblewrap. The [adapter checks](../../../test/codex-session.test.mjs) enforce a private thread. The [worker exercise](../../../test/continuation.test.mjs) uses a disposable, offline protocol peer. Inspect the synthetic input received inside the namespace, race answers, add a note during inference and restart during the wait. Verify one delivery per answer, the resumed cursor and the released slot. Change a worktree and a binding, restore an older grant and check the queued receipt. In Chromium, check [two viewers and the phone layout](../../../test/continuation-ui.test.mjs), the provider disclosure, one-time review of a saved legacy reply and a [delayed board response](../../../test/board-order.test.mjs). Use only an independently authorized, real provider for the agentic case. Treat missing-session reconstruction and a human decision as separate exercises.

## IT-CHAT-006 · Start a reviewed discussion from a backlog task

[DV-278](../../tickets/DV-278/ticket.md) · REQ-CHAT-001, REQ-CHAT-003, REQ-CHAT-005, DV-TKT-04, DV-TKT-07, DV-AGT-02, DV-WRK-02 · [AG-278](../agentic/AG-278.yaml)

Run `npm run build` then `node --test --test-concurrency=2 test/discussion-grant.test.mjs test/start-specification-ui.test.mjs test/kanban.test.mjs test/continuation-ui.test.mjs test/specification-ui.test.mjs` on Linux with Bubblewrap and Chromium. The [permission checks](../../../test/discussion-grant.test.mjs) exercise one-time links, expiry, command restrictions, reviewed input drift, duplicate confirmation and the exact message delta on resume. The [viewer checks](../../../test/start-specification-ui.test.mjs) cover a long backlog ticket, keyboard start, two viewers, manual access, disabled configuration, mobile layout and reviewed access. Check the next response after an A5 answer and the absence of a counter. The related board, continuation and proposal tests protect remote validation, prototypes and independent approval. These tests use an offline protocol fixture. Observe a real authorized provider separately for AG-278.

## IT-CTX-003 · Reconstruct a pending answer

[DV-213](../../tickets/DV-213/ticket.md) · REQ-CTX-003 · [AG-213](../agentic/AG-213.yaml)

Run `npm run build` then `node --test test/pins.test.mjs test/checkpoint.test.mjs test/recovery.test.mjs test/check-evidence.test.mjs test/recovery-ui.test.mjs` on Linux with Bubblewrap and Chromium. Inspect the [selected sections](../../../test/pins.test.mjs) and [transactional handoffs](../../../test/checkpoint.test.mjs). The [recovery test](../../../test/recovery.test.mjs) pauses the receiving socket, kills the worker after the answer is durable and removes the synthetic native session while stopped. Replay the same command after restart. Count one saved answer and one delivery, then recheck the refreshed requirements, receipt, candidate, Git refs and session count.

The [evidence exercise](../../../test/check-evidence.test.mjs) runs a real isolated local module on a disposable Test fixture. Change the candidate, criteria and a declared ignored input, then check stale results. In [Chromium](../../../test/recovery-ui.test.mjs), inspect the expanded checkpoint and phone recovery instructions. The offline protocol peer only verifies worker behavior. Keep the independent reviewer and human approval checks in MT-CTX-003 separate.

## IT-CHAT-005 · Correct a proposed decision

[DV-228](../../tickets/DV-228/ticket.md) · REQ-CHAT-001, REQ-CHAT-004, REQ-CHAT-005 · [AG-228](../agentic/AG-228.yaml)

Run `npm run build` then `node --test test/corrections.test.mjs test/revisions.test.mjs test/specification.test.mjs test/spec-approval.test.mjs test/specification-ui.test.mjs` on Linux with Bubblewrap and Chromium. Inspect the [correction chain](../../../test/corrections.test.mjs) and [revision across restart](../../../test/revisions.test.mjs). Verify one effective value per question in a fresh context. Keep an unresolved question live and reject a result overtaken by a human reply. Recheck the [review diff](../../../test/specification.test.mjs) against both response receipts and the candidate. Confirm that comments, imports and agent requests cannot open the gate.

The [decision tests](../../../test/spec-approval.test.mjs) use a synthetic viewer inside a disposable worktree. Submit an explicit decision twice. Compare receipts, edit the original answer and verify the old approval has expired. Repeat with a worktree edit and restart. In [two Chromium windows](../../../test/specification-ui.test.mjs), compare earlier and current criteria, inspect the phone layout, retain an unsent reply and reject a last-minute edit. An offline provider and a simulated viewer establish only the local behavior. AG-R1 still requires a real change, a real provider and a separate human decision.

## IT-ROAD-003 · Route an inbox decision

[DV-003](../../tickets/DV-003/ticket.md) · REQ-ROAD-003 · [AG-003](../agentic/AG-003.yaml)

Run `npm run build` then `node --test test/deadline.test.mjs test/inbox.test.mjs test/inbox-ui.test.mjs test/live.test.mjs` on Linux with Bubblewrap and Chromium. Start with the [deadline checks](../../../test/deadline.test.mjs) in another time zone. Inspect [viewer snapshots](../../../test/inbox.test.mjs) before and after a restart. Include a missing deadline, a stale draft, an approved proposal, restricted evidence and an unreadable manifest.

In the [browser exercise](../../../test/inbox-ui.test.mjs), compare desktop and phone layouts. Open the reviewed proposal and evidence links. Reload the first question and answer it. Verify the input ID and resumed visit against the offline peer. Compare the second visit byte for byte, watch the old question disappear in both viewers and reject its old link. Wait for one warning to expire without changing the manifest. No live inference, evidence payload or release approval is involved.

## IT-I18N-001 · Preserve machine identifiers

[DV-242](../../tickets/DV-242/ticket.md) · REQ-I18N-001 and REQ-I18N-003 · [AG-242](../agentic/AG-242.yaml)

Run `npm run build` then `node --test test/catalog.test.mjs test/locale.test.mjs test/locale-ui.test.mjs test/unicode.test.mjs`. Verify that [damaged catalog entries](../../../test/catalog.test.mjs) fail by key. Switch the [CLI](../../../test/locale.test.mjs) between US English and two unavailable locales. Compare singular and plural forms, source YAML, JSON, technical stage IDs, errors and Git trailers. Format instants on both sides of the Paris daylight saving change. Keep the UTC field and release ID intact.

Verify [mixed-script text](../../../test/unicode.test.mjs) against the original bytes with a new worker and a converted Markdown checkout. Check the [Chromium layout](../../../test/locale-ui.test.mjs) with a long test-only string at 360 pixels and a custom stage name in three browser languages. The calendar exercise covers formatting only. Document translations belong to DV-243.

## IT-BLG-001 · Change a release plan

[DV-231](../../tickets/DV-231/ticket.md) · REQ-REL-001, REQ-REL-002, REQ-BLG-001, REQ-BLG-002 and DV-TKT-05 · [AG-231](../agentic/AG-231.yaml)

Run `npm run build` then `node --test test/backlog.test.mjs test/versions.test.mjs test/retarget.test.mjs test/backlog-ui.test.mjs`. Compare the [portable view](../../../test/backlog.test.mjs) and [version receipts](../../../test/versions.test.mjs) after a restart. Inject a failed acknowledgment and a competing edit. Check that the edit survives and that replay restores one history entry.

Verify [target changes](../../../test/retarget.test.mjs) in a clean clone. Inspect the prior PR, history, target, refs and discussion. Use [Chromium](../../../test/backlog-ui.test.mjs) to move a P2 before a P1, defer one child, reload and inspect a stale form in another window. Repeat the move on a 360-pixel viewport. A second physical machine and assignment filters require separate checks.

## IT-BLG-002 · Handle urgent and personal work

[DV-232](../../tickets/DV-232/ticket.md) · REQ-BLG-003, REQ-BLG-004, REQ-BLG-005, REQ-BLG-006, REQ-ROAD-002 and DV-TKT-05 · [AG-232](../agentic/AG-232.yaml)

Run `npm run build` then `node --test test/immediate.test.mjs test/identity.test.mjs test/github-assignments.test.mjs test/dispatch.test.mjs test/actions.test.mjs test/immediate-ui.test.mjs test/identity-ui.test.mjs`. Use a Linux worker with Bubblewrap and Chromium. Inspect the [shared order](../../../test/immediate.test.mjs) before and after restoring two urgent tickets, retargeting one and interrupting a prototype closure. Compare saved ranks and exact ticket bytes during an active run.

Use [two viewers](../../../test/immediate-ui.test.mjs) to invalidate a move. Delay both reads after saving an identity and change the order from the other viewer. Verify that My tickets opens with the assigned row when the latest response arrives. Select [My tickets](../../../test/identity-ui.test.mjs) on a shared assignment and a prototype, then combine filters at desktop and phone widths. Clear the identity, restart and inspect [local identity](../../../test/identity.test.mjs) and [linked assignments](../../../test/github-assignments.test.mjs) separately. Verify a changed destination invalidates the cache.

Queue [three replies](../../../test/dispatch.test.mjs) behind a held worker slot and change the order. Reopen with one free slot and verify the provider input order and thread bindings. Check the [next eligible task](../../../test/actions.test.mjs) with missing resources, active work and a hidden match. Keep the grant unchanged. The protocol and GitHub CLI peers are synthetic and use no real provider.

## IT-TRC-001 · Inspect an explicit change

[DV-237](../../tickets/DV-237/ticket.md) · REQ-TRC-001 and REQ-TRC-002 · [AG-237](../agentic/AG-237.yaml)

Run `npm run build` then `node --test test/revisions-git.test.mjs test/trace.test.mjs test/trace-http.test.mjs test/trace-ui.test.mjs`. For [UT-TRC-001](../manual/integration.md), check [the Git reader](../../../test/revisions-git.test.mjs) and [reverse queries](../../../test/trace.test.mjs). Import one synthetic change twice. Compare full IDs across two tickets, two specs and one rule. Confirm that prose, repeated fields and suggestions add no extra link. Delete the disposable index, reopen and inspect a different history and a broken ref.

Compare the [authenticated routes](../../../test/trace-http.test.mjs) with CLI results, then hold a competing cache transaction. Exercise the [browser](../../../test/trace-ui.test.mjs) with keyboard controls at desktop and phone widths. Follow a link in both directions. Close the explorer with Escape and check the draft comment. Use a project search to count a change shared by two children.

## IT-TRC-002 · Compare current and historical results

[DV-239](../../tickets/DV-239/ticket.md) · REQ-TRC-004, REQ-TRC-005 and DV-SDD-02 · [AG-239](../agentic/AG-239.yaml)

Run `npm run build` then `node --test test/test-catalog.test.mjs test/results.test.mjs test/coverage.test.mjs test/archive.test.mjs test/coverage-http.test.mjs test/coverage-ui.test.mjs`. Compare the [matrix](../../../test/coverage.test.mjs) before and after each change in [MT-TRC-003](../manual/integration.md). Retain separate counts for links, coverage, validation and exemptions. Exercise the decision input with synthetic values only.

Open the [catalog](../../../test/test-catalog.test.mjs) and [record results](../../../test/results.test.mjs) for two of three cases in a disposable project. Check the original procedure after editing it. Remove a private report, tamper with a fixture and expire evidence. Confirm the [prior record](../../../test/archive.test.mjs) is historical. Compare both views of the same run in the full and release histories. Keep different attempts, conflicting observations and the fallback if a receipt is missing. Check [authenticated reads](../../../test/coverage-http.test.mjs) and use [Chromium](../../../test/coverage-ui.test.mjs) to follow a requirement and compare two versions at desktop and phone widths.

## IT-WFK-001 · Apply a verified outcome

[DV-224](../../tickets/DV-224/ticket.md) · DV-FLOW-03, DV-FLOW-05 and DV-NFR-05 · [AG-224](../agentic/AG-224.yaml)

Run `npm run build` then `node --test test/transition.test.mjs test/transition-recovery.test.mjs test/intervention.test.mjs test/stage-gates.test.mjs test/transitions-ui.test.mjs`. Use Linux with Bubblewrap and Chromium. Submit the same [check result](../../../test/transition.test.mjs) twice and compare the queued, applied and duplicate records. Fail with exit 7 and compare the pinned route with a subsequent workflow edit. Change the checkout and submit a stale result. Verify that an agent cannot supply a decision or replay a person's receipt. For the refusal, pause and denied resumption, rehash the referenced workflow file after restart and compare the ID and digest in the CLI, browser and exported record.

Interrupt [journal export](../../../test/transition-recovery.test.mjs), compare the original fields and preserve another writer's edits. Exercise a [reasoned intervention](../../../test/intervention.test.mjs), invalidate a synthetic [viewer decision](../../../test/stage-gates.test.mjs), then reach each retry ceiling. In [Chromium](../../../test/transitions-ui.test.mjs) inspect the recorded action, queue a separate run and keep a discussion draft through an Escape key press. Use disposable fixtures for every decision.

## IT-TRC-003 · Compare a failure with its correction

[DV-250](../../tickets/DV-250/ticket.md) · REQ-TRC-004 and DV-FLOW-05 · [AG-250](../agentic/AG-250.yaml)

Run `npm run build` then `node --test test/correction-loop.test.mjs test/correction-loop-cli.test.mjs test/correction-loop-ui.test.mjs` on Linux with Bubblewrap and Chromium. Run a [failing check and correction](../../../test/correction-loop.test.mjs) on consecutive commits of a disposable task. Compare the script and file digests with Git, the ordered visits with the exported messages and the exit codes with the proposed outcomes. Verify the FAIL with exit 7 leads to Fix once and the PASS with exit 0 leads to Review. Restart the worker and replay the failure under a new request ID. Compare refs, checkout, ticket bytes and original evidence.

Inspect the [CLI preview and history](../../../test/correction-loop-cli.test.mjs) and expand each row by keyboard in [Chromium](../../../test/correction-loop-ui.test.mjs). Verify exactly two executions on desktop and phone, four requests including the duplicate and no raw process output, host paths or grants in the exported evidence.

## IT-GH-001 · Recover a draft on a nondefault branch

[DV-246](../../tickets/DV-246/ticket.md) · DV-TKT-04 and DV-TKT-06 · [AG-246](../agentic/AG-246.yaml)

Run `npm run build` then `node --test test/targets.test.mjs test/draft-preview.test.mjs test/draft-publish.test.mjs test/draft-recovery.test.mjs test/draft-ui.test.mjs`. Use a POSIX host with Git and Chromium. The [publication fixture](../../../test/draft-publish.test.mjs) routes SSH to a disposable bare repository and substitutes a local GitHub CLI peer. No real PR, account or remote write is required. Follow [AT-03](../manual/acceptance.md) on `origin/release/2.1`. Reopen the same directory and compare the candidate's parent, base, branches and linked ticket with the host record.

Compare [destinations](../../../test/targets.test.mjs) with identical commits, attempt an [empty preview](../../../test/draft-preview.test.mjs) and try a manual prototype. Interrupt [the worker](../../../test/draft-recovery.test.mjs) during creation. Check one push and one POST across a delayed listing and a restart. Race another ref, change a repository identity and delete a previously reusable ref. Inspect the [saved link](../../../test/draft-ui.test.mjs) in an open browser and on a phone-sized offline view. Retain the effects, object IDs and link count.

## IT-GH-002 · Compare PR evidence across commits

[DV-247](../../tickets/DV-247/ticket.md) · DV-GH-01 and DV-GH-02 · [AG-247](../agentic/AG-247.yaml)

Run `npm run build` then `node --test test/github-review.test.mjs test/pr-review.test.mjs test/pr-review-ui.test.mjs`. Use a POSIX host with Git and Chromium. Inspect the [review assessment](../../../test/github-review.test.mjs) with an old opinion, required check from another app, duplicate reviewer, nonhuman actor, incomplete page and changed base. Confirm that each missing prerequisite blocks the assessment or rejects the response.

Use the [local GitHub peer](../../../test/pr-review.test.mjs) with a disposable bare remote. Observe a current approval, advance the branch, replay the prior response and refresh with mixed revisions. Verify that only current, complete, unblocked evidence qualifies on refresh. Race the response with a new commit. Advance the tracking ref and check that local history remains visible while refresh is blocked. Check refs, ticket bytes and history after a restart. In [Chromium](../../../test/pr-review-ui.test.mjs) compare both SHAs, check origins and the offline view at phone width. Do not send live GitHub requests or issue a review.

## IT-GH-003 · Advance a reviewed local branch

[DV-249](../../tickets/DV-249/ticket.md) · DV-GH-02 and DV-NFR-05 · [AG-249](../agentic/AG-249.yaml)

Use Linux with Git, Bubblewrap and Chromium. Run `npm run build` then `node --test test/candidate.test.mjs test/candidate-evidence.test.mjs test/integration-gates.test.mjs test/local-integration.test.mjs test/integration-ui.test.mjs`. Inspect the [candidate](../../../test/candidate.test.mjs) and compare the two revisions in [linked evidence](../../../test/candidate-evidence.test.mjs). Verify failed, missing and stale evidence, unreachable or occupied targets, and a passing but unreviewed patch. Inspect the [separate recommendations and decisions](../../../test/integration-gates.test.mjs) before and after a restart.

Race two [local requests](../../../test/local-integration.test.mjs). Inject a failure between Git and the worker journal. Compare the original decision, exact commits, destination, operation ID and latest reflog entry. A second writer must prevent unverified recovery. Check [both screen sizes and CLI history](../../../test/integration-ui.test.mjs). All viewer decisions here are synthetic and affect only disposable projects. AG-249 needs a separate human decision in its own sandbox. External Git in [AT-10](../manual/acceptance.md) and live host protection remain separate checks.

## IT-DOC-001 · Read and compare stable specifications

[DV-233](../../tickets/DV-233/ticket.md) · REQ-DOC-001 · REQ-DOC-002 · DV-SDD-01 · [AG-233](../agentic/AG-233.yaml)

Use Git and Chromium. Run `npm run build` then `node --test test/specs.test.mjs test/spec-history.test.mjs test/spec-api.test.mjs test/spec-ui.test.mjs`. Check the [hierarchy](../../../test/specs.test.mjs) before and after a parent change. Reject a missing parent, duplicate ID and cycle with its path. Compare the [history](../../../test/spec-history.test.mjs) by ID, number and full commit. Check the original file, moved requirement, published pins, ambiguity and both external storage modes.

Use the [authenticated read routes](../../../test/spec-api.test.mjs) and [browser](../../../test/spec-ui.test.mjs) to follow the same ID across a move and restart. Compare both directions of the patch. Reuse an old path and verify that a historical link still opens the original document. Inspect related tickets and tests, keyboard focus, raw Markdown and phone layout. Verify that embedded markup makes no external requests.

## IT-DOC-002 · Review a documentation change

[DV-235](../../tickets/DV-235/ticket.md) · REQ-DOC-003 · REQ-DOC-004 · DV-SDD-04 · [AG-235](../agentic/AG-235.yaml)

Use Git and Chromium. Run `npm run build` then `node --test test/record-links.test.mjs test/record-links-ui.test.mjs test/doc-preview.test.mjs test/doc-submit.test.mjs test/doc-review.test.mjs test/doc-change-ui.test.mjs`. Compare [record links](../../../test/record-links.test.mjs) and the [browser](../../../test/record-links-ui.test.mjs) in both directions. Check the same source hash on each side, direct and inherited membership, one count per related record and missing endpoints.

[Preview a revision](../../../test/doc-preview.test.mjs) that adds, removes and changes a requirement. [Submit and retry it](../../../test/doc-submit.test.mjs) through a restart, a failed export acknowledgement and an intervening edit. Check the stored text, impact, patch, IDs and links. Verify [review](../../../test/doc-review.test.mjs) on disposable fixtures only. Compare a conflicting pair with two independent edits, reject one proposal and check the other again. Change the baseline, attempt a decision and restore the old bytes. A stale proposal must stay stale. Exercise the [desktop and phone](../../../test/doc-change-ui.test.mjs) paths. A synthetic decision must leave the baseline and Git refs unchanged.

## UT-READER-008 · Follow shared architecture interfaces

[DV-235](../../tickets/DV-235/ticket.md) · REQ-DOC-003 · REQ-ARC-002

Run `python3 tools/dotvibe.py build` then `node --test tools/test_reader.mjs`. The [reader regression](../../../tools/test_reader.mjs) reverses interface declarations, opens every contract on the project arrow and verifies the internal list. A changed topology must show all contracts in list mode. Use the keyboard in the generated snapshot at desktop and phone widths. Open the grouped interfaces under **Architecture**, check IF-08, choose IF-07, follow BLK-API, inspect IF-04 and return to the project. This checks the bootstrap reader only. [DV-234](../../tickets/DV-234/ticket.md) owns the product map.

## IT-CODEX-002 · Take over a running ticket

[DV-225](../../tickets/DV-225/ticket.md) · DV-AGT-03 · DV-AGT-04 · DV-UI-03 · [AG-225](../agentic/AG-225.yaml)

Use Linux with Git, Bubblewrap, Python 3, Chromium, Xvfb, D-Bus and GNOME Terminal. Run `npm run build` then `node --test test/takeover.test.mjs test/native-commands.test.mjs test/native-terminal.test.mjs test/native-desktop.test.mjs test/takeover-ui.test.mjs`. Use only the isolated test provider and private test display. No login or model inference is needed.

[Pause a writer](../../../test/takeover.test.mjs), compare reservations and restart the worker with a pending reply. Verify the [CLI and tool boundary](../../../test/native-commands.test.mjs). [Attach once](../../../test/native-terminal.test.mjs), check the exact requested model and retry one note. Refuse a stale grant, missing model, second terminal and any return while the writer is active. Check lost supervision and terminal cleanup after a crash.

[Launch on a private display](../../../test/native-desktop.test.mjs). Use the [keyboard in Chromium](../../../test/takeover-ui.test.mjs) to interrupt automation, take over, edit the isolated worktree, stop and inspect the same note ID as the CLI. Resume without losing the discussion draft or changing the visit or its stage history.

## UT-READER-009 · Review real results in the offline reader

[DV-025](../../tickets/DV-025/ticket.md) · REQ-SELF-001 · REQ-SELF-002 · REQ-SELF-004 · [AG-025](../agentic/AG-025.yaml)

Run `python3 tools/dotvibe.py build` then `node --test tools/test_reader.mjs tools/test_self_hosting.mjs` with the project development dependencies and Chromium. The [reader checks](../../../tools/test_reader.mjs) compare real Git and test IDs, separate a failure from the result of an independent run, keep reruns, and flag missing or mixed revisions. The [keyboard exercise](../../../tools/test_self_hosting.mjs) reads the recorded correction on a narrow display and a desktop without network access. The reader reports the recorded outcome. It cannot confer approval.

## IT-SELF-001 · Move a project ticket and recover a real result

[DV-025](../../tickets/DV-025/ticket.md) · REQ-SELF-001 · REQ-SELF-002 · REQ-SELF-004 · [AG-025](../agentic/AG-025.yaml)

From a clean full Git checkout with Python, PyYAML, Pandoc and the development dependencies, run `npm run build` then `node --test tools/test_project_use.mjs`. The [project checks](../../../tools/test_project_use.mjs) clone the local HEAD with no remote access. The first exercise opens DV-025, writes a note, moves the ticket, checks the seed's release and test scope, and compares a full rebuild after deleting only the generated page. The second follows the catalog fix from DV-205 and both specifications to the same historical receipt. The original project stays untouched. A human supplies the decision separately.

## IT-ART-001 · Reopen verified ticket attachments

[DV-211](../../tickets/DV-211/ticket.md) · DV-TKT-03 · DV-NFR-06 · [AG-211](../agentic/AG-211.yaml)

With Git and Chromium supporting MP4 recording, run `npm run build` then `node --test test/attachment-cli.test.mjs test/attachment-recovery.test.mjs test/attachment-http.test.mjs test/attachment-ui.test.mjs`. Use only the test fixtures. The browser records a short canvas animation without a camera. The download test removes its private temporary directory after reading the bytes.

1. [Attach TXT, PNG, PDF and MP4](../../../test/attachment-cli.test.mjs) to the same immutable note. Remove the originals and recheck all digests after reopening. Refuse existing outputs, wrong tickets, signature and digest mismatches, unsupported types and sizes beyond policy.
2. [Interrupt a copy or export](../../../test/attachment-recovery.test.mjs). Reopen the worker, verify a single receipt and preserve unrelated files. Refuse a changed or expired reference.
3. [Use a local worker](../../../test/attachment-http.test.mjs) from both clients. Check the owning worker, explicit PDF downloads, full-file verification before video ranges and the prototype observation's candidate.
4. [Open two browser sessions](../../../test/attachment-ui.test.mjs) during a question. Delay the initial thread event and wait for the keyboard control to become available. Cancel without sending a file. Keep drafts intact and queue only the actual answer. Inspect escaped text, zoom a PNG and seek within a playable MP4. Follow a notice to the right file. Compare the explicit PDF download byte for byte. Deny a modified response and close a preview at expiration.

Record the OS and browser for every run. Cross-platform coverage in MT-LOT-047 needs separate observations.

## IT-AGP-002 · Publish session policies and migrate one ticket

[DV-216](../../tickets/DV-216/ticket.md) · REQ-AGP-003 · REQ-AGP-004 · DV-FLOW-06 · [AG-216](../agentic/AG-216.yaml)

Use Linux with Git, Chromium, Bubblewrap and user namespaces. Run `npm run build` then `node --test test/publication.test.mjs test/pinned-activation.test.mjs test/workflow-migration.test.mjs test/workflow-migration-ui.test.mjs test/developer-session.test.mjs`. The disposable projects use synthetic viewer actions and a local protocol peer. The isolated Node check, Git operations and database restarts are real.

1. [Compare a saved draft](../../../test/publication.test.mjs) with the active workflow and registry. Change Fix to fresh and supply a new Developer instruction path. Verify the policy diff, two affected stages and hashes. Refuse missing references, unreachable stages, bypasses, unbounded routes, unauthorized writes and a stale revision. Interrupt publication before the receipt. Preserve intervening edits and recover exactly once.
2. [Reopen older work](../../../test/pinned-activation.test.mjs) after a registry change. Check the original Test action, discussion and manual trial against their snapshots. A changed historical instruction must block use.
3. [Inspect and migrate](../../../test/workflow-migration.test.mjs) a single idle ticket. Compare the CLI and viewer. Refuse an active reservation, a stale checkout and a visit over the limit. Confirm once, compare visits and decisions, and retain every earlier message. The old handle cannot resume. Roll back a failed journal transaction and repeat after restart.
4. [Use the keyboard](../../../test/workflow-migration-ui.test.mjs) to cancel, review YAML and publish. Keep an unsent comment during cancellation and a rejected migration. Refresh after an edit and confirm at 360 pixels.
5. [Return to Fix](../../../test/developer-session.test.mjs) with verified exit code 7. Check the redacted summary and original private binding across a restart. Confirm fresh sessions for a changed policy and another ticket. Reject a missing binding and unverified failure. Pass the corrected check and refuse an implementation request in Review.

Use the [selector checks](../../../test/sessions.test.mjs) separately to verify that an unenforced review scope pauses the reviewer. Provider availability, a real reviewer decision and release acceptance require separate evidence.

## IT-GRAPH-001 · Edit the same routing draft with two clients

[DV-217](../../tickets/DV-217/ticket.md) · REQ-GRAPH-001 · REQ-GRAPH-002 · DV-FLOW-04 · [AG-217](../agentic/AG-217.yaml)

Use a disposable local Git project and Chromium. Run `npm run build` then `node --test test/graph-draft.test.mjs test/graph-ui.test.mjs`. Use the [keyboard recipe](../../../README.md#edit-stages-and-outcomes) separately when reviewing the interface.

1. [Submit a graph](../../../test/graph-draft.test.mjs) through the CLI. Reposition a stage using the viewer protocol, reopen after a restart and replay the initial command. Confirm the graph, layout and original receipt. Refuse stale proposals, unsafe fields, duplicate outcomes and incomplete coordinates. Preserve comments on unaffected YAML. Verify publication refuses an unsupported effect or the proposed Merge return.
2. [Exercise the graph](../../../test/graph-ui.test.mjs) with the keyboard. Create Test, move it and use the plus and the inspector. Add Passed to Review. Try a duplicate and retry with Failed to Fix. Save, reload, move again and inspect both outcomes. Rename, redirect and remove one exit. Compare all remaining IDs, coordinates and destinations.
3. Insert a stage on Failed. Verify Test still emits Failed and the new stage points to Fix through Completed. Drag the card, draw a new connection, pan and zoom. Check distinct arrowheads and visible controls. Configure each stage kind and a single start.
4. Force a second writer at 360 pixels. Verify the newer draft and the rejected input both remain visible to their respective clients. Test both outcomes of canceling unsaved edits. Verify unchanged active YAML, ticket bytes and Git refs after the edit-only exercises. No runner starts.

Use [DV-218](../../tickets/DV-218/ticket.md) for a simulation, history and structural diagnostics. Publication and migration have separate evidence in IT-AGP-002.

## IT-GRAPH-002 · Rehearse a route, inspect missing exits and preserve abandoned work

[DV-218](../../tickets/DV-218/ticket.md) · REQ-GRAPH-003 · REQ-GRAPH-004 · REQ-GRAPH-005 · DV-FLOW-05 · [AG-218](../agentic/AG-218.yaml)

Use disposable Git projects, Chromium and the Linux check sandbox. Run `npm run build` then `node --test test/graph-routes.test.mjs test/graph-validation.test.mjs test/graph-simulation-ui.test.mjs test/graph-import-ui.test.mjs test/graph-execution.test.mjs test/standard-abandonment.test.mjs test/standard-abandonment-ui.test.mjs`. Use [the manual exercise](../../../README.md#rehearse-a-route) separately.

1. [Walk a bounded loop](../../../test/graph-routes.test.mjs). Verify both limits, a spec revision, correction, rejection, completion and two abandonment paths. [Check in the browser](../../../test/graph-simulation-ui.test.mjs) that the initial stage counts once. Confirm no request, runner, ticket edit or Git effect during simulation.
2. Remove Fix after inspecting its five exits. Check missing outcomes, undo and redo across saves. Close a cycle and undo the last change. Compare [CLI and publication checks](../../../test/graph-validation.test.mjs). Keep approval shortcuts and unhandled outcomes out of publication.
3. [Reopen a JSON copy](../../../test/graph-import-ui.test.mjs) and compare IDs, outcomes and positions. Reject duplicates, malformed input, conflicting drafts and incompatible profiles without losing pending work.
4. In a separate fixture [step through a manual checkpoint](../../../test/graph-execution.test.mjs). Require a new reason and human action at each visit. Check that arriving at Test only queues the check. Run one authorized synthetic check separately and exercise an inserted Failed exit.
5. [Abandon from Fix and Validation](../../../test/standard-abandonment.test.mjs) through the reviewer protocol. Verify a reason, actor, immutable history, retained files, unchanged refs and removal from priority. [Inspect cancellation and confirmation](../../../test/standard-abandonment-ui.test.mjs) from the keyboard. Reopen after reload and distinguish abandonment from integration.

## IT-PRINT-280 · Change requirements and design on one ticket

[DV-280](../../tickets/DV-280/ticket.md) · [AG-280](../agentic/AG-280.yaml) · [Integration checks](../../../test/print-spec.test.mjs) · DV-SDD-04 · DV-TKT-04 · DV-FLOW-01 · DV-FLOW-03 · DV-FLOW-06 · REQ-CHAT-001 · REQ-CHAT-005 · REQ-ARC-001 · REQ-ARC-003 · REQ-TRC-001

Run `npm run build` and `node --test test/print-spec.test.mjs test/print-ui.test.mjs` with a local Chromium executable in `DOTVIBE_BROWSER`. The exercises use disposable projects and synthetic owner events. Inspect a corrected requirement, superseded proposal, independent note, two decisions, committed files and a restart after a Git write with a missing receipt. Check both tabs without refreshing. An additional permission check confirms that an ordinary tab cannot launch this route. These checks apply only to the [fixed print route](../../tickets/DV-280/route.md).

## IT-PRINT-281 · Define tests before development

[DV-281](../../tickets/DV-281/ticket.md) · [AG-281](../agentic/AG-281.yaml) · [Integration checks](../../../test/print-development.test.mjs) · DV-SDD-02 · DV-FLOW-03 · DV-NFR-05 · REQ-CTX-001 · REQ-CTX-003 · REQ-TRC-001 · REQ-TRC-004

After building, run `node --test test/print-development.test.mjs test/print-ui.test.mjs`. Inspect the two approved inputs and separate test and developer contexts. Confirm the three focused levels, an initial failure, a separately committed test correction and a retry with a failed implementation that never became a commit. Match the Git tree attached to a passing run and execute the recorded command from the exact worktree. Restart at the handoff and check the queue. An unexpected file blocks the worker across a restart. No script from an unverified checkout should run.

## IT-PRINT-282 · Route a finding and retest the whole print project

[DV-282](../../tickets/DV-282/ticket.md) · [AG-282](../agentic/AG-282.yaml) · [Integration checks](../../../test/print-review.test.mjs) · DV-FLOW-03 · DV-FLOW-05 · DV-NFR-05 · REQ-AGP-003 · REQ-CTX-001 · REQ-CTX-002 · REQ-CTX-003 · REQ-TRC-004

After building, run `node --test test/print-review.test.mjs test/print-ui.test.mjs`. Compare the review input digest with the files in the exact candidate. Check fresh read-only review contexts, three return destinations, resumed authors, a failed full run after a focused pass and the retry limit. Merge must still wait for a decision.

## IT-PRINT-283 · Inspect the page and verify two local Git decisions

[DV-283](../../tickets/DV-283/ticket.md) · [AG-283](../agentic/AG-283.yaml) · [Integration checks](../../../test/print-delivery.test.mjs) · DV-FLOW-03 · DV-FLOW-05 · DV-NFR-05 · REQ-TRC-001 · REQ-TRC-003 · REQ-TRC-004

After building, run `node --test test/print-output.test.mjs test/print-delivery.test.mjs test/print-ui.test.mjs`. Use a disposable project and its own private bare repository. Compare the downloaded SVG with the reviewed renderer. Simulate cancellation, stale input, duplicate decisions and lost receipts at both gates. Inspect the target after Merge, the destination after Deploy and the baseline of a second ticket. Synthetic decisions apply only inside each fixture.

## IT-PRINT-284 · Request a revision before integration and reuse the delivered design

[DV-284](../../tickets/DV-284/ticket.md) · [AG-284](../agentic/AG-284.yaml) · [Integration checks](../../../test/print-repeat.test.mjs) · DV-FLOW-03 · DV-FLOW-05 · DV-NFR-07 · REQ-I18N-001 · REQ-CHAT-001 · REQ-ARC-003 · REQ-CTX-003

After building, run `node --test test/catalog.test.mjs test/print-repeat.test.mjs test/print-ui.test.mjs`. Verify the dynamic catalog, the print Backlog and the first turn with a clear title or conflicting input. Keep custom descriptions across two tickets and a restart. Exercise the optional Merge return. Check the same developer context, a new review, the revised tree and both passing runs. A stale decision must leave both targets unchanged. Complete only in a disposable local exercise.

## IT-PRINT-285 · Follow the approved changes from a ticket and an open reader

[DV-285](../../tickets/DV-285/ticket.md) · [AG-285](../agentic/AG-285.yaml) · [Integration checks](../../../test/print-reading.test.mjs) · DV-TKT-01 · DV-FLOW-03 · DV-UI-02 · REQ-DOC-002 · REQ-DOC-003

After building, run `node --test test/print-reading.test.mjs test/kanban.test.mjs test/spec-ui.test.mjs` with `DOTVIBE_BROWSER` set to Chromium. Check the original and updated Markdown in separate tabs and a pinned revision, then inspect history and related records. Open both proposals and compare both commit dialogs with Git at 881 and 360 pixels. Change a proposed margin in another tab while the diff is open. Verify the warning, original text, Escape and Enter, and the unchanged refs. Create a P0 ticket from Specs and open its highlighted Backlog card with Enter.

## IT-PRINT-286 · Inspect a local Spec decision from the history comparison

[DV-286](../../tickets/DV-286/ticket.md) · [AG-286](../agentic/AG-286.yaml) · [Integration checks](../../../test/print-decision.test.mjs) · DV-FLOW-03 · DV-UI-02 · REQ-DOC-002 · REQ-DOC-003 · REQ-TRC-002

Run `npm run build` then `node --test test/print-decision.test.mjs test/print-reading.test.mjs test/spec-ui.test.mjs` with `DOTVIBE_BROWSER` set to Chromium. Check the original and two integrated revisions by spec and requirement ID. Compare both links to local approval entries and inspect a Spec commit from the owner tab. Check an ordinary tab, a supplied approval header, a copied trailer, a changed record, a pending merge and a restart. Confirm the Git refs and selected comparison remain unchanged on read. All approvals, merges and delivery in this exercise use synthetic controls in isolated print projects.

## IT-CHAT-287 · Use a conversation and review changes separately

[DV-287](../../tickets/DV-287/ticket.md) · [AG-287](../agentic/AG-287.yaml) · [Integration checks](../../../test/print-chat.test.mjs) · DV-TKT-02 · DV-TKT-07 · DV-FLOW-03 · DV-UI-02 · REQ-CHAT-001 · REQ-CHAT-005

Set `DOTVIBE_BROWSER` to Chromium. Run `npm run build` then `node --test test/print-chat.test.mjs test/print-ui.test.mjs test/print-reading.test.mjs test/print-decision.test.mjs`. Check the role, last reply, unsent input, note isolation, scroll position, stale decisions, phone and desktop layouts. Verify that only an explicit decision in a separate review window can advance the isolated sample. Keep the offline adapter distinct from provider verification.

## IT-AGENTS-288 · Discuss and implement a sample change with five distinct Codex roles

[DV-288](../../tickets/DV-288/ticket.md) · [AG-288](../agentic/AG-288.yaml) · [Integration checks](../../../test/print-agents.test.mjs) · DV-FLOW-03 · DV-FLOW-05 · DV-AGT-01 · DV-AGT-02 · DV-UI-03 · DV-NFR-05 · REQ-CHAT-001 · REQ-CHAT-002 · REQ-CHAT-003 · REQ-CHAT-004 · REQ-CHAT-005 · REQ-AGP-003 · REQ-CTX-001 · REQ-CTX-002 · REQ-CTX-003 · REQ-TRC-004

Set `DOTVIBE_BROWSER` to Chromium. Run `npm run build` then `node --test test/print-agents*.test.mjs test/print-contract.test.mjs test/print-process.test.mjs` on Linux with Bubblewrap. These checks use a networkless test transport. Verify the grant, cancellation, resumption, rework and test-only correction, isolated execution, exact approvals, UI activity, window isolation and target refs in fresh sample repositories.

The [separate live check](../../../test/live-print.mjs) requires explicit permission for the whole scenario, a clean candidate build, both allowed models and a trusted signed-in Codex CLI. Only with authorization, run `node test/live-print.mjs --authorize-synthetic-workflow EXECUTABLE` with an absolute executable path. The earlier numeric opt-in is invalid. If only a fixed number of calls was authorized, skip this separate test. The exercise creates and deletes its own sample project. It uses synthetic Spec and Design decisions, compares the commits to the drafts, checks the new behavior independently and asks one question in the original developer context at Human validation on version 6. It stops before the functional decision. Retain the sanitized event summary. Check the actual number of attempts before any retry. The native suite never runs this metered exercise.

## IT-REPLY-289 · Preserve replies and keyboard focus during pushed updates

[DV-289](../../tickets/DV-289/ticket.md) · [AG-289](../agentic/AG-289.yaml) · [Reply checks](../../../test/print-reply.test.mjs) · [Focus check](../../../test/print-chat.test.mjs) · DV-TKT-02 · DV-TKT-07 · DV-UI-03 · REQ-CHAT-001 · REQ-CHAT-002 · REQ-CHAT-003 · REQ-CHAT-005

Use Chromium with `DOTVIBE_BROWSER` and run `npm run build` then `node --test test/print-reply.test.mjs test/print-chat.test.mjs test/print-agents-ui.test.mjs`. Hold a pushed read during typing. Verify the input, a single delayed post, cancellation on editing, handling of a competing answer or stage advance, a failed read and focus restoration after replacing a diff. The browser test uses a genuine local worker with the offline route and a networkless test transport. No quota or live account is required.

## IT-REPORT-290 · Verify generated checks with Node 22 and 24

[DV-290](../../tickets/DV-290/ticket.md) · [AG-290](../agentic/AG-290.yaml) · [Isolated checks](../../../test/print-process.test.mjs) · DV-FLOW-03 · DV-FLOW-05 · DV-NFR-02 · DV-NFR-05 · REQ-TRC-004

Build with `npm run build` on Linux with Bubblewrap. Run `node --test test/print-process.test.mjs test/print-agents.test.mjs test/correction-loop.test.mjs` with both Node 22.22 or later in the 22 line and Node 24. Check focused and global reports, a failing assertion, rejected incomplete evidence, the unmodified ordinary check command, rework and Git targets. The tests use a networkless transport and execute the proposed JavaScript in a separate restricted process. No live provider call is part of this case.

## IT-FOCUS-291 · Keep the review action reachable across pushed updates

[DV-291](../../tickets/DV-291/ticket.md) · [AG-291](../agentic/AG-291.yaml) · [Keyboard checks](../../../test/print-reply.test.mjs) · DV-UI-03 · DV-NFR-07 · REQ-CHAT-005

Set `DOTVIBE_BROWSER` to Chromium. Run `npm run build` then `node --test test/print-reply.test.mjs test/print-chat.test.mjs test/print-agents-ui.test.mjs`. Close a review, receive a note in another tab, verify focus throughout the read and reopen with Enter. When the ticket enters Design before its new proposal loads, verify that the old Spec opener is gone. Check focus after tabbing away, the unsent draft and the original approval gate. Use the offline and networkless sample transports only.

## IT-CHAT-292 · Continue a ticket without counting calls

[DV-292](../../tickets/DV-292/ticket.md) · [AG-292](../agentic/AG-292.yaml) · [Sample](../../../test/print-discussion.test.mjs) · [Ordinary Spec](../../../test/continuation.test.mjs) · REQ-CHAT-001 · REQ-CHAT-003 · REQ-CHAT-004 · REQ-CHAT-005 · DV-TKT-07 · DV-AGT-02 · DV-WRK-02

On Linux with Bubblewrap and Chromium, set `DOTVIBE_BROWSER` and run `npm run build` then `node --test --test-concurrency=3 test/print-discussion.test.mjs test/print-agents-ui.test.mjs test/continuation.test.mjs test/continuation-ui.test.mjs test/discussion-grant.test.mjs test/start-specification-ui.test.mjs test/turn-ui.test.mjs`. Use only the networkless peers. Check a single owner start, twelve replies, a worker restart, one response per answer, scoped data, Stop and a separate approval action. Replay a saved pre-upgrade answer. Check explicit access before sending it, separate retry after interruption and the absence of numeric controls on desktop and phone. Provider compatibility and release acceptance require separate evidence.

## IT-PRINT-293 · Validate the tested change with its developer

[DV-293](../../tickets/DV-293/ticket.md) · [AG-293](../agentic/AG-293.yaml) · [Worker](../../../test/print-validation.test.mjs) · [Viewer](../../../test/print-validation-ui.test.mjs) · DV-FLOW-01 · DV-FLOW-02 · DV-FLOW-03 · DV-FLOW-05 · DV-FLOW-06 · DV-AGT-02 · DV-UI-03 · DV-NFR-04 · DV-NFR-05 · REQ-AGP-003 · REQ-CTX-001 · REQ-CTX-002 · REQ-CTX-003 · REQ-ART-001 · REQ-ART-002 · REQ-ART-003 · REQ-ART-004 · REQ-ART-005 · REQ-TRC-003 · REQ-TRC-004

Use Linux with Bubblewrap, Node 22.22 or later, Git and Chromium. Set `DOTVIBE_BROWSER`. Run `npm run build` then `node --test --test-concurrency=3 test/print-validation*.test.mjs test/print-agents-ui.test.mjs test/print-ui.test.mjs test/print-delivery.test.mjs`. Inspect the saved comparison, actual trial output, missing evidence recovery, queued question, retry and private context checks. Confirm that the test-only human event opens Merge with unchanged target refs. Repeat the previous version with a new disposable lab initialized by the DV-292 candidate. Expect its original route. Use IT-AGENTS-288 separately with explicit permission for live guidance. No live call is part of the automatic checks.

## IT-DEPLOY-294 · Inspect, run and verify a local deployment

[DV-294](../../tickets/DV-294/ticket.md) · [AG-294](../agentic/AG-294.yaml) · [Worker](../../../test/print-deployment.test.mjs) · [Viewer](../../../test/print-deployment-ui.test.mjs) · [Recovery](../../../test/print-delivery.test.mjs) · DV-FLOW-01 · DV-FLOW-02 · DV-FLOW-03 · DV-FLOW-05 · DV-FLOW-06 · DV-UI-03 · DV-WRK-02 · DV-NFR-02 · DV-NFR-04 · DV-NFR-05 · REQ-TRC-003 · REQ-TRC-004

Use the same Linux and Chromium setup as IT-PRINT-293. Run `npm run build` then `node --test --test-concurrency=3 test/print-deployment*.test.mjs test/print-delivery.test.mjs test/print-ui.test.mjs`. Inspect the script contents and plan order on desktop and phone. Check that bad input, a stale plan, a failure or an interruption leaves the destination unchanged. Verify the final revision, the saved record of every attempt, command replay and restart after a missing receipt. Repeat with projects created by the DV-292 and DV-293 candidates for versions 5 and 6. Only disposable repositories with simulated owner actions are covered.

## IT-PANES-295 · Inspect a change alongside the active conversation

[DV-295](../../tickets/DV-295/ticket.md) · [AG-295](../agentic/AG-295.yaml) · [Viewer](../../../test/ticket-panes.test.mjs) · DV-TKT-01 · DV-TKT-02 · DV-TKT-03 · DV-FLOW-06 · DV-UI-01 · DV-UI-02 · DV-UI-03 · REQ-CHAT-001 · REQ-CHAT-005 · REQ-ARC-001 · REQ-ARC-003 · REQ-DOC-002 · REQ-DOC-003 · REQ-ART-003 · REQ-TRC-002

Use the same Linux and Chromium setup as IT-PRINT-293. Run `npm run build` then `node --test --test-concurrency=3 test/ticket-panes.test.mjs test/attachment-ui.test.mjs test/print-ui.test.mjs test/print-agents-ui.test.mjs test/print-validation-ui.test.mjs`. Compare the displayed links with the actual project records and Git revisions on a desktop and a phone. Check the original description, specification replies, proposal and commit diffs, verified stage positions, draft retention and direct access to evidence. Keep these fixtures offline.

## IT-INTAKE-296 · Create a typed task and define a target version

[DV-296](../../tickets/DV-296/ticket.md) · [AG-296](../agentic/AG-296.yaml) · [Task and version tests](../../../test/intake-ui.test.mjs) · [Existing records](../../../test/identity-ui.test.mjs) · DV-TKT-01 · DV-TKT-05 · DV-UI-01 · REQ-PLAN-005 · REQ-REL-001 · REQ-REL-002 · REQ-BLG-001 · REQ-BLG-004 · REQ-ROAD-002 · REQ-ROAD-003

Use the same Linux and Chromium setup as IT-PRINT-293. Run `npm run build` then `node --test --test-concurrency=3 test/intake-ui.test.mjs test/identity-ui.test.mjs test/deadline.test.mjs test/kanban.test.mjs test/backlog-ui.test.mjs test/inbox-ui.test.mjs test/immediate-ui.test.mjs`. Verify supported types, Unscheduled, frozen and discovered versions, cancellation, stale plans, deleted targets and a branch added during creation. Check a phone and desktop. Confirm the original ticket metadata and file expirations. Only simulated events inside a disposable print fixture may reach the local destination. The deferred team controls are outside the preview acceptance scope. See the [amendment](../../tickets/DV-296/intake.md).
