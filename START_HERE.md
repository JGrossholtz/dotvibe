# Start work on dotvibe

[Candidate results](.vibe/planning/implementation.md#tested-candidates) · [Task index](.vibe/planning/index.md) · [R1 release plan](.vibe/releases/VER-001.yaml)

## Try the fixed print workflow

[Open a ticket](README.md#work-in-a-ticket) to see its linked work and commits on the left and the current stage and conversation on the right. On phones, use **Ticket info** to reach the supporting records.

New print projects pause at [Human validation](.vibe/tickets/DV-293/validation.md) after global tests. Open **Review feature** from the ticket. Compare the output, choose **Try it** and ask the developer a question. **Accept feature** opens a separate Merge decision. Open **Route & agents** for the [deployment scripts](README.md#configure-deployment-for-print-studio) and their order. A separate local decision is required to run them. Earlier projects keep their original version 5 or 6 route.

For a conversation with five Codex roles, follow [Work on a sample ticket with Codex](README.md#work-on-a-sample-ticket-with-codex) in a fresh private folder. Open **Improve the print layout**. Choose **Start specification**. If the chat requests access, open **Agents** and review which agents may work on the ticket and what they receive. The conversation begins once the ticket has project access. Use fictional input only. **Review diff** opens the current proposal separately. Press Escape to return to the conversation. See the [candidate results](.vibe/planning/implementation.md) for the distinction between the last live exercise and the later viewer checks. Wait for owner feedback before starting another implementation task.

For offline practice, build with `npm ci && npm run build` and use [Print Studio](README.md#try-print-studio). Run `node dist/apps/cli/dotvibe.js lab --home ../my-print-lab` once. Open the private link and select **Choose a paper size and margins**. The project is local, scoped to a new folder and separate from earlier previews. Choose **Guided correction loop** to see a test correction, a review finding and a regression. The [route](.vibe/tickets/DV-280/route.md) describes the requested increments. See [DV-284](.vibe/tickets/DV-284/ticket.md) for the second ticket exercise. Keep DV-219 paused.

## Try the current preview

Use a separate local checkout for feedback. Build with Node.js 24 and `npm ci && npm run build`. From its root, run `node dist/apps/cli/dotvibe.js start --offline --home ../private-preview-worker`. In a second terminal at the same root, run `node dist/apps/cli/dotvibe.js view --home ../private-preview-worker` and open the private link. Keep this worker directory outside Git and reuse it across restarts.

- **Backlog** → search for **DV-219** → **Post comment**. Use **Record links** to see the requirements. To change the ticket description directly, edit the Markdown below the header in [ticket.md](.vibe/tickets/DV-219/ticket.md), save and refresh the board.
- To [start a specification](README.md#start-a-specification-discussion-in-the-viewer), use `node dist/apps/cli/dotvibe.js view --allow-spec --home ../private-preview-worker` as the local owner. Open a new local feature in **Backlog** and choose **Start specification**. Check **Copy path** after dismissing the review. An offline worker with no configured analyst explains the blocker and keeps the visit available. An eligible worker still needs **Start discussion** before its first turn.
- **Documentation changes** → **Propose revision** → **SPEC-PLAN-001**. Edit **REQ-PLAN-002** and explain the impact. **Preview diff** compares it with the baseline. **Submit for review** keeps the proposal under the ticket. Check the original under **Specs**.
- **Settings → Agents** shows four profiles. Edit the runner, provider and model together. Save the draft before switching profiles. **Stages** shows assignments. **Workflow editor → Simulate** runs the [correction exercise](README.md#rehearse-a-route). Leave the draft unpublished to keep every active workflow unchanged.

Stop with `node dist/apps/cli/dotvibe.js stop --home ../private-preview-worker`. Keep local edits, new records and the private worker directory. A saved workflow draft lives on the worker. Comments and submitted proposals live under the ticket. The owner paused implementation for feedback before DV-219. Review that feedback before starting new work.

## Resume a candidate

The project owner requested stacked candidate branches. Check the current branch, worktrees and full revision before editing. The integration target is `main`. A branch on GitHub still needs review. Verify prerequisite commits and current human decisions independently. The [runtime proposal](.vibe/docs/arch/adr-07-runtime.md) describes the candidate stack.

Start with [the planning record](.vibe/planning/implementation.md) and the most recent handoff in the current ticket's `messages/` directory. Read the ordered release tasks. A candidate may have passed tests while its workflow is awaiting review. Compare each increment with the preceding branch and keep the integration gate closed until explicitly authorized.

Run `npm ci && npm run build` on a candidate checkout with Node.js 24. Follow the [local board instructions](README.md#open-the-kanban-board). Use `node dist/apps/cli/dotvibe.js ticket thread DV-212 --offline` to inspect the recorded thread without a running worker. Use an isolated worker directory outside the repository. The [native checks](.vibe/tests/unit/README.md) run with `npm test` and need Chromium, local subprocesses and loopback access. The bootstrap checks below remain separate.

## Review a real change

From a clean checkout of this stack, build the CLI and the offline reader. The [self-use exercise](.vibe/tests/unit/README.md#it-self-001--move-a-project-ticket-and-recover-a-real-result) uses disposable local clones and never calls a provider.

```sh
npm run build
python3 tools/dotvibe.py build
node --test tools/test_reader.mjs tools/test_self_hosting.mjs tools/test_project_use.mjs
node dist/apps/cli/dotvibe.js trace links DV-205 --offline
node dist/apps/cli/dotvibe.js trace links SPEC-I18N-001 --offline
node dist/apps/cli/dotvibe.js test show IT-I18N-001 --run native-DV-205-c1bc260ea2be-catalog --offline
```

Open [DV-205](dotvibe.html#DV-205) or the [localization specification](dotvibe.html#SPEC-I18N-001), expand **Project checks**, then **Inspect revisions and runs** for `c1bc260ea2bede6820609ce49e0ca1bc6d834cc3`. Compare the nine checks with the exact source using `git show c1bc260ea2bede6820609ce49e0ca1bc6d834cc3`. An independent review of this change remains separate from the full migration candidate and the R1 demonstration.

## Reproduce the first increment

The [original assignment](.vibe/tickets/DV-200/ticket.md) exercises the first step of [manual prototyping](.vibe/tickets/DV-026/ticket.md). Use a disposable fixture for customer tickets. Keep project work under the authoritative `.vibe` root.

## First ten minutes

Use Python 3.10+ and PyYAML 6. The optional Git fixture uses Git 2.28+. Regenerating the HTML uses Pandoc. The JavaScript checks use Node.js 24. A provider account is unnecessary for these commands.

```sh
python -m pip install -r requirements.txt
python tools/dotvibe.py check
python tools/dotvibe.py brief DV-200
python tools/dotvibe.py case AG-200
python tools/fixture.py
```

The last command prints the path of a newly created temporary fixture manifest. Open the adjacent `button-lab` source directory. The checkout is on `main`. Select `trial` in the prototype request. The two branches point to different commits, so a wrong base is observable. No remote is configured. The fixture stays available until removed by its owner.

## First change

- Read [REQ-PROTO-001](.vibe/docs/specs/prototyping.md), [the prototype workflow](.vibe/workflows/prototype.yaml), [AG-200](.vibe/tests/agentic/AG-200.yaml) and [the data convention](.vibe/planning/record-format.md). The implementation ticket is a feature in the standard workflow. The object it creates is a prototype in the secondary workflow.
- Start with a repeatable local operation and storage round trip. A minimal CLI entry point is sufficient for this slice. Keep the fixture, sample ticket IDs and the project backlog separate. The seed checker validates the plan for developing dotvibe. A user's new ticket can legitimately have no spec, tests or version yet.
- Assert the chosen branch, type, workflow revision and ID after reopening. Compare worktree and branch counts. Capture calls to agent and PR adapters with test doubles. A missing remote alone cannot establish that no PR was attempted.
- [DV-201](.vibe/tickets/DV-201/ticket.md) owns Open folder. [DV-202](.vibe/tickets/DV-202/ticket.md) owns safe abandonment. For the parallel dialogue work, follow [DV-039](.vibe/tickets/DV-039/ticket.md) and the [ordered task list](.vibe/planning/index.md). The first local event test is [AG-226](.vibe/tests/agentic/AG-226.yaml).

## Verify and hand off

```sh
python -m unittest discover -s tools
python tools/dotvibe.py build
node --test tools/test_reader.mjs demo/test-app.mjs demo/test-git.mjs demo/test-dialog.mjs
python tools/dotvibe.py indexes
```

The matrix is a derived UTF-8 file. Run `python tools/dotvibe.py matrix` to print the same rows to standard output. Recheck the [record invariants](.vibe/planning/record-format.md) on any data change. Keep the human decision separate from test output. If real runner credentials or independent approval are missing, report that constraint only for the affected tests.

Use the [interactive reader](dotvibe.html#DV-200), [specification index](.vibe/planning/spec-index.md), [architecture](.vibe/docs/arch/catalog.md) and [test protocol](.vibe/tests/agentic/README.md) as references. All four release scenarios remain pending.
