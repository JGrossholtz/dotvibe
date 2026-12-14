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
| Start clarification from the card | DV-278 | Start from a long feature ticket, inspect the worktree and grant, dismiss and reopen, reject stale input, then confirm a bounded discussion and reply in the same visit. |
| Review selected changes and findings | Follow the ranked list through DV-205 | Test a failing change and its correction, reject stale evidence, select one change on a clean candidate, review a separate spec proposal and restore the original workflow. DV-204 needs DV-202, DV-249 and DV-250. DV-203 needs DV-201 and DV-235. DV-205 needs DV-201 and DV-225. |
| Verify daily use | DV-025 and the remaining R1 tasks through DV-214 | Exercise the editor, both providers, documentation, artifacts and external recovery on supported platforms. Use two real prototypes and a live discussion on dotvibe. Require AG-R1, MT-LOT-001 and a human decision on the tested SHA. |

## Candidate branches

On December 13 the owner paused the broader sequence after DV-218 to try the preview. [DV-278](../tickets/DV-278/ticket.md) addresses the missing start action found during that trial. DV-278 follows DV-218 on the verified preview stack and ranks after DV-228 in the clarification path. Keep DV-219 paused for feedback. The preview stack has 54 proposed R1 tasks and ten mandatory child paths. The original baseline above remains historical.

On this planning branch, [DV-279](../tickets/DV-279/revision.md) adds one documentation review after DV-218, bringing the proposal to 55 tasks. The owner wants one fixed route through Spec and Design. Each stage has its own approval. The next stage receives both commits. The ten mandatory child paths, active workflow and implementation pause remain unchanged.

The subsequent owner request opens only the [fixed print route](../tickets/DV-280/route.md) before DV-219. DV-280 through DV-283 add four testable increments to the R1 proposal, now 59 tasks. Each candidate uses the preceding verified stack under the owner’s stacking authorization. Integration, human approval and the ten mandatory paths remain separate. The active development workflow is unchanged.

[DV-284](../tickets/DV-284/ticket.md) follows the catalog regression on the first complete print candidate. It also checks the second ticket and the advertised return from Merge. The proposal now has 60 tasks. AG-R1 revision 5 retains the existing release gates. No review or acceptance status carries forward.

[DV-285](../tickets/DV-285/ticket.md) follows the cross-tab exercise on DV-284. It covers the live Specs view, the new task and inspection of both proposals and commits. AG-R1 revision 6 retained the same release gates for the 61 proposed tasks.

[DV-286](../tickets/DV-286/ticket.md) follows the history comparison on DV-285. Show the verified ticket decision for the exact local Spec commit. The proposal now has 62 tasks. AG-R1 revision 7 keeps the existing release gates. Human review and release acceptance remain pending.

[DV-287](../tickets/DV-287/ticket.md) responds to owner feedback on the preview. Keep the ticket focused on the chat and open changes separately. R1 now proposes 63 tasks. AG-R1 revision 8 keeps all human and release gates.

[DV-288](../tickets/DV-288/ticket.md) follows the conversation view with a bounded Codex exercise on a fresh synthetic project. R1 now proposes 64 tasks. AG-R1 revision 9 keeps all human and release gates.

[DV-289](../tickets/DV-289/ticket.md) fixes the dropped keystrokes observed during verification of the conversation. Preserve the owner stop point before DV-219. R1 now proposes 65 tasks. AG-R1 revision 10 keeps all human and release gates.

[DV-290](../tickets/DV-290/ticket.md) addresses a runtime-dependent stop in the same sample workflow. A generated check that passes under Node 22 yields an unreadable default report on Node 24. Keep the original validation and access rules. R1 now proposes 66 tasks. AG-R1 revision 11 keeps the same release gates. Stop for owner feedback before DV-219.

[DV-291](../tickets/DV-291/ticket.md) covers a keyboard interruption during background updates after closing a review. This viewer-only correction keeps earlier provider results tied to their actual revision. R1 now proposes 67 tasks. AG-R1 revision 12 keeps the original release gates. Leave DV-219 paused.

