# Ordered work by release

Generated from the current planning records. Each row represents one task. Parent epics are tracking records. A check definition supplies no result. See the [spec index](spec-index.md) and [coverage matrix](../trace/coverage.csv).

## R1 · Foundations

[VER-001](../releases/VER-001.yaml) · 13 epics · 133 tasks · [AG-R1](../tests/agentic/AG-R1.yaml)

Take one idea from a live conversation or an isolated prototype to a tested, human-reviewed change.

| Task | Work | Priority | Epic | Prerequisites | Primary case |
|---|---|---|---|---|---|
| [DV-200](../tickets/DV-200/ticket.md) | Create a prototype ticket without side effects | P0 | [DV-026](../tickets/DV-026/ticket.md) | — | [AG-200](../tests/agentic/AG-200.yaml) |
| [DV-201](../tickets/DV-201/ticket.md) | Prepare and reopen the prototype worktree | P0 | [DV-026](../tickets/DV-026/ticket.md) | [DV-200](../tickets/DV-200/ticket.md) | [AG-201](../tests/agentic/AG-201.yaml) |
| [DV-202](../tickets/DV-202/ticket.md) | Stop, reopen and abandon experiments safely | P0 | [DV-026](../tickets/DV-026/ticket.md) | [DV-201](../tickets/DV-201/ticket.md) | [AG-202](../tests/agentic/AG-202.yaml) |
| [DV-206](../tickets/DV-206/ticket.md) | Preview initialization and diagnose missing tools | P1 | [DV-028](../tickets/DV-028/ticket.md) | — | [AG-206](../tests/agentic/AG-206.yaml) |
| [DV-207](../tickets/DV-207/ticket.md) | Resolve embedded and external knowledge paths | P1 | [DV-028](../tickets/DV-028/ticket.md) | [DV-206](../tickets/DV-206/ticket.md) | [AG-207](../tests/agentic/AG-207.yaml) |
| [DV-318](../tickets/DV-318/ticket.md) | Inventory existing project assets and Git submodules before setup | P1 | [DV-028](../tickets/DV-028/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-318](../tests/agentic/AG-318.yaml) |
| [DV-319](../tickets/DV-319/ticket.md) | Connect the local analyst and follow project discovery from the board | P1 | — | [DV-318](../tickets/DV-318/ticket.md) | [AG-319](../tests/agentic/AG-319.yaml) |
| [DV-320](../tickets/DV-320/ticket.md) | Trace requirements through architecture and native test comments with grep | P1 | — | [DV-319](../tickets/DV-319/ticket.md) | [AG-320](../tests/agentic/AG-320.yaml) |
| [DV-321](../tickets/DV-321/ticket.md) | Use Git history to find requirements in current code | P1 | — | [DV-320](../tickets/DV-320/ticket.md) | [AG-321](../tests/agentic/AG-321.yaml) |
| [DV-322](../tickets/DV-322/ticket.md) | Rebuild a project inventory from evidence with a selected reasoning effort | P1 | — | [DV-321](../tickets/DV-321/ticket.md) | [AG-322](../tests/agentic/AG-322.yaml) |
| [DV-323](../tickets/DV-323/ticket.md) | Gate deployment on manually run post-merge global tests | P1 | — | [DV-319](../tickets/DV-319/ticket.md) | [AG-323](../tests/agentic/AG-323.yaml) |
| [DV-324](../tickets/DV-324/ticket.md) | Authorize post-merge global tests with one human decision | P1 | — | [DV-323](../tickets/DV-323/ticket.md) | [AG-324](../tests/agentic/AG-324.yaml) |
| [DV-325](../tickets/DV-325/ticket.md) | Save the project analyst model and reasoning effort | P1 | — | [DV-322](../tickets/DV-322/ticket.md) | [AG-325](../tests/agentic/AG-325.yaml) |
| [DV-326](../tickets/DV-326/ticket.md) | Choose an analyst when resuming the saved analysis | P1 | — | [DV-325](../tickets/DV-325/ticket.md) | [AG-326](../tests/agentic/AG-326.yaml) |
| [DV-208](../tickets/DV-208/ticket.md) | Start a local worker and report capabilities | P1 | [DV-028](../tickets/DV-028/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-208](../tests/agentic/AG-208.yaml) |
| [DV-209](../tickets/DV-209/ticket.md) | Create typed cards with explicit Git targets | P1 | [DV-107](../tickets/DV-107/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-209](../tests/agentic/AG-209.yaml) |
| [DV-210](../tickets/DV-210/ticket.md) | Persist the attributed ticket thread | P1 | [DV-107](../tickets/DV-107/ticket.md) | [DV-209](../tickets/DV-209/ticket.md) | [AG-210](../tests/agentic/AG-210.yaml) |
| [DV-226](../tickets/DV-226/ticket.md) | Publish a question and saved replies immediately | P0 | [DV-039](../tickets/DV-039/ticket.md) | [DV-210](../tickets/DV-210/ticket.md) [DV-208](../tickets/DV-208/ticket.md) | [AG-226](../tests/agentic/AG-226.yaml) |
| [DV-212](../tickets/DV-212/ticket.md) | Select a context per visit and role | P1 | [DV-034](../tickets/DV-034/ticket.md) | [DV-208](../tickets/DV-208/ticket.md) | [AG-212](../tests/agentic/AG-212.yaml) |
| [DV-215](../tickets/DV-215/ticket.md) | Load stage modes and reusable profiles | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-215](../tests/agentic/AG-215.yaml) |
| [DV-221](../tickets/DV-221/ticket.md) | Authorize an isolated local run | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-208](../tickets/DV-208/ticket.md) [DV-215](../tickets/DV-215/ticket.md) | [AG-221](../tests/agentic/AG-221.yaml) |
| [DV-222](../tickets/DV-222/ticket.md) | Run and cancel a local Codex turn | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-221](../tickets/DV-221/ticket.md) | [AG-222](../tests/agentic/AG-222.yaml) |
| [DV-227](../tickets/DV-227/ticket.md) | Resume the right agent with only new input | P0 | [DV-039](../tickets/DV-039/ticket.md) | [DV-226](../tickets/DV-226/ticket.md) [DV-222](../tickets/DV-222/ticket.md) [DV-212](../tickets/DV-212/ticket.md) | [AG-227](../tests/agentic/AG-227.yaml) |
| [DV-213](../tickets/DV-213/ticket.md) | Recover from a missing provider session | P1 | [DV-034](../tickets/DV-034/ticket.md) | [DV-212](../tickets/DV-212/ticket.md) | [AG-213](../tests/agentic/AG-213.yaml) |
| [DV-228](../tickets/DV-228/ticket.md) | Correct a reply and recover an interrupted discussion | P0 | [DV-039](../tickets/DV-039/ticket.md) | [DV-227](../tickets/DV-227/ticket.md) [DV-213](../tickets/DV-213/ticket.md) | [AG-228](../tests/agentic/AG-228.yaml) |
| [DV-278](../tickets/DV-278/ticket.md) | Start a reviewed specification discussion from a ticket | P0 | [DV-039](../tickets/DV-039/ticket.md) | [DV-209](../tickets/DV-209/ticket.md) [DV-227](../tickets/DV-227/ticket.md) [DV-228](../tickets/DV-228/ticket.md) | [AG-278](../tests/agentic/AG-278.yaml) |
| [DV-327](../tickets/DV-327/ticket.md) | Let ticket agents inspect project sources and draft specification edits | P1 | — | [DV-278](../tickets/DV-278/ticket.md) | [AG-327](../tests/agentic/AG-327.yaml) |
| [DV-003](../tickets/DV-003/ticket.md) | Collect pending decisions | P1 | — | [DV-228](../tickets/DV-228/ticket.md) | [AG-003](../tests/agentic/AG-003.yaml) |
| [DV-242](../tickets/DV-242/ticket.md) | Use stable US English keys and machine IDs | P1 | [DV-027](../tickets/DV-027/ticket.md) | — | [AG-242](../tests/agentic/AG-242.yaml) |
| [DV-231](../tickets/DV-231/ticket.md) | Rank versions and retarget a child | P1 | [DV-002](../tickets/DV-002/ticket.md) | [DV-209](../tickets/DV-209/ticket.md) | [AG-231](../tests/agentic/AG-231.yaml) |
| [DV-232](../tickets/DV-232/ticket.md) | Filter personal work and honor Immediate safely | P1 | [DV-002](../tickets/DV-002/ticket.md) | [DV-231](../tickets/DV-231/ticket.md) | [AG-232](../tests/agentic/AG-232.yaml) |
| [DV-237](../tickets/DV-237/ticket.md) | Index ticket and requirement commit trailers | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-237](../tests/agentic/AG-237.yaml) |
| [DV-239](../tickets/DV-239/ticket.md) | Distinguish linked tests from current validation | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-237](../tickets/DV-237/ticket.md) | [AG-239](../tests/agentic/AG-239.yaml) |
| [DV-224](../tickets/DV-224/ticket.md) | Validate proposed transitions and record attempts | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-221](../tickets/DV-221/ticket.md) [DV-215](../tickets/DV-215/ticket.md) | [AG-224](../tests/agentic/AG-224.yaml) |
| [DV-250](../tickets/DV-250/ticket.md) | Run the failure and correction loop | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-239](../tickets/DV-239/ticket.md) [DV-224](../tickets/DV-224/ticket.md) | [AG-250](../tests/agentic/AG-250.yaml) |
| [DV-246](../tickets/DV-246/ticket.md) | Create the correct branch and draft PR once | P1 | [DV-101](../tickets/DV-101/ticket.md) | [DV-201](../tickets/DV-201/ticket.md) [DV-209](../tickets/DV-209/ticket.md) | [AG-246](../tests/agentic/AG-246.yaml) |
| [DV-247](../tickets/DV-247/ticket.md) | Bind human review and checks to the candidate | P1 | [DV-101](../tickets/DV-101/ticket.md) | [DV-246](../tickets/DV-246/ticket.md) [DV-239](../tickets/DV-239/ticket.md) | [AG-247](../tests/agentic/AG-247.yaml) |
| [DV-249](../tickets/DV-249/ticket.md) | Enforce the final integration gate | P1 | [DV-101](../tickets/DV-101/ticket.md) | [DV-247](../tickets/DV-247/ticket.md) [DV-224](../tickets/DV-224/ticket.md) | [AG-249](../tests/agentic/AG-249.yaml) |
| [DV-204](../tickets/DV-204/ticket.md) | Review selected prototype changes on a clean candidate | P0 | [DV-026](../tickets/DV-026/ticket.md) | [DV-202](../tickets/DV-202/ticket.md) [DV-249](../tickets/DV-249/ticket.md) [DV-250](../tickets/DV-250/ticket.md) | [AG-204](../tests/agentic/AG-204.yaml) |
| [DV-233](../tickets/DV-233/ticket.md) | Read nested specifications by stable ID | P1 | [DV-033](../tickets/DV-033/ticket.md) | [DV-207](../tickets/DV-207/ticket.md) | [AG-233](../tests/agentic/AG-233.yaml) |
| [DV-235](../tickets/DV-235/ticket.md) | Propose documentation changes against a baseline | P1 | [DV-033](../tickets/DV-033/ticket.md) | [DV-233](../tickets/DV-233/ticket.md) | [AG-235](../tests/agentic/AG-235.yaml) |
| [DV-203](../tickets/DV-203/ticket.md) | Turn observations into a spec proposal | P0 | [DV-026](../tickets/DV-026/ticket.md) | [DV-201](../tickets/DV-201/ticket.md) [DV-235](../tickets/DV-235/ticket.md) | [AG-203](../tests/agentic/AG-203.yaml) |
| [DV-225](../tickets/DV-225/ticket.md) | Hand a ticket to an interactive CLI session | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-222](../tickets/DV-222/ticket.md) [DV-224](../tickets/DV-224/ticket.md) | [AG-225](../tests/agentic/AG-225.yaml) |
| [DV-205](../tickets/DV-205/ticket.md) | Switch a running task to manual experimentation | P0 | [DV-026](../tickets/DV-026/ticket.md) | [DV-201](../tickets/DV-201/ticket.md) [DV-225](../tickets/DV-225/ticket.md) | [AG-205](../tests/agentic/AG-205.yaml) |
| [DV-025](../tickets/DV-025/ticket.md) | Run the project from its own files | P0 | — | — | [AG-025](../tests/agentic/AG-025.yaml) |
| [DV-211](../tickets/DV-211/ticket.md) | Inspect attachments without executing active content | P1 | [DV-107](../tickets/DV-107/ticket.md) | [DV-210](../tickets/DV-210/ticket.md) | [AG-211](../tests/agentic/AG-211.yaml) |
| [DV-216](../tickets/DV-216/ticket.md) | Version session policies and migrate a ticket | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-215](../tickets/DV-215/ticket.md) [DV-212](../tickets/DV-212/ticket.md) | [AG-216](../tests/agentic/AG-216.yaml) |
| [DV-217](../tickets/DV-217/ticket.md) | Edit stages and named exits visually | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-215](../tickets/DV-215/ticket.md) | [AG-217](../tests/agentic/AG-217.yaml) |
| [DV-218](../tickets/DV-218/ticket.md) | Simulate retries, returns and abandonment | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-217](../tickets/DV-217/ticket.md) | [AG-218](../tests/agentic/AG-218.yaml) |
| [DV-279](../tickets/DV-279/ticket.md) | Define the reviewed Spec and Design commits for one workflow | P1 | — | — | [AG-279](../tests/agentic/AG-279.yaml) |
| [DV-280](../tickets/DV-280/ticket.md) | Review and commit Spec and Design in the print project | P0 | — | [DV-278](../tickets/DV-278/ticket.md) | [AG-280](../tests/agentic/AG-280.yaml) |
| [DV-281](../tickets/DV-281/ticket.md) | Define and run focused tests before committing development | P0 | — | [DV-280](../tickets/DV-280/ticket.md) | [AG-281](../tests/agentic/AG-281.yaml) |
| [DV-282](../tickets/DV-282/ticket.md) | Return independent findings and global failures to the right agent | P0 | — | [DV-281](../tickets/DV-281/ticket.md) | [AG-282](../tests/agentic/AG-282.yaml) |
| [DV-283](../tickets/DV-283/ticket.md) | Deliver the exact reviewed print candidate to a local destination | P0 | — | [DV-282](../tickets/DV-282/ticket.md) | [AG-283](../tests/agentic/AG-283.yaml) |
| [DV-284](../tickets/DV-284/ticket.md) | Follow a second print request through every available control | P1 | — | [DV-283](../tickets/DV-283/ticket.md) [DV-242](../tickets/DV-242/ticket.md) | [AG-284](../tests/agentic/AG-284.yaml) |
| [DV-285](../tickets/DV-285/ticket.md) | Keep the current print specification and the next task visible | P1 | — | [DV-284](../tickets/DV-284/ticket.md) [DV-233](../tickets/DV-233/ticket.md) | [AG-285](../tests/agentic/AG-285.yaml) |
| [DV-286](../tickets/DV-286/ticket.md) | Show the verified local decision beside each print Spec revision | P1 | — | [DV-285](../tickets/DV-285/ticket.md) [DV-237](../tickets/DV-237/ticket.md) | [AG-286](../tests/agentic/AG-286.yaml) |
| [DV-287](../tickets/DV-287/ticket.md) | Open the ticket as a conversation and review changes separately | P0 | — | [DV-286](../tickets/DV-286/ticket.md) | [AG-287](../tests/agentic/AG-287.yaml) |
| [DV-288](../tickets/DV-288/ticket.md) | Work a sample ticket with distinct Codex agents from chat to review | P0 | — | [DV-287](../tickets/DV-287/ticket.md) [DV-222](../tickets/DV-222/ticket.md) [DV-227](../tickets/DV-227/ticket.md) [DV-282](../tickets/DV-282/ticket.md) | [AG-288](../tests/agentic/AG-288.yaml) |
| [DV-289](../tickets/DV-289/ticket.md) | Keep ticket replies intact during live updates | P0 | — | [DV-287](../tickets/DV-287/ticket.md) | [AG-289](../tests/agentic/AG-289.yaml) |
| [DV-290](../tickets/DV-290/ticket.md) | Verify generated test results on Node 22 and 24 | P1 | — | [DV-250](../tickets/DV-250/ticket.md) [DV-282](../tickets/DV-282/ticket.md) | [AG-290](../tests/agentic/AG-290.yaml) |
| [DV-291](../tickets/DV-291/ticket.md) | Keep focus on Review diff across background reads | P2 | — | [DV-289](../tickets/DV-289/ticket.md) | [AG-291](../tests/agentic/AG-291.yaml) |
| [DV-292](../tickets/DV-292/ticket.md) | Keep ticket conversations open without a turn limit | P0 | [DV-039](../tickets/DV-039/ticket.md) | [DV-278](../tickets/DV-278/ticket.md) [DV-291](../tickets/DV-291/ticket.md) | [AG-292](../tests/agentic/AG-292.yaml) |
| [DV-293](../tickets/DV-293/ticket.md) | Validate the working change with its developer before merging | P0 | — | [DV-282](../tickets/DV-282/ticket.md) [DV-283](../tickets/DV-283/ticket.md) [DV-292](../tickets/DV-292/ticket.md) | [AG-293](../tests/agentic/AG-293.yaml) |
| [DV-294](../tickets/DV-294/ticket.md) | Review and run a project deployment script with ordered steps | P0 | — | [DV-221](../tickets/DV-221/ticket.md) [DV-283](../tickets/DV-283/ticket.md) [DV-293](../tickets/DV-293/ticket.md) | [AG-294](../tests/agentic/AG-294.yaml) |
| [DV-295](../tickets/DV-295/ticket.md) | Keep ticket context beside the current stage and conversation | P0 | — | [DV-287](../tickets/DV-287/ticket.md) [DV-293](../tickets/DV-293/ticket.md) [DV-294](../tickets/DV-294/ticket.md) [DV-235](../tickets/DV-235/ticket.md) [DV-237](../tickets/DV-237/ticket.md) | [AG-295](../tests/agentic/AG-295.yaml) |
| [DV-296](../tickets/DV-296/ticket.md) | Choose a task type and an existing or new version in the local viewer | P0 | — | [DV-209](../tickets/DV-209/ticket.md) [DV-231](../tickets/DV-231/ticket.md) [DV-232](../tickets/DV-232/ticket.md) [DV-003](../tickets/DV-003/ticket.md) [DV-285](../tickets/DV-285/ticket.md) [DV-295](../tickets/DV-295/ticket.md) | [AG-296](../tests/agentic/AG-296.yaml) |
| [DV-297](../tickets/DV-297/ticket.md) | Configure the agent, instructions, effort and conversation for each stage | P0 | — | [DV-215](../tickets/DV-215/ticket.md) [DV-216](../tickets/DV-216/ticket.md) [DV-222](../tickets/DV-222/ticket.md) [DV-292](../tickets/DV-292/ticket.md) [DV-293](../tickets/DV-293/ticket.md) [DV-296](../tickets/DV-296/ticket.md) | [AG-297](../tests/agentic/AG-297.yaml) |
| [DV-298](../tickets/DV-298/ticket.md) | Select Claude Opus 5.5 for independent review in Print Studio | P0 | — | [DV-222](../tickets/DV-222/ticket.md) [DV-292](../tickets/DV-292/ticket.md) [DV-293](../tickets/DV-293/ticket.md) [DV-297](../tickets/DV-297/ticket.md) | [AG-298](../tests/agentic/AG-298.yaml) |
| [DV-299](../tickets/DV-299/ticket.md) | Manage project-wide provider access from Agents | P0 | — | [DV-297](../tickets/DV-297/ticket.md) [DV-298](../tickets/DV-298/ticket.md) | [AG-299](../tests/agentic/AG-299.yaml) |
| [DV-300](../tickets/DV-300/ticket.md) | Organize stages into agent sessions and create agent profiles | P0 | — | [DV-297](../tickets/DV-297/ticket.md) [DV-299](../tickets/DV-299/ticket.md) | [AG-300](../tests/agentic/AG-300.yaml) |
| [DV-301](../tickets/DV-301/ticket.md) | Move author stages into existing agent sessions | P0 | — | [DV-300](../tickets/DV-300/ticket.md) | [AG-301](../tests/agentic/AG-301.yaml) |
| [DV-302](../tickets/DV-302/ticket.md) | Abandon a ticket from its detail and keep it on the board | P0 | — | [DV-209](../tickets/DV-209/ticket.md) [DV-295](../tickets/DV-295/ticket.md) | [AG-302](../tests/agentic/AG-302.yaml) |
| [DV-303](../tickets/DV-303/ticket.md) | Populate agent model pickers from the configured providers | P0 | — | [DV-222](../tickets/DV-222/ticket.md) [DV-298](../tickets/DV-298/ticket.md) [DV-301](../tickets/DV-301/ticket.md) | [AG-303](../tests/agentic/AG-303.yaml) |
| [DV-304](../tickets/DV-304/ticket.md) | Identify the current stage and assigned agent in ticket details | P0 | — | [DV-295](../tickets/DV-295/ticket.md) [DV-297](../tickets/DV-297/ticket.md) | [AG-304](../tests/agentic/AG-304.yaml) |
| [DV-305](../tickets/DV-305/ticket.md) | Place pending agent permissions above the chat composer | P0 | — | [DV-299](../tickets/DV-299/ticket.md) [DV-304](../tickets/DV-304/ticket.md) | [AG-305](../tests/agentic/AG-305.yaml) |
| [DV-306](../tickets/DV-306/ticket.md) | Let the Spec analyst propose an epic and backlog children | P0 | — | [DV-209](../tickets/DV-209/ticket.md) [DV-305](../tickets/DV-305/ticket.md) | [AG-306](../tests/agentic/AG-306.yaml) |
| [DV-307](../tickets/DV-307/ticket.md) | Put the workflow stage next to the ticket type | P0 | — | [DV-304](../tickets/DV-304/ticket.md) | [AG-307](../tests/agentic/AG-307.yaml) |
| [DV-308](../tickets/DV-308/ticket.md) | Start the stage discussion automatically after project authorization | P0 | — | [DV-299](../tickets/DV-299/ticket.md) [DV-305](../tickets/DV-305/ticket.md) | [AG-308](../tests/agentic/AG-308.yaml) |
| [DV-309](../tickets/DV-309/ticket.md) | Show approved decisions and their commits in the ticket discussion | P0 | — | [DV-304](../tickets/DV-304/ticket.md) [DV-305](../tickets/DV-305/ticket.md) | [AG-309](../tests/agentic/AG-309.yaml) |
| [DV-310](../tickets/DV-310/ticket.md) | Label the technical impact stage Architecture | P0 | — | [DV-307](../tickets/DV-307/ticket.md) | [AG-310](../tests/agentic/AG-310.yaml) |
| [DV-311](../tickets/DV-311/ticket.md) | Give an epic a pastel color for its Kanban cards | P0 | — | [DV-306](../tickets/DV-306/ticket.md) | [AG-311](../tests/agentic/AG-311.yaml) |
| [DV-312](../tickets/DV-312/ticket.md) | Show stage changes as separators in the ticket discussion | P0 | — | [DV-307](../tickets/DV-307/ticket.md) [DV-309](../tickets/DV-309/ticket.md) | [AG-312](../tests/agentic/AG-312.yaml) |
| [DV-313](../tickets/DV-313/ticket.md) | Accept uppercase child references in analyst epic plans | P0 | — | [DV-306](../tickets/DV-306/ticket.md) [DV-312](../tickets/DV-312/ticket.md) | [AG-313](../tests/agentic/AG-313.yaml) |
| [DV-314](../tickets/DV-314/ticket.md) | Name ticket branches from the first Spec response | P0 | — | [DV-201](../tickets/DV-201/ticket.md) [DV-308](../tickets/DV-308/ticket.md) [DV-313](../tickets/DV-313/ticket.md) | [AG-314](../tests/agentic/AG-314.yaml) |
| [DV-315](../tickets/DV-315/ticket.md) | Discuss an epic plan in Spec before reviewing it | P0 | — | [DV-306](../tickets/DV-306/ticket.md) [DV-313](../tickets/DV-313/ticket.md) | [AG-315](../tests/agentic/AG-315.yaml) |
| [DV-316](../tickets/DV-316/ticket.md) | Show the parent epic and its color in the ticket header | P0 | — | [DV-311](../tickets/DV-311/ticket.md) [DV-312](../tickets/DV-312/ticket.md) | [AG-316](../tests/agentic/AG-316.yaml) |
| [DV-317](../tickets/DV-317/ticket.md) | Review technical prerequisites before creating epic tickets | P0 | — | [DV-315](../tickets/DV-315/ticket.md) | [AG-317](../tests/agentic/AG-317.yaml) |
| [DV-328](../tickets/DV-328/ticket.md) | Explain user value and verification for each proposed ticket | P1 | — | [DV-317](../tickets/DV-317/ticket.md) [DV-327](../tickets/DV-327/ticket.md) | [AG-328](../tests/agentic/AG-328.yaml) |
| [DV-329](../tickets/DV-329/ticket.md) | Save agent defaults once for the next session | P1 | — | [DV-297](../tickets/DV-297/ticket.md) [DV-328](../tickets/DV-328/ticket.md) | [AG-329](../tests/agentic/AG-329.yaml) |
| [DV-330](../tickets/DV-330/ticket.md) | Assign any project agent to any stage | P1 | — | [DV-329](../tickets/DV-329/ticket.md) | [AG-330](../tests/agentic/AG-330.yaml) |
| [DV-331](../tickets/DV-331/ticket.md) | Consolidate source observations into functional requirements | P1 | — | [DV-322](../tickets/DV-322/ticket.md) [DV-326](../tickets/DV-326/ticket.md) | [AG-331](../tests/agentic/AG-331.yaml) |
| [DV-332](../tickets/DV-332/ticket.md) | Separate project setup and agent settings in Configuration | P1 | — | [DV-330](../tickets/DV-330/ticket.md) [DV-331](../tickets/DV-331/ticket.md) | [AG-332](../tests/agentic/AG-332.yaml) |
| [DV-333](../tickets/DV-333/ticket.md) | Provide editable project agent and stage instructions | P1 | — | [DV-329](../tickets/DV-329/ticket.md) [DV-330](../tickets/DV-330/ticket.md) [DV-332](../tickets/DV-332/ticket.md) | [AG-333](../tests/agentic/AG-333.yaml) |
| [DV-334](../tickets/DV-334/ticket.md) | Review and edit project analyst instructions in Project init | P1 | — | [DV-331](../tickets/DV-331/ticket.md) [DV-332](../tickets/DV-332/ticket.md) [DV-333](../tickets/DV-333/ticket.md) | [AG-334](../tests/agentic/AG-334.yaml) |
| [DV-219](../tickets/DV-219/ticket.md) | Approve epic decomposition once and pin child routes | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-215](../tickets/DV-215/ticket.md) [DV-209](../tickets/DV-209/ticket.md) | [AG-219](../tests/agentic/AG-219.yaml) |
| [DV-335](../tickets/DV-335/ticket.md) | Keep project analyst settings in Project init | P1 | — | [DV-332](../tickets/DV-332/ticket.md) [DV-334](../tickets/DV-334/ticket.md) | [AG-335](../tests/agentic/AG-335.yaml) |
| [DV-336](../tickets/DV-336/ticket.md) | Browse the discovery draft in Specs without adopting it | P1 | — | [DV-233](../tickets/DV-233/ticket.md) [DV-331](../tickets/DV-331/ticket.md) | [AG-336](../tests/agentic/AG-336.yaml) |
| [DV-337](../tickets/DV-337/ticket.md) | Edit the project analyst role and phase instructions | P1 | — | [DV-334](../tickets/DV-334/ticket.md) [DV-335](../tickets/DV-335/ticket.md) | [AG-337](../tests/agentic/AG-337.yaml) |
| [DV-338](../tickets/DV-338/ticket.md) | Keep saved analyst instructions visible on immediate reopen | P1 | — | [DV-337](../tickets/DV-337/ticket.md) | [AG-338](../tests/agentic/AG-338.yaml) |
| [DV-339](../tickets/DV-339/ticket.md) | Read reviewed project tests and code during consolidation | P1 | — | [DV-327](../tickets/DV-327/ticket.md) [DV-338](../tickets/DV-338/ticket.md) | [AG-339](../tests/agentic/AG-339.yaml) |
| [DV-340](../tickets/DV-340/ticket.md) | Read focused discovery documents per subproject | P1 | — | [DV-336](../tickets/DV-336/ticket.md) [DV-339](../tickets/DV-339/ticket.md) | [AG-340](../tests/agentic/AG-340.yaml) |
| [DV-341](../tickets/DV-341/ticket.md) | Let the analyst explore a reviewed local web app in a disposable browser | P1 | — | [DV-339](../tickets/DV-339/ticket.md) | [AG-341](../tests/agentic/AG-341.yaml) |
| [DV-342](../tickets/DV-342/ticket.md) | Give specification markers stable numbers and readable paths | P1 | — | [DV-340](../tickets/DV-340/ticket.md) [DV-341](../tickets/DV-341/ticket.md) [DV-327](../tickets/DV-327/ticket.md) | [AG-342](../tests/agentic/AG-342.yaml) |
| [DV-343](../tickets/DV-343/ticket.md) | Prepare named worktrees and share the project commit guide | P1 | — | [DV-342](../tickets/DV-342/ticket.md) | [AG-343](../tests/agentic/AG-343.yaml) |
| [DV-344](../tickets/DV-344/ticket.md) | Choose the agent sandbox during project setup | P1 | — | [DV-343](../tickets/DV-343/ticket.md) | [AG-344](../tests/agentic/AG-344.yaml) |
| [DV-345](../tickets/DV-345/ticket.md) | Build functional requirements from the project architecture | P1 | — | [DV-344](../tickets/DV-344/ticket.md) | [AG-345](../tests/agentic/AG-345.yaml) |
| [DV-346](../tickets/DV-346/ticket.md) | Recover a rejected architecture overview without restarting discovery | P1 | — | [DV-345](../tickets/DV-345/ticket.md) | [AG-346](../tests/agentic/AG-346.yaml) |
| [DV-347](../tickets/DV-347/ticket.md) | Isolate Linux project data and reset a local trial safely | P1 | — | [DV-346](../tickets/DV-346/ticket.md) | [AG-347](../tests/agentic/AG-347.yaml) |
| [DV-348](../tickets/DV-348/ticket.md) | Explore and review documentation with the project analyst | P1 | — | [DV-347](../tickets/DV-347/ticket.md) | [AG-348](../tests/agentic/AG-348.yaml) |
| [DV-349](../tickets/DV-349/ticket.md) | Run documentation commands from a sandboxed worktree | P1 | — | [DV-348](../tickets/DV-348/ticket.md) | [AG-349](../tests/agentic/AG-349.yaml) |
| [DV-350](../tickets/DV-350/ticket.md) | Restore Codex tool access for project analysis | P1 | — | [DV-349](../tickets/DV-349/ticket.md) | [AG-350](../tests/agentic/AG-350.yaml) |
| [DV-351](../tickets/DV-351/ticket.md) | Align the project analysis controls and show a distinct pause state | P1 | — | [DV-345](../tickets/DV-345/ticket.md) [DV-346](../tickets/DV-346/ticket.md) [DV-350](../tickets/DV-350/ticket.md) | [AG-351](../tests/agentic/AG-351.yaml) |
| [DV-352](../tickets/DV-352/ticket.md) | Verify analyst source citations against pinned Git files | P1 | — | [DV-350](../tickets/DV-350/ticket.md) [DV-351](../tickets/DV-351/ticket.md) | [AG-352](../tests/agentic/AG-352.yaml) |
| [DV-353](../tickets/DV-353/ticket.md) | Keep accepted groups when an analyst proposes an invalid name | P1 | — | [DV-352](../tickets/DV-352/ticket.md) | [AG-353](../tests/agentic/AG-353.yaml) |
| [DV-354](../tickets/DV-354/ticket.md) | Browse functional specifications and technical modules independently | P1 | — | [DV-353](../tickets/DV-353/ticket.md) | [AG-354](../tests/agentic/AG-354.yaml) |
| [DV-355](../tickets/DV-355/ticket.md) | Share documentation conventions and examples across agents | P1 | — | [DV-354](../tickets/DV-354/ticket.md) | [AG-355](../tests/agentic/AG-355.yaml) |
| [DV-356](../tickets/DV-356/ticket.md) | Open module summaries and detailed design together | P1 | — | [DV-355](../tickets/DV-355/ticket.md) | [AG-356](../tests/agentic/AG-356.yaml) |
| [DV-357](../tickets/DV-357/ticket.md) | Validate reviewed drafts unchanged and discuss targeted updates | P1 | — | [DV-356](../tickets/DV-356/ticket.md) | [AG-357](../tests/agentic/AG-357.yaml) |
| [DV-223](../tickets/DV-223/ticket.md) | Support the same runner contract in Claude Code | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-222](../tickets/DV-222/ticket.md) | [AG-223](../tests/agentic/AG-223.yaml) |
| [DV-220](../tickets/DV-220/ticket.md) | Launch a spec action from the documentation tree | P1 | [DV-029](../tickets/DV-029/ticket.md) | [DV-223](../tickets/DV-223/ticket.md) [DV-235](../tickets/DV-235/ticket.md) | [AG-220](../tests/agentic/AG-220.yaml) |
| [DV-229](../tickets/DV-229/ticket.md) | Bind a logical conversation to a worktree | P1 | [DV-035](../tickets/DV-035/ticket.md) | [DV-212](../tickets/DV-212/ticket.md) [DV-201](../tickets/DV-201/ticket.md) | [AG-229](../tests/agentic/AG-229.yaml) |
| [DV-230](../tickets/DV-230/ticket.md) | Retire stale workspace bindings | P1 | [DV-035](../tickets/DV-035/ticket.md) | [DV-229](../tickets/DV-229/ticket.md) [DV-213](../tickets/DV-213/ticket.md) | [AG-230](../tests/agentic/AG-230.yaml) |
| [DV-234](../tickets/DV-234/ticket.md) | Navigate from the system map to an interface | P1 | [DV-033](../tickets/DV-033/ticket.md) | [DV-233](../tickets/DV-233/ticket.md) | [AG-234](../tests/agentic/AG-234.yaml) |
| [DV-236](../tickets/DV-236/ticket.md) | Detect incomplete technical documentation | P1 | [DV-033](../tickets/DV-033/ticket.md) | [DV-234](../tickets/DV-234/ticket.md) [DV-235](../tickets/DV-235/ticket.md) | [AG-236](../tests/agentic/AG-236.yaml) |
| [DV-238](../tickets/DV-238/ticket.md) | Track squash and backport identities | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-237](../tickets/DV-237/ticket.md) | [AG-238](../tests/agentic/AG-238.yaml) |
| [DV-240](../tickets/DV-240/ticket.md) | Collect and inspect evidence outside Git | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-239](../tickets/DV-239/ticket.md) | [AG-240](../tests/agentic/AG-240.yaml) |
| [DV-241](../tickets/DV-241/ticket.md) | Expire artifacts without losing test history | P1 | [DV-031](../tickets/DV-031/ticket.md) | [DV-240](../tickets/DV-240/ticket.md) | [AG-241](../tests/agentic/AG-241.yaml) |
| [DV-243](../tickets/DV-243/ticket.md) | Track the source revision of a translation | P1 | [DV-027](../tickets/DV-027/ticket.md) | [DV-242](../tickets/DV-242/ticket.md) | [AG-243](../tests/agentic/AG-243.yaml) |
| [DV-244](../tickets/DV-244/ticket.md) | Configure paths and profiles by keyboard | P1 | [DV-107](../tickets/DV-107/ticket.md) | [DV-209](../tickets/DV-209/ticket.md) [DV-208](../tickets/DV-208/ticket.md) | [AG-244](../tests/agentic/AG-244.yaml) |
| [DV-245](../tickets/DV-245/ticket.md) | Assemble a bounded ticket context | P1 | [DV-030](../tickets/DV-030/ticket.md) | [DV-221](../tickets/DV-221/ticket.md) [DV-233](../tickets/DV-233/ticket.md) | [AG-245](../tests/agentic/AG-245.yaml) |
| [DV-248](../tickets/DV-248/ticket.md) | Reconcile linked code and knowledge PRs | P1 | [DV-101](../tickets/DV-101/ticket.md) | [DV-247](../tickets/DV-247/ticket.md) | [AG-248](../tests/agentic/AG-248.yaml) |
| [DV-214](../tickets/DV-214/ticket.md) | Measure the continuity policy on dotvibe itself | P1 | [DV-034](../tickets/DV-034/ticket.md) | [DV-213](../tickets/DV-213/ticket.md) [DV-239](../tickets/DV-239/ticket.md) [DV-248](../tickets/DV-248/ticket.md) | [AG-214](../tests/agentic/AG-214.yaml) |

