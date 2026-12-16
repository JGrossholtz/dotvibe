# dotvibe design decisions and open questions

Design 0.4 · December 12, 2026

## Product direction

- Use the working name **dotvibe** and a `.vibe/` knowledge root. Keep specs, architecture, detailed design and unit, agentic and manual tests together throughout development.
- Support Embedded, External Git and External Local storage without a mandatory submodule.
- Run a daemon per machine. Select a provider and model per runner. Offer headless execution and native interactive assistance.
- Use Git and optional GitHub collaboration for shared records. Add live cross-machine views later. Keep local development independent of a hosted hub.
- Give tickets a discussion, priority, remote target, attachments and optional release. Provide a visual workflow editor inspired by Kangentic, plus agent-assisted configuration.
- Treat each agreed objective level as a planned release. Use dotvibe's own project records to develop it. Keep release order independent of normal ticket priorities P0–P3 and the Immediate queue.
- Let a manual prototype generate a spec proposal, integrated changes or both. Preserve the decision even when the experiment ends without code.
- Ship US English first. Keep stable keys and revision links for future translations.
- Deliver user, team, role and permission administration in R2. Use local identity references and linked GitHub assignment for personal views.

## Architecture proposals pending validation

| ID | Topic | Proposal | What to verify |
|---|---|---|---|
| ADR-01 | Tickets | Keep a stable ID and `ticket.md`. Store stage in front matter and messages in separate files. | Git conflicts, reading across branches and aggregation after merge |
| ADR-02 | Coordination | Separate the human assignee from explicit worker selection and a local lock. Defer distributed automatic claims. | Two machines, handoff and partition. Compare atomic Git ref updates and Actions. |
| ADR-03 | External merges | Link two PRs and approve both commit IDs. Hold deployment during `merge_pending`. | Branch protection, failure of the second PR and preexisting deployment automation |
| [ADR-04](adr-04-codex.md) | Runners | Evaluate a supervised Codex CLI App Server process for headless turns. Keep native takeover separate. | Linux, macOS, Windows, JSONL, context roots, cancel, resume and enforceable restrictions |
| ADR-05 | Dictation | Keep dictation independent of the runner. Consider the OS keyboard or an explicit speech-to-text adapter. | Available APIs, cost, microphone access, privacy and English/French quality |
| [ADR-06](adr-06-artifacts.md) | Artifacts | Store temporary files outside Git. Keep a minimal manifest, retention policy per purpose and purge job. | Durations, quotas and time-limited access from another worker |
| [ADR-07](adr-07-runtime.md) | Runtime | Evaluate TypeScript, Node.js, React, local SQLite and normalized events. | Cross-platform packaging, npm compatibility and graph UI options |
| [ADR-08](adr-08-github.md) | GitHub authentication | Verify the Git destination and use `gh` for explicitly authorized drafts. Consider a GitHub App for checks and bot attribution. | App vs. OAuth, scopes, author and reviewer separation, repository and organization rules |
| [ADR-09](adr-09-workflow.md) | Workflow revisions | Review the diff from the visual editor or a prompt, then publish an immutable snapshot. | Stage removal, active ticket migration and script safety |
| ADR-10 | Targets | Explicitly map code branches to knowledge branches in External Git. | Maintenance releases, retargeting and divergent bases |
| ADR-11 | Native context | Pass the dotvibe CLI and allowed paths. Keep external source repositories free of mandatory `CLAUDE.md` or `AGENTS.md` files. | Instruction discovery, access to both roots and unchanged source setup |
| ADR-12 | Name | Use `dotvibe` as the working name and CLI, with a possible `vibe` alias. | Check npm, domains, trademarks and the existing similarly named GitHub project before publication. |
| [ADR-13](adr-13-backlog.md) | Backlog | Share version order, per-ticket rank and an ordered Immediate list. Keep filters local. | Stale moves, concurrent edits, rank restoration, missing identity and blocked urgent work |
| [ADR-14](adr-14-prototype.md) | Manual prototypes | Use one ticket and a dedicated worktree. Separate abandoning, cleanup, spec proposals and integration. | Unsaved files, resumed work, changed target, revalidation and retained trace links |
| [ADR-15](adr-15-localization.md) | Localization | Use `en-US` as source, keyed UI strings and translated documents linked to source revisions. | Missing keys, stale translations, locale formatting and stable IDs across languages |
| [ADR-16](adr-16-continuity.md) | Agent continuity | Keep one compatible session for implementation and fixes. Start independent review in a separate context. | Exercise [session selection](../detailed_design/session-policy.md) on real changes and compare rework, findings and cost. |
| ADR-17 | Reusable agent profiles | Select zero or one named profile per stage. Group compatible implementation and fix sessions independently. | Exercise manual design, different profiles, shared profiles with separate sessions and version migration. |
| [ADR-18](adr-18-local-actions.md) | Local actions | Bind a local grant to reviewed worktree inputs, a selected worker and an isolated process. | Changed inputs, restart, redaction, Linux namespaces and equivalent platform adapters. |
| [ADR-19](adr-19-trace.md) | Commit links | Index local history by repository and full object ID. Separate explicit edges from suggestions. | Duplicate trailers, shared IDs, stale objects and concurrent reads |
| [ADR-20](adr-20-evidence.md) | Test results | Compare each run with the candidate and preserve the original procedure and evidence metadata. | Input drift, missing evidence, mixed releases, approvals and unique coverage counts |
| [ADR-21](adr-21-transitions.md) | Stage changes | Check the pinned visit and local receipts before committing an attributed outcome and a recoverable ticket edit. | Duplicate completions, stale inputs, actor boundaries, retries, interventions and interrupted export |
| [ADR-22](adr-22-integration.md) | Local integration | Separate the review, decision and exact fast-forward. Recover the original receipt from the journal and the Git operation. | Stale checks, busy branches, interrupted writes, competing updates and human confirmation |
| [ADR-23](adr-23-specifications.md) | Specification reader | Resolve stable IDs within the selected knowledge tree and compare revisions by requirement. | Reused paths, cycles, revision ambiguity, separate Git storage and untrusted Markdown |
| [ADR-24](adr-24-documentation.md) | Documentation changes | Store the reviewed base, draft, impact, links and decision on the ticket. Check competing proposals before review. | Restart, drift, direct and inherited links, unverified records and overlapping requirements |
| [ADR-25](adr-25-takeover.md) | Interactive takeover | Hold the checkout through process exit and review. Restrict the terminal to the reviewed ticket and note commands. | Competing launches, stale grants, native model selection, recovery and explicit return |
| [ADR-26](adr-26-editor.md) | Workflow editor | Edit one shared draft and rehearse a route locally. Check execution exits separately before publication. | Bounded visits, removal, keyboard focus, graph import, active tickets and unchanged execution count |
| [ADR-27](adr-27-spec-viewer.md) | Spec discussion | Let a local owner authorize a Spec visit. Keep the generic owner API private. | Scope, expiry, input drift, duplicate confirmation and an authorized provider turn |
| [ADR-28](adr-28-print-workflow.md) | Fixed print workflow | Use a separate project, explicit owner tab, pinned route and role-specific local agents. | Reviewed commits, focused checks, independent findings, global results and local delivery |
| [ADR-29](adr-29-workflow-agents.md) | Codex sample workflow | Authorize a fixed set of roles on one isolated ticket. | Model identity, role isolation, handoffs, scoped files and independent checks |
| [ADR-30](adr-30-discussion-access.md) | Discussion access | Continue on matching replies without a numeric allowance. | Duplicate confirmation, restart, legacy access, interruption and explicit review |
| [ADR-31](adr-31-functional-validation.md) | Human validation | Demonstrate a tested change with its developer before a separate decision to merge. | Actual output, same context, trial, evidence lifetime and revision-bound approval |
| [ADR-32](adr-32-deployment-plan.md) | Deployment scripts | Review the project plan before running isolated scripts and a local delivery. | Changed inputs, ordered outcomes, interruption and destination verification |
| [ADR-37](adr-37-agent-workspaces.md) | Agent workspaces | Configure full checkout access and discover requirements from the architecture. | Onboarding, named worktrees, private commands and draft hierarchy |
| [ADR-38](adr-38-linux-storage.md) | Linux worker storage | Resolve project-specific XDG directories from Git. | Configuration, durable data, temporary files and recovery |
| [ADR-39](adr-39-documentation-review.md) | Documentation review | Let the analyst check a private draft and the owner validate its commit. | Discovery, document queries and owner review |