[DV-292](../tickets/DV-292/ticket.md) replaces the numeric turn allowance with ongoing access for one reviewed conversation. The owner requested this change for ticket chats. R1 now proposes 68 tasks. AG-R1 revision 13 includes the eleventh required path under the two focus epics. It retains the real project and human acceptance checks. Keep DV-219 paused.

[DV-293](../tickets/DV-293/ticket.md) adds assisted Human validation between Global tests and Merge in new print projects. The sample must preserve the implementation context and wait for an explicit functional decision. R1 now proposes 69 tasks. AG-R1 revision 14 keeps the human release checks. DV-219 remains paused.

[DV-294](../tickets/DV-294/ticket.md) adds an editable deployment plan with isolated scripts and a separately confirmed local Git handoff to new print projects. R1 now proposes 70 tasks. AG-R1 revision 15 keeps the human release checks. DV-219 remains paused.

[DV-295](../tickets/DV-295/ticket.md) uses the two ticket panes from the viewer specification for the owner’s current stage, conversation and supporting records. R1 now proposes 71 tasks. AG-R1 revision 16 keeps the human release checks. DV-219 remains paused.

[DV-296](../tickets/DV-296/ticket.md) adapts New task to the local preview with a working type selector and an inline version dialog. The owner deferred assignment and decision deadline controls. See the [scope proposal](../tickets/DV-296/intake.md). R1 now proposes 72 tasks. AG-R1 revision 17 keeps the human release checks. DV-219 remains paused.

[DV-297](../tickets/DV-297/ticket.md) adds the Agents page and Kanban prompt controls. The [stage settings proposal](../tickets/DV-297/settings.md) separates project instructions from per-stage work and keeps existing access boundaries. R1 now proposes 73 tasks. AG-R1 revision 18 keeps the human release checks. DV-219 remains paused.

[DV-298](../tickets/DV-298/ticket.md) prepares an independent Claude Opus 5.5 reviewer in the [sample workflow](../tickets/DV-298/review.md) without extending login or transfer permissions to ordinary projects. R1 now proposes 74 tasks. AG-R1 revision 19 keeps the human release checks. DV-219 remains paused.

[DV-299](../tickets/DV-299/ticket.md) moves the local provider agreement to Agents. R1 now proposes 75 tasks. AG-R1 revision 20 keeps the human release checks. DV-219 remains paused.

[DV-300](../tickets/DV-300/ticket.md) organizes stage assignments by agent session and supports standalone profile creation. R1 now proposes 76 tasks. AG-R1 revision 21 keeps the human release checks. DV-219 remains paused.

[DV-301](../tickets/DV-301/ticket.md) allows explicit cross-role author session moves. R1 now proposes 77 tasks. AG-R1 revision 22 keeps the human release checks. DV-219 remains paused.

[DV-302](../tickets/DV-302/ticket.md) adds a nondestructive owner exit from a ticket into a terminal board lane. R1 now proposes 78 tasks. AG-R1 revision 23 keeps the human release checks. DV-219 remains paused.

[DV-303](../tickets/DV-303/ticket.md) connects the agent editor to the configured provider model catalogs. R1 now proposes 79 tasks. AG-R1 revision 24 keeps the human release checks. DV-219 remains paused.

[DV-304](../tickets/DV-304/ticket.md) makes the current stage and agent identifiable directly in the ticket. R1 now proposes 80 tasks. AG-R1 revision 25 keeps the human release checks. DV-219 remains paused.

[DV-305](../tickets/DV-305/ticket.md) puts pending agent access alongside the relevant chat controls. R1 now proposes 81 tasks. AG-R1 revision 26 keeps the human release checks. DV-219 remains paused.

[DV-306](../tickets/DV-306/ticket.md) implements the discussion-driven epic proposal and backlog conversion described by DV-219. R1 now proposes 82 tasks. AG-R1 revision 27 keeps the human release checks. The related general CLI planning exercise remains tracked in DV-219.