## R2 · Team collaboration

[VER-002](../releases/VER-002.yaml) · 4 epics · 17 tasks · [AG-R2](../tests/agentic/AG-R2.yaml)

Let two people share one project on separate machines and hand off a ticket safely.

| Task | Work | Priority | Epic | Prerequisites | Primary case |
|---|---|---|---|---|---|
| [DV-004](../tickets/DV-004/ticket.md) | Define forms by ticket type | P1 | — | [DV-219](../tickets/DV-219/ticket.md) | [AG-004](../tests/agentic/AG-004.yaml) |
| [DV-001](../tickets/DV-001/ticket.md) | Triage incoming requests | P1 | — | [DV-004](../tickets/DV-004/ticket.md) | [AG-001](../tests/agentic/AG-001.yaml) |
| [DV-007](../tickets/DV-007/ticket.md) | Separate resolution from delivery | P1 | — | [DV-001](../tickets/DV-001/ticket.md) | [AG-007](../tests/agentic/AG-007.yaml) |
| [DV-251](../tickets/DV-251/ticket.md) | Resolve membership and role grants | P0 | [DV-005](../tickets/DV-005/ticket.md) | [DV-224](../tickets/DV-224/ticket.md) | [AG-251](../tests/agentic/AG-251.yaml) |
| [DV-252](../tickets/DV-252/ticket.md) | Enforce approval, delegation and revocation | P0 | [DV-005](../tickets/DV-005/ticket.md) | [DV-251](../tickets/DV-251/ticket.md) [DV-249](../tickets/DV-249/ticket.md) | [AG-252](../tests/agentic/AG-252.yaml) |
| [DV-008](../tickets/DV-008/ticket.md) | Find the right component reviewers | P1 | — | [DV-233](../tickets/DV-233/ticket.md) [DV-234](../tickets/DV-234/ticket.md) [DV-235](../tickets/DV-235/ticket.md) [DV-236](../tickets/DV-236/ticket.md) [DV-251](../tickets/DV-251/ticket.md) [DV-252](../tickets/DV-252/ticket.md) | [AG-008](../tests/agentic/AG-008.yaml) |
| [DV-108](../tickets/DV-108/ticket.md) | Review proposed changes to project settings | P1 | — | [DV-252](../tickets/DV-252/ticket.md) [DV-216](../tickets/DV-216/ticket.md) [DV-225](../tickets/DV-225/ticket.md) | [AG-108](../tests/agentic/AG-108.yaml) |
| [DV-253](../tickets/DV-253/ticket.md) | Join a second machine and synchronize records | P0 | [DV-100](../tickets/DV-100/ticket.md) | [DV-251](../tickets/DV-251/ticket.md) [DV-208](../tickets/DV-208/ticket.md) | [AG-253](../tests/agentic/AG-253.yaml) |
| [DV-254](../tickets/DV-254/ticket.md) | Transfer ownership without two active writers | P0 | [DV-100](../tickets/DV-100/ticket.md) | [DV-253](../tickets/DV-253/ticket.md) [DV-230](../tickets/DV-230/ticket.md) [DV-252](../tickets/DV-252/ticket.md) | [AG-254](../tests/agentic/AG-254.yaml) |
| [DV-255](../tickets/DV-255/ticket.md) | Expose remote evidence availability safely | P0 | [DV-100](../tickets/DV-100/ticket.md) | [DV-253](../tickets/DV-253/ticket.md) [DV-241](../tickets/DV-241/ticket.md) | [AG-255](../tests/agentic/AG-255.yaml) |
| [DV-009](../tickets/DV-009/ticket.md) | Limit work in progress | P1 | — | [DV-221](../tickets/DV-221/ticket.md) [DV-222](../tickets/DV-222/ticket.md) [DV-223](../tickets/DV-223/ticket.md) [DV-224](../tickets/DV-224/ticket.md) [DV-225](../tickets/DV-225/ticket.md) [DV-245](../tickets/DV-245/ticket.md) [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) | [AG-009](../tests/agentic/AG-009.yaml) |
| [DV-016](../tickets/DV-016/ticket.md) | Notify people about actionable changes | P1 | — | [DV-003](../tickets/DV-003/ticket.md) [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) | [AG-016](../tests/agentic/AG-016.yaml) |
| [DV-017](../tickets/DV-017/ticket.md) | Link GitHub Issues before implementation | P1 | — | [DV-206](../tickets/DV-206/ticket.md) [DV-207](../tickets/DV-207/ticket.md) [DV-208](../tickets/DV-208/ticket.md) [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) | [AG-017](../tests/agentic/AG-017.yaml) |
| [DV-256](../tickets/DV-256/ticket.md) | Find a local expert by component and skill | P1 | [DV-036](../tickets/DV-036/ticket.md) | [DV-254](../tickets/DV-254/ticket.md) | [AG-256](../tests/agentic/AG-256.yaml) |
| [DV-257](../tickets/DV-257/ticket.md) | Ask an isolated expert for a verifiable answer | P1 | [DV-036](../tickets/DV-036/ticket.md) | [DV-256](../tickets/DV-256/ticket.md) | [AG-257](../tests/agentic/AG-257.yaml) |
| [DV-258](../tickets/DV-258/ticket.md) | Save private and shared filters | P1 | [DV-006](../tickets/DV-006/ticket.md) | [DV-232](../tickets/DV-232/ticket.md) [DV-251](../tickets/DV-251/ticket.md) | [AG-258](../tests/agentic/AG-258.yaml) |
| [DV-259](../tickets/DV-259/ticket.md) | Preview bulk edits and preserve conflicting records | P1 | [DV-006](../tickets/DV-006/ticket.md) | [DV-258](../tickets/DV-258/ticket.md) [DV-253](../tickets/DV-253/ticket.md) | [AG-259](../tests/agentic/AG-259.yaml) |

