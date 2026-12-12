# Start work on dotvibe

**First implementation task · [DV-200](.vibe/tickets/DV-200/ticket.md) · [Prototype epic](.vibe/tickets/DV-026/ticket.md) · [R1](.vibe/releases/VER-001.yaml)**

The archive contains the planning records for dotvibe itself, an offline reader, development tools and separate demos. The production daemon and application still need implementation. Work from the directory containing this file, including the hidden `.vibe` directory. The archive intentionally contains no active Git checkout. Keep an existing checkout if present. In a new workspace, initialize Git on `main` before the first requested commit. The historical bundle is optional reference material.

## Suggested first Codex prompt

> Read AGENTS.md, then implement DV-200 as the first real dotvibe feature. Use the existing .vibe records as the data contract. Show a focused failing test first. Create and reload a local prototype ticket with a stable ID, an explicit source branch and an optional target version. Prove that creation starts no agent, worktree or pull request. Run the new tests and the existing bootstrap checks. Report the patch, evidence for AG-200, any blocker and the next ticket. Do not mark the release accepted or publish anything.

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