[DV-307](../tickets/DV-307/ticket.md) puts the workflow stage next to the type and the active agent status above the conversation. R1 now proposes 83 tasks. AG-R1 revision 28 keeps the human release checks.

[DV-308](../tickets/DV-308/ticket.md) starts the ticket conversation automatically in the sample workflow when the reviewed permission is available. R1 now proposes 84 tasks. AG-R1 revision 29 keeps the human release checks.

[DV-309](../tickets/DV-309/ticket.md) puts approved decisions and their verified Git commits directly into the ticket conversation. R1 now proposes 85 tasks. AG-R1 revision 30 keeps the human release checks.

[DV-310](../tickets/DV-310/ticket.md) renames the technical impact stage in the viewer while retaining its stable route key. R1 now proposes 86 tasks. AG-R1 revision 31 keeps the human release checks.

[DV-311](../tickets/DV-311/ticket.md) applies one selectable pastel to the Kanban cards linked to an epic. R1 now proposes 87 tasks. AG-R1 revision 32 keeps the human release checks.

[DV-312](../tickets/DV-312/ticket.md) preserves stage boundaries in the conversation, including returns. R1 now proposes 88 tasks. AG-R1 revision 33 keeps the human release checks.

[DV-313](../tickets/DV-313/ticket.md) accepts valid analyst child keys and protects the reviewed dependency graph. R1 now proposes 89 tasks. AG-R1 revision 34 keeps the human release checks.

[DV-314](../tickets/DV-314/ticket.md) records the analyst's first branch name while preserving the original ticket worktree. R1 now proposes 90 tasks. AG-R1 revision 35 keeps the human release checks.

[DV-315](../tickets/DV-315/ticket.md) exposes the epic breakdown in Spec chat and lets the owner discuss the plan before reviewing it. R1 now proposes 91 tasks. AG-R1 revision 36 keeps the human release checks.

[DV-316](../tickets/DV-316/ticket.md) shows a child ticket's parent epic in the header and uses the shared Kanban palette. R1 now proposes 92 tasks. AG-R1 revision 37 keeps the human release checks.

[DV-317](../tickets/DV-317/ticket.md) separates functional planning from Architecture review and checks technical prerequisites at entry. R1 now proposes 93 tasks. AG-R1 revision 38 keeps the human release checks.

[DV-318](../tickets/DV-318/ticket.md) proposes a first-run inventory for existing projects. R1 now proposes 94 tasks. AG-R1 revision 39 retains the human release checks. Documentation drafting remains an R4 experiment in DV-270.

On December 12, 2026 the project owner authorized preparing stacked development candidates from verified SHAs and pushing them to GitHub. Keep `main` as the integration target. Compare each increment with the preceding candidate and retain the actual base and test revisions. Direct development work may supply evidence while the workflow awaits review. A candidate branch is not an integrated dependency. Confirm the final target, repeat affected checks and obtain the required human decisions before integration. No merge or approval was authorized.