## R3 · Release management

[VER-003](../releases/VER-003.yaml) · 5 epics · 22 tasks · [AG-R3](../tests/agentic/AG-R3.yaml)

Determine which revision can ship and explain what still blocks it.

| Task | Work | Priority | Epic | Prerequisites | Primary case |
|---|---|---|---|---|---|
| [DV-010](../tickets/DV-010/ticket.md) | Measure time in each stage | P2 | — | [DV-224](../tickets/DV-224/ticket.md) | [AG-010](../tests/agentic/AG-010.yaml) |
| [DV-012](../tickets/DV-012/ticket.md) | Plan capacity by resource | P2 | — | [DV-009](../tickets/DV-009/ticket.md) | [AG-012](../tests/agentic/AG-012.yaml) |
| [DV-020](../tickets/DV-020/ticket.md) | Track time and cost | P2 | — | [DV-010](../tickets/DV-010/ticket.md) | [AG-020](../tests/agentic/AG-020.yaml) |
| [DV-023](../tickets/DV-023/ticket.md) | Track risks and mitigation | P2 | — | [DV-012](../tickets/DV-012/ticket.md) | [AG-023](../tests/agentic/AG-023.yaml) |
| [DV-274](../tickets/DV-274/ticket.md) | Freeze a version commitment | P2 | [DV-011](../tickets/DV-011/ticket.md) | [DV-231](../tickets/DV-231/ticket.md) [DV-239](../tickets/DV-239/ticket.md) | [AG-274](../tests/agentic/AG-274.yaml) |
| [DV-275](../tickets/DV-275/ticket.md) | Compare planned and delivered scope | P2 | [DV-011](../tickets/DV-011/ticket.md) | [DV-274](../tickets/DV-274/ticket.md) | [AG-275](../tests/agentic/AG-275.yaml) |
| [DV-018](../tickets/DV-018/ticket.md) | Offer optional work cycles | P2 | — | [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) | [AG-018](../tests/agentic/AG-018.yaml) |
| [DV-019](../tickets/DV-019/ticket.md) | Show roadmap dependencies | P2 | — | [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) | [AG-019](../tests/agentic/AG-019.yaml) |
| [DV-021](../tickets/DV-021/ticket.md) | Review product outcomes | P2 | — | [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) | [AG-021](../tests/agentic/AG-021.yaml) |
| [DV-024](../tickets/DV-024/ticket.md) | Connect feedback to product decisions | P2 | — | [DV-001](../tickets/DV-001/ticket.md) [DV-021](../tickets/DV-021/ticket.md) | [AG-024](../tests/agentic/AG-024.yaml) |
| [DV-260](../tickets/DV-260/ticket.md) | Select tickets for dated and recurring events | P2 | [DV-102](../tickets/DV-102/ticket.md) | [DV-224](../tickets/DV-224/ticket.md) [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) | [AG-260](../tests/agentic/AG-260.yaml) |
| [DV-261](../tickets/DV-261/ticket.md) | Preview and confirm a manual event | P2 | [DV-102](../tickets/DV-102/ticket.md) | [DV-260](../tickets/DV-260/ticket.md) | [AG-261](../tests/agentic/AG-261.yaml) |
| [DV-262](../tickets/DV-262/ticket.md) | Recover a missed event across clock changes | P2 | [DV-102](../tickets/DV-102/ticket.md) | [DV-260](../tickets/DV-260/ticket.md) | [AG-262](../tests/agentic/AG-262.yaml) |
| [DV-263](../tickets/DV-263/ticket.md) | Deduplicate scheduled and manual delivery | P2 | [DV-102](../tickets/DV-102/ticket.md) | [DV-261](../tickets/DV-261/ticket.md) [DV-262](../tickets/DV-262/ticket.md) | [AG-263](../tests/agentic/AG-263.yaml) |
| [DV-272](../tickets/DV-272/ticket.md) | Freeze a test campaign and its configurations | P2 | [DV-013](../tickets/DV-013/ticket.md) | [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) [DV-239](../tickets/DV-239/ticket.md) | [AG-272](../tests/agentic/AG-272.yaml) |
| [DV-273](../tickets/DV-273/ticket.md) | Track configuration reruns and coverage | P2 | [DV-013](../tickets/DV-013/ticket.md) | [DV-272](../tickets/DV-272/ticket.md) | [AG-273](../tests/agentic/AG-273.yaml) |
| [DV-014](../tickets/DV-014/ticket.md) | Turn a failed test into a defect | P2 | — | [DV-272](../tickets/DV-272/ticket.md) [DV-273](../tickets/DV-273/ticket.md) | [AG-014](../tests/agentic/AG-014.yaml) |
| [DV-264](../tickets/DV-264/ticket.md) | Block release on missing or obsolete evidence | P2 | [DV-032](../tickets/DV-032/ticket.md) | [DV-263](../tickets/DV-263/ticket.md) [DV-272](../tickets/DV-272/ticket.md) [DV-273](../tickets/DV-273/ticket.md) [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) | [AG-264](../tests/agentic/AG-264.yaml) |
| [DV-265](../tickets/DV-265/ticket.md) | Freeze the delivered manifest and reconcile retries | P2 | [DV-032](../tickets/DV-032/ticket.md) | [DV-264](../tickets/DV-264/ticket.md) [DV-249](../tickets/DV-249/ticket.md) | [AG-265](../tests/agentic/AG-265.yaml) |
| [DV-015](../tickets/DV-015/ticket.md) | Export a release evidence package | P2 | — | [DV-274](../tickets/DV-274/ticket.md) [DV-275](../tickets/DV-275/ticket.md) [DV-272](../tickets/DV-272/ticket.md) [DV-273](../tickets/DV-273/ticket.md) [DV-264](../tickets/DV-264/ticket.md) [DV-265](../tickets/DV-265/ticket.md) | [AG-015](../tests/agentic/AG-015.yaml) |
| [DV-266](../tickets/DV-266/ticket.md) | Migrate knowledge and attach two repositories | P2 | [DV-022](../tickets/DV-022/ticket.md) | [DV-015](../tickets/DV-015/ticket.md) [DV-019](../tickets/DV-019/ticket.md) | [AG-266](../tests/agentic/AG-266.yaml) |
| [DV-267](../tickets/DV-267/ticket.md) | Compute readiness across multiple repositories | P2 | [DV-022](../tickets/DV-022/ticket.md) | [DV-266](../tickets/DV-266/ticket.md) | [AG-267](../tests/agentic/AG-267.yaml) |