## Runner and voice references

These design inputs need verification against the installed versions before implementation.

- Codex [non-interactive mode](https://developers.openai.com/codex/noninteractive) covers script execution, sandboxing and structured output. [Codex App Server](https://learn.chatgpt.com/docs/app-server) describes threads, turns, events and JSON-RPC approval requests.
- Claude Code [programmatic usage](https://code.claude.com/docs/en/headless) covers `claude -p`, streaming JSON and TypeScript/Python integration. Test authentication and access in the actual environment.
- Do not depend on a private desktop dictation interface. [Codex issue 46698](https://github.com/openai/codex/issues/46698) distinguishes dictation from live conversation. The earlier review recorded a TUI dictation request closed as unplanned on September 20, 2026. Recheck support before choosing an adapter. Confirm speech API billing separately.
- [Claude Code voice dictation](https://code.claude.com/docs/en/voice-dictation) concerns interactive use with a Claude.ai account, a local microphone and remote transcription. Evaluate viewer input separately.
- Git references include [worktrees](https://git-scm.com/docs/git-worktree) and [push](https://git-scm.com/docs/git-push). GitHub references cover [assignment](https://docs.github.com/en/rest/issues/assignees), [checks](https://docs.github.com/en/rest/guides/using-the-rest-api-to-interact-with-checks), [API practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api) and [self-hosted runners](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/use-in-a-workflow).
- [yangyifan18/dotvibe](https://github.com/yangyifan18/dotvibe) is a naming reference from the earlier review. Trademark clearance remains open.

## Validation experiments

These historical experiment IDs are independent of release and priority codes.

| ID | Experiment |
|---|---|
| P1 | Launch both CLIs with local accounts. Capture events, cancel, resume and answer a question. Open a native session with two allowed roots. Verify rejection of writes outside them. |
| P2 | Create a test ticket in every storage mode. Use a non-default target, worktrees, draft PRs and crash recovery. Check for duplicate resources and verify that external setup leaves the source diff clean. |
| P3 | Reproduce conflicts and transfers between two machines without forced pushes. Document limits before enabling automatic scheduling. |
| P4 | Round-trip YAML and the visual graph without losing transitions. Check the diff, immutable revision and migration. Exercise the same commands from Claude Code and Codex. |
| P5 | Attach an image, a document and a video. Check shared access, quota, integrity and safe preview. |
| P6 | Run the [comparison scenario](../specs/competitive-matrix.md) to identify reusable components. Review cost and licensing. |
| P7 | Use dotvibe's own backlog for a prototype. Record a finding, propose a spec, abandon the code and reopen the same ticket. Then integrate a reviewed change and inspect trace evidence. |

## Other design choices

Each spec and component has one primary parent. Cross-links express overlap without duplicating text. Each ticket has one current target. Delivery to two maintenance branches produces two manifests. Concurrent planned targets remain an open question.

An occurrence normally represents a scheduled time. Counting business signals is a possible extension. Start with one designated clock worker. Validate safe claims, failover and external reconciliation before allowing multiple active clocks.

dotvibe owns IDs, links, rendering and structural checks. Agents propose changes. Existing tools own API formats, builds and test execution.