[DV-276](https://github.com/JGrossholtz/dotvibe/tree/dotvibe/DV-276/.vibe/tickets/DV-276) records the owner-selected rule and reviewed proposal on a separate planning branch. AG-276 passed for documentation only. The current release inventory remains unchanged on the development stack until review.

[DV-277](https://github.com/JGrossholtz/dotvibe/blob/d5039cd30192dcffbd5a37f3f07ac4d7a302f8e7/.vibe/tickets/DV-277/revision.md) records the owner's choice to draft a reasoned return after a Merge approval expires. The [independent review](https://github.com/JGrossholtz/dotvibe/blob/e71f2590d0a79b6745b10c38db4666ad5c74b0f2/.vibe/trace/commits/dotvibe/d5039cd30192dcffbd5a37f3f07ac4d7a302f8e7.yaml) covers the proposed wording and graph. The product rejects activation of that extra exit until the worker can reconcile prior effects and enforce the return conditions. Existing tickets keep their original pins.

## Tested candidates

The following stack was tested on Linux. Each result applies to its linked revision only. The shared thread can contain a later handoff than the implementation commit. The most recent ticket in this checkout and the ordered index determine where to resume. Keep [AG-R1](../tests/agentic/AG-R1.yaml) and MT-LOT-001 open.

| Ticket | User outcome | Tested source and knowledge | Independent case |
|---|---|---|---|
| [DV-200](../tickets/DV-200/ticket.md) | Create a prototype ticket without side effects | [`1a0588e31afe`](../trace/commits/dotvibe/1a0588e31afe2f009d131f654d6b240273126cc1.yaml) | AG-200 PASS |
| [DV-201](../tickets/DV-201/ticket.md) | Prepare and reopen the prototype worktree | [`35dc6ea96a64`](../trace/commits/dotvibe/35dc6ea96a6440690143326cbb7a7f4ebe2fc43d.yaml) | AG-201 PASS |
| [DV-202](../tickets/DV-202/ticket.md) | Stop, reopen and abandon experiments safely | [`0b7a3a115f05`](../trace/commits/dotvibe/0b7a3a115f054ad544e2ccb6721aef2dd631264f.yaml) | AG-202 PASS |
| [DV-206](../tickets/DV-206/ticket.md) | Preview initialization and diagnose missing tools | [`1c8400c7910f`](../trace/commits/dotvibe/1c8400c7910f879966a85c7170a6a82d5cf58c9d.yaml) | AG-206 PASS |
| [DV-207](../tickets/DV-207/ticket.md) | Resolve embedded and external knowledge paths | [`22b963f1ea91`](../trace/commits/dotvibe/22b963f1ea915682a3f0ed85db0a7d9a250dbd90.yaml) | AG-207 PASS |
| [DV-208](../tickets/DV-208/ticket.md) | Start a local worker and report capabilities | [`f21fd51d2c67`](../trace/commits/dotvibe/f21fd51d2c67d7a81c8ef9b65d72709c23b3373f.yaml) | AG-208 PASS on rerun |
| [DV-209](../tickets/DV-209/ticket.md) | Create typed cards with explicit Git targets | [`7866bf54215b`](../trace/commits/dotvibe/7866bf54215b74bad3e543d08d5a52dbc0ee3854.yaml) | AG-209 BLOCKED |
| [DV-210](../tickets/DV-210/ticket.md) | Persist the attributed ticket thread | [`b7a4390e97c8`](../trace/commits/dotvibe/b7a4390e97c8ee9cdc972f5236c8144ff04d9662.yaml) | AG-210 PASS |
| [DV-226](../tickets/DV-226/ticket.md) | Publish a question and saved replies immediately | [`726181091b64`](../trace/commits/dotvibe/726181091b64fc38a34be562edf1e81c2bc15a57.yaml) | AG-226 PASS |
| [DV-212](../tickets/DV-212/ticket.md) | Select a context per visit and role | [`850f71ce1a2c`](../trace/commits/dotvibe/850f71ce1a2cd6e9e39cc21be4a6ed10a6d69bf0.yaml) | AG-212 PASS |
| [DV-215](../tickets/DV-215/ticket.md) | Validate stage modes, pin profiles and save a settings draft | [`c7087d5e28d5`](../trace/commits/dotvibe/c7087d5e28d59f61b8dc8888e80f9221f16d37f5.yaml) | AG-215 PASS |
| [DV-221](../tickets/DV-221/ticket.md) | Authorize a single isolated local check | [`55b81fa62882`](../trace/commits/dotvibe/55b81fa62882f3c41c8cd8ae7e88599c06bfda24.yaml) | AG-221 PASS |
| [DV-222](../tickets/DV-222/ticket.md) | Inspect models, run and cancel a local Codex turn | [`bd8d0f53de44`](../trace/commits/dotvibe/bd8d0f53de44a26f896f489895ce73e733179a98.yaml) | AG-222 PASS |
| [DV-227](../tickets/DV-227/ticket.md) | Resume one verified conversation with new input only | [`450f18daa016`](../trace/commits/dotvibe/450f18daa0169ad24e5892fe4406af37675ef2a2.yaml) | AG-227 PASS |
| [DV-213](../tickets/DV-213/ticket.md) | Recover a queued answer with verified current facts | [`88f4ab779f6d`](../trace/commits/dotvibe/88f4ab779f6d43e1d3fad58bd65445fa30392671.yaml) | AG-213 PASS |
| [DV-228](../tickets/DV-228/ticket.md) | Revise recovered answers and review the exact draft | [`d5c5f4d10126`](../trace/commits/dotvibe/d5c5f4d10126f055e9a0e0621c02370e1108bd42.yaml) | AG-228 PASS |
| [DV-003](../tickets/DV-003/ticket.md) | Open a specific decision and resume the selected visit | [`195380c5a6dc`](../trace/commits/dotvibe/195380c5a6dc0f792b22b26c85e59500e5953602.yaml) | AG-003 PASS |
| [DV-242](../tickets/DV-242/ticket.md) | Keep translated labels separate from persistent IDs and user text | [`f11e2d7a6585`](../trace/commits/dotvibe/f11e2d7a6585ab361bbabfc5c9f8d735a23bdce5.yaml) | AG-242 PASS |
| [DV-231](../tickets/DV-231/ticket.md) | Rank versions and defer one child with its PR base intact | [`de5077d58966`](../trace/commits/dotvibe/de5077d589664fac79ae95d09f62922b2dc422f1.yaml) | AG-231 PASS |
| [DV-232](../tickets/DV-232/ticket.md) | Keep personal views separate from urgent work | [`6c53906dc644`](../trace/commits/dotvibe/6c53906dc644cabacb8c97b1ec1a79d198d193d5.yaml) | AG-232 PASS |
| [DV-237](../tickets/DV-237/ticket.md) | Follow a requirement to its local changes | [`9165954a98ac`](../trace/commits/dotvibe/9165954a98ac22d31a11001a48591da508f3d325.yaml) | AG-237 PASS |
| [DV-239](../tickets/DV-239/ticket.md) | Compare original checks and evidence by release and revision | [`6b91741523da`](../trace/commits/dotvibe/6b91741523dafa3a1f887af0de36d72bf732f807.yaml) | AG-239 PASS |
| [DV-224](../tickets/DV-224/ticket.md) | Apply checked outcomes and inspect every stage request | [`00e666b5179e`](../trace/commits/dotvibe/00e666b5179e63eba36e1101f3bc2687ccc6efdc.yaml) | AG-224 PASS |
| [DV-250](../tickets/DV-250/ticket.md) | Compare both checks across a correction and a late failure | [`bc48a2aa4af2`](../trace/commits/dotvibe/bc48a2aa4af2599467f8c73a96d3b7c1b8f54a27.yaml) | AG-250 PASS |
| [DV-246](../tickets/DV-246/ticket.md) | Open and recover a draft against a chosen remote branch | [`63032bfd0a95`](../trace/commits/dotvibe/63032bfd0a95963d30e66b338addc68c4a7e49a7.yaml) | AG-246 PASS |
| [DV-247](../tickets/DV-247/ticket.md) | Review the exact PR head, check sources and previous decisions | [`1c6fe8b1a506`](../trace/commits/dotvibe/1c6fe8b1a506e84e45d22bfbd35240039c69245f.yaml) | AG-247 PASS |
| [DV-249](../tickets/DV-249/ticket.md) | Review a tested local change, confirm each decision and recover the ref update | [`e08e958bea01`](../trace/commits/dotvibe/e08e958bea017ef367daae762ecb92a32302b592.yaml) | AG-249 BLOCKED |
| [DV-204](../tickets/DV-204/ticket.md) | Review selected prototype changes on a separate branch | [`bd75b1b338ce`](../trace/commits/dotvibe/bd75b1b338ce58ac6276b74d688cc3026852955c.yaml) | AG-204 PASS |
| [DV-233](../tickets/DV-233/ticket.md) | Reopen moved specifications, compare revisions and follow related records | [`3d8c8cc1307e`](../trace/commits/dotvibe/3d8c8cc1307eb8a00d5290db530e541e3a7b9d7b.yaml) | AG-233 PASS on rerun |
| [DV-235](../tickets/DV-235/ticket.md) | Review an exact documentation diff and competing proposals | [`a036a0b6b5b0`](../trace/commits/dotvibe/a036a0b6b5b0ec6113a6407732d28cbb97a8a26b.yaml) | AG-235 PASS on rerun |
| [DV-203](../tickets/DV-203/ticket.md) | Propose a child specification or an amendment from selected trial findings | [`233c4fa9551b`](../trace/commits/dotvibe/233c4fa9551bfa788855d0e6f14aea6656f06355.yaml) | AG-203 PASS |
| [DV-225](../tickets/DV-225/ticket.md) | Pause a running ticket, use a supervised native terminal and return control | [`3f5b7335e02a`](../trace/commits/dotvibe/3f5b7335e02a1357fed84564900c12d844eea050.yaml) | AG-225 PASS |
| [DV-205](../tickets/DV-205/ticket.md) | Switch to a manual trial and return to the original workflow | [`cd6f406e7f0c`](../trace/commits/dotvibe/cd6f406e7f0c64065a68d81d2fb9ce2b26f67ed3.yaml) | AG-205 PASS |
| [DV-025](../tickets/DV-025/ticket.md) | Rebuild dotvibe after a plan move and inspect a real correction | [`b36cfc365ea2`](../trace/commits/dotvibe/b36cfc365ea245d7040b943d3db04c433fd3129b.yaml) | AG-025 BLOCKED |
| [DV-211](../tickets/DV-211/ticket.md) | Attach and reopen local files with verified downloads and previews | [`3e036aef3072`](../trace/commits/dotvibe/3e036aef30721d6b4f2cf656df878835fee500d9.yaml) | AG-211 PASS |
| [DV-216](../tickets/DV-216/ticket.md) | Compare session policies and migrate one ticket explicitly | [`8fd43bcb96b6`](../trace/commits/dotvibe/8fd43bcb96b69f0175e33288ee96906cfbf79433.yaml) | AG-216 PASS |
| [DV-217](../tickets/DV-217/ticket.md) | Edit stages and named outcomes in the same visual or text draft | [`17ff63b2495e`](../trace/commits/dotvibe/17ff63b2495e891288cb924d3c407735359a174e.yaml) | AG-217 PASS |
| [DV-218](../tickets/DV-218/ticket.md) | Simulate retries, returns and abandonment | [`51a6749f5742`](../trace/commits/dotvibe/51a6749f574281d9aa0ce6f1966932d4ec947785.yaml) | AG-218 PASS |
| [DV-278](../tickets/DV-278/ticket.md) | Enter Spec and review an editable limit of ten turns at start or renewal | [`b41188ee3690`](../trace/commits/dotvibe/b41188ee3690d655d9e6ceda9bab01de2fa4f747.yaml) | AG-278 PASS |
| [DV-280](../tickets/DV-280/ticket.md) | Correct requirements and review two real commits in the print Kanban | [`582f3e732ccf`](../trace/commits/dotvibe/582f3e732ccf1e876ae2c1cc460b461f339026ad.yaml) | AG-280 PASS |
| [DV-281](../tickets/DV-281/ticket.md) | Focused checks before implementation | [`c6199f78cef6`](../trace/commits/dotvibe/c6199f78cef66b120b11cd4665c4b45e5f414ffa.yaml) | AG-281 PASS |
| [DV-282](../tickets/DV-282/ticket.md) | Independent review, automatic returns and whole-project tests | [`56f2273033b3`](../trace/commits/dotvibe/56f2273033b37c529c067fd4c8e242a892015102.yaml) | AG-282 PASS |
| [DV-283](../tickets/DV-283/ticket.md) | Review and deliver the tested page locally | [`ecd19677afb3`](../trace/commits/dotvibe/ecd19677afb362efe9684c79e3e56410d3232f52.yaml) | AG-283 PASS |
| [DV-284](../tickets/DV-284/ticket.md) | Find the next print ticket and request a checked revision | [`f50eb884a949`](../trace/commits/dotvibe/f50eb884a949af615895433e24456cdbf37335a8.yaml) | AG-284 PASS |
| [DV-285](../tickets/DV-285/ticket.md) | Compare print proposals and find the next task from Specs | [`0261384bc46e`](../trace/commits/dotvibe/0261384bc46ee2dab803c8de1d6800d699e37323.yaml) | AG-285 PASS |
| [DV-286](../tickets/DV-286/ticket.md) | Open the local decision behind a print Spec revision | [`43632e9d8079`](../trace/commits/dotvibe/43632e9d80798a1973b38bc00aca703aad4cda15.yaml) | AG-286 PASS |
| [DV-287](../tickets/DV-287/ticket.md) | Follow the ticket conversation and review a frozen change separately | [`5d42113e0c5d`](../trace/commits/dotvibe/5d42113e0c5d1e8b9ec50767de5746cc1cdf7eb3.yaml) | AG-287 PASS |
| [DV-288](../tickets/DV-288/ticket.md) | Discuss and implement a change with five Codex roles | [`04dcac0407c4`](../trace/commits/dotvibe/04dcac0407c474ac466bd9f31f5bc97bd6c65c8f.yaml) | AG-288 FAIL |
| [DV-289](../tickets/DV-289/ticket.md) | Preserve replies and focus while another tab updates the ticket | [`db56db0ad8dc`](../trace/commits/dotvibe/db56db0ad8dccf2c62e2b92e125e11ec3866b7c1.yaml) | AG-289 PASS |
| [DV-290](../tickets/DV-290/ticket.md) | Verify generated test reports on Node 22 and 24 | [`59dc186c83a7`](../trace/commits/dotvibe/59dc186c83a709f25910966d3a971d187a8e5cfd.yaml) | AG-290 PASS |
| [DV-291](../tickets/DV-291/ticket.md) | Reopen the current diff after a background update | [`ae7cacd3578f`](../trace/commits/dotvibe/ae7cacd3578f7f452f474665690f08e0e5625a21.yaml) | AG-291 PASS |
| [DV-292](../tickets/DV-292/ticket.md) | Continue a reviewed conversation without counting calls | [`c7d0234a8fe1`](../trace/commits/dotvibe/c7d0234a8fe1d1c2ea4c0549c2f8b489749ac49c.yaml) | AG-292 PASS |
| [DV-293](../tickets/DV-293/ticket.md) | Guide a human through the tested change before Merge | [`f88a3d789bb0`](../trace/commits/dotvibe/f88a3d789bb0dff9c1c2ecd89cf1d4699b26ef21.yaml) | AG-293 PASS |
| [DV-294](../tickets/DV-294/ticket.md) | Review and execute an ordered project deployment plan | [`4eecf66f4440`](../trace/commits/dotvibe/4eecf66f4440cf19344e3e1187a34aae1f51a38b.yaml) | AG-294 PASS |
| [DV-295](../tickets/DV-295/ticket.md) | Keep linked evidence and commits beside the current conversation | [`a1d8abffef0a`](../trace/commits/dotvibe/a1d8abffef0a3b9f66554843b6f301fd37d0890a.yaml) | AG-295 PASS |
| [DV-296](../tickets/DV-296/ticket.md) | Choose a task type and an existing or new version | [`94b31d354427`](../trace/commits/dotvibe/94b31d3544270b55a0d9104ffea8c4e5e644bf9c.yaml) | AG-296 PASS |
| [DV-297](../tickets/DV-297/ticket.md) | Set stage prompts, profiles, effort and session reuse from the viewer | [`f6bd821e3aa6`](../trace/commits/dotvibe/f6bd821e3aa6a84cd0648b688201286dd899e63b.yaml) | AG-297 PASS |

The [DV-292 candidate](../trace/commits/dotvibe/c7d0234a8fe1d1c2ea4c0549c2f8b489749ac49c.yaml) supports ongoing discussion after one owner start. A matching answer resumes the same compatible Spec visit. In the sample, authorization follows the ticket through the displayed roles. A previously limited provider discussion needs one current review. Stop, interrupted work and human decisions remain separate. AG-292 covers local behavior with networkless test peers. The live portions of AG-278 r2 and AG-288 r2 remain BLOCKED on this revision. Human review, integration and release acceptance are pending.

The [DV-291 candidate](../trace/commits/dotvibe/ae7cacd3578f7f452f474665690f08e0e5625a21.yaml) passed AG-291 on keyboard focus, draft preservation and the handoff from Spec to Design. The packaged viewer and the full local suite passed. AG-288 remains BLOCKED on this revision. The live evidence belongs to earlier revisions and all approved attempts are used. With two windows and no model, the second window showed all 100 local notes once. Its p95 was 295.32 ms during the general suite and 247.42 ms on a separate run. The parallel run exceeded the proposed 250 ms target. Stop for owner feedback.

The [DV-290 candidate](../trace/commits/dotvibe/59dc186c83a709f25910966d3a971d187a8e5cfd.yaml) completed the five-role live AG-288 journey after the owner extended the quota. All 18 authorized attempts are used. The live journey stopped at Merge without moving the target. Independent AG-288 failed on a later read that displaced keyboard focus after closing a replaced diff. Track that correction in DV-291. Human review remains pending.

The [DV-289 candidate](../trace/commits/dotvibe/db56db0ad8dccf2c62e2b92e125e11ec3866b7c1.yaml) passed AG-289 and the two real analyst calls. Its AG-288 rerun is BLOCKED. The remaining two authorized attempts cannot cover all five roles. The earlier eight-call journey and AG-288 FAIL remain attached to their own revision.

DV-025 exposed duplicate results in the global history. The [DV-239 correction](../trace/commits/dotvibe/b3fcd617d30e72b950996fa0f8857b52aaaeaa58.yaml) passed AG-239 on the new revision. Both the original and the corrected assessments remain available.

AG-208 passed after two disconnected restarts under kernel network isolation with a loopback listener inventory. The prior blocked result remains available. The typed board has passing Linux observations and still needs Windows and macOS trials. The [DV-232 identity refresh rerun](../trace/commits/dotvibe/085e91b52b6d39e16ae067ea4b958f77890ec15e.yaml) verified a delayed board update found during DV-224. AG-227 used four authorized Codex turns on synthetic input. The six-turn budget for AG-222 and AG-227 is exhausted. DV-213 reconstructs queued Spec answers on the original worker. External Git checkout pairs, selective integration and a human decision on the tested change remain open. Local CLI notes now use the product journal. Keep the bootstrap utility for specification lookup, planning checks and reader generation.

## Reconciliation

- REQ-SELF-002 points at DV-025, already awaiting review for the bootstrap subset. Use that reader immediately. The ordered plan and explicit assignment start product work at DV-200. Keep end-to-end self-use pending.
- The original checkout had only `master` while the manifest and ticket targets use `main`. The owner requested `main` and an initial push. Remote publication of a branch grants no workflow approval or merge permission.
- The manual prototype can reopen after abandonment and delegate completion to the standard workflow. REQ-GRAPH-003 and REQ-GRAPH-004 require terminal resolutions and reachable completion. DV-276 proposes treating a confirmed handoff as a path only after the destination gates are verified. DV-218 must still implement the checks. Keep existing spec pins intact until review.
- REQ-PLAN-005 illustrates distinct routes for bugs and features. The seed maps both to the same workflow. Exercise custom routes with a separate test registry in DV-219.
- The stage policy `fresh` starts a **visit**. Calling the bootstrap policy for every reply would reset context. DV-227 resumes within that visit. DV-213 verifies the checkpoint. DV-228 preserves a correction across recovery and requires a separate decision on the reviewed proposal.