## R4 · Future

[VER-004](../releases/VER-004.yaml) · 2 epics · 9 tasks · [AG-R4](../tests/agentic/AG-R4.yaml)

Investigate uncertain capabilities independently before scheduling implementation.

| Task | Work | Priority | Epic | Prerequisites | Primary case |
|---|---|---|---|---|---|
| [DV-037](../tickets/DV-037/ticket.md) | Capture reusable advice and propose new experts | P3 | — | [DV-256](../tickets/DV-256/ticket.md) [DV-257](../tickets/DV-257/ticket.md) | [AG-037](../tests/agentic/AG-037.yaml) |
| [DV-038](../tickets/DV-038/ticket.md) | Consult an expert on a different worker | P3 | — | [DV-256](../tickets/DV-256/ticket.md) [DV-257](../tickets/DV-257/ticket.md) [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) | [AG-038](../tests/agentic/AG-038.yaml) |
| [DV-103](../tickets/DV-103/ticket.md) | Evaluate live mobile and hosted viewing | P3 | — | [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) | [AG-103](../tests/agentic/AG-103.yaml) |
| [DV-105](../tickets/DV-105/ticket.md) | Evaluate automatic worker selection | P3 | — | [DV-253](../tickets/DV-253/ticket.md) [DV-254](../tickets/DV-254/ticket.md) [DV-255](../tickets/DV-255/ticket.md) [DV-012](../tickets/DV-012/ticket.md) | [AG-105](../tests/agentic/AG-105.yaml) |
| [DV-268](../tickets/DV-268/ticket.md) | Evaluate editable voice input | P3 | [DV-104](../tickets/DV-104/ticket.md) | [DV-228](../tickets/DV-228/ticket.md) | [AG-268](../tests/agentic/AG-268.yaml) |
| [DV-269](../tickets/DV-269/ticket.md) | Evaluate structured runner requests | P3 | [DV-104](../tickets/DV-104/ticket.md) | [DV-228](../tickets/DV-228/ticket.md) | [AG-269](../tests/agentic/AG-269.yaml) |
| [DV-270](../tickets/DV-270/ticket.md) | Evaluate brownfield documentation drafts | P3 | [DV-106](../tickets/DV-106/ticket.md) | [DV-235](../tickets/DV-235/ticket.md) | [AG-270](../tests/agentic/AG-270.yaml) |
| [DV-271](../tickets/DV-271/ticket.md) | Measure false positives in spec drift reports | P3 | [DV-106](../tickets/DV-106/ticket.md) | [DV-270](../tickets/DV-270/ticket.md) [DV-239](../tickets/DV-239/ticket.md) | [AG-271](../tests/agentic/AG-271.yaml) |
| [DV-358](../tickets/DV-358/ticket.md) | Explore Specs and Technical with a floating documentation assistant | P3 | — | [DV-357](../tickets/DV-357/ticket.md) | [AG-358](../tests/agentic/AG-358.yaml) |
