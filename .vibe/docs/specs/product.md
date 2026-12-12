---
id: SPEC-DV-001
parent: null
title: dotvibe
revision: 5
locale: en-US
status: draft
---

# dotvibe product requirements

Design 0.7 · December 12, 2026 · Draft

## 1. Product and release goals

A dotvibe project connects a versioned knowledge base to a code repository, tickets, workflows, releases, and workers. A spec describes expected behavior. A ticket proposes a change or asks a question. People and agents document decisions, implement changes, and attach evidence to the exact revisions they tested. People retain control of human review.

Start with one code repository. Keep the project readable in Git and let teams adopt one workflow at a time. Run tools and agent processes locally. The configured provider may run model inference remotely. Each worker can use the tools installed on its machine. Collaboration through Git and GitHub requires no hosted dotvibe service.

Developers, product owners, and reviewers may share responsibilities as repository rules permit. Spec, development, and test agents each receive a limited assignment. Workers and CI systems execute the corresponding jobs. These responsibilities describe the work. R1 uses a local identity. R2 adds project membership, roles and permission checks across workers.

| Product release | Goal | How the dotvibe team will use it |
|---|---|---|
| R1 | Foundations | Take one idea from a live conversation or an isolated prototype to a tested, human-reviewed change. |
| R2 | Team collaboration | Let two people share one project on separate machines and hand off a ticket safely. |
| R3 | Release management | Determine which revision can ship and explain what still blocks it. |
| R4 | Future | Investigate uncertain capabilities independently before scheduling implementation. |

The team will [use dotvibe to develop dotvibe](self-hosting.md). Design revisions describe this documentation. Product releases track outcomes and deliverables. US English is the source language for the product and its documentation. The [localization plan](localization.md) covers future translations.

## 2. Functional requirements

The [four-part plan](../../planning/roadmap.md) controls release scope. The original scope labels remain for reference. **M** marks the initial MVP target. **E** marks an extension. Release plans determine sequencing. A requirement needs evidence before it counts as delivered.

| ID | Scope | Observable behavior |
|---|---|---|
| DV-INIT-01 | M | `dotvibe init` detects the repository, remote, default branch, operating system, and required tools. It previews a plan before changing anything. |
| DV-INIT-02 | M | The setup wizard offers to install missing tools with explicit consent and explains how to connect to providers. Features with all dependencies available remain usable. |
| DV-INIT-03 | M | Rerunning setup preserves existing files. `doctor` checks dependencies, permissions, paths, GitHub access, models, and runners. |
| DV-INIT-04 | M | `join` connects a worker to an existing project and reuses shared project data. |
| DV-INIT-05 | E | Import existing documentation or analyze the code to draft an initial set. A human must approve the result. |
| DV-STORE-01 | M | Offer Embedded, External Git, and External Local storage with the same ticket views. |
| DV-STORE-02 | M | External setup leaves the code repository unchanged. Configure knowledge paths explicitly. Submodules are optional. |
| DV-STORE-03 | M | People can read and use the project independently through Markdown, YAML, Git, and artifact references. |
| DV-STORE-04 | E | Migrate between modes while retaining ticket IDs. Support multiple source repositories. |
| DV-SDD-01 | M | Maintain `.vibe/docs/specs`, `.vibe/docs/arch`, and `.vibe/docs/detailed_design`. Link requirements to tests and tickets. |
| DV-SDD-02 | M | Maintain `.vibe/tests/unit`, `.vibe/tests/agentic`, and `.vibe/tests/manual`. Allow links to native tests and CI scripts in place. |
| DV-SDD-03 | M | Each agent receives paths to the docs, tests, project instructions, role instructions, ticket editing instructions, and current ticket. |
| DV-SDD-04 | M | Preserve a reviewable diff for every change to an approved requirement. Update the baseline documentation at release time. |
| DV-SDD-05 | E | Analyze semantic coverage, assess change impact, and detect drift between code and specs. Show findings and uncertainty. |
| DV-TKT-01 | M | **+ Task** creates a stable ticket ID with a title, description, type, priority, target branch and remote, and workflow. An assignee and target version are optional. |
| DV-TKT-02 | M | Preserve a ticket conversation with a timestamp and author for every human or agent message, question, answer, decision, and stage result. |
| DV-TKT-03 | M | Add, preview, or open text, documents, images, and videos. Attach each file to a message or test result. |
| DV-TKT-04 | M | Create a dedicated branch and worktree on demand. In the standard workflow, open a draft pull request (PR) once a meaningful diff exists. A manual prototype starts without an agent or automatic PR. Retries reuse existing resources. |
| DV-TKT-05 | M | Sort and filter the board, order version groups and tickets manually, and allow **Immediate** above P0. Keep each ticket’s normal priority and place. Respect all gates and active runs. **My tickets** filters by assignment. |
| DV-TKT-06 | M | Check the explicit remote destination before creating a branch, opening a PR, or merging. Reconcile and revalidate any target change after work begins. |
| DV-TKT-07 | M | Pause a ticket on a blocking question and allow work to resume after a human answer. Keep the conversation across provider sessions. |
| DV-FLOW-01 | M | Define stages, transitions, modes, runners, models, capabilities, and exit criteria in project YAML. |
| DV-FLOW-02 | M | Support manual (human), assisted (human and agent), autonomous (agent), action (script or CI), gate (approval), and event (waiting for a trigger) modes. |
| DV-FLOW-03 | M | An agent can propose a transition or request intervention. The engine checks conditions before applying the transition. |
| DV-FLOW-04 | M | Edit the workflow visually. An external agent or text editor can propose the same change through the same validation process. |
| DV-FLOW-05 | M | Handle success, failure, blocking, rejection, resumption, and bounded correction loops. Moving a stage on the canvas preserves transition rules. |
| DV-FLOW-06 | M | Pin the workflow revision on active tickets. Require explicit migration if a new revision changes or removes an active stage. |
| DV-AGT-01 | M | Run locally installed Codex CLI and Claude Code. Offer the provider and model settings each runner supports. |
| DV-AGT-02 | M | Launch agents headlessly, stream events and results, cancel runs, and support resumption where available. |
| DV-AGT-03 | M | Open a native interactive session on a project or ticket. Agents use dotvibe CLI commands and instructions to read state and perform authorized changes. |
| DV-AGT-04 | M | Allow manual takeover through an interactive agent after pausing or stopping automation and obtaining exclusive access to the workspace. |
| DV-AGT-05 | M | Ask a configuration agent to analyze and improve the workflow, AGENTS.md files, or project settings. Preview a diff before applying changes. |
| DV-AGT-06 | E | Embed two-way conversations with structured approval requests when the runner supports them. Add optional MCP support after the CLI. |
| DV-AGT-07 | E | Allow dictation in message fields through a runner-independent adapter. Let the user edit the transcript before sending. |
| DV-WRK-01 | M | Each machine has a daemon and local settings for a stable worker ID, detected or declared capabilities, paths, available models, and session limits. |
| DV-WRK-02 | M | Start a stage only on an eligible, authorized, selected worker. Explain any wait. |
| DV-WRK-03 | M | Workers collaborate through Git and GitHub. Use the authoritative linked GitHub assignment when available, otherwise a stable local identity. Machine selection is separate. Distributed automatic claiming requires a validated coordination mechanism. |
| DV-WRK-04 | M | Lock local execution operations. In the initial collaborative workflow, explicitly select a worker for each ticket or stage. Concurrent clients on separate machines can still race. |
| DV-WRK-05 | E | Acquire tickets under distributed locks, schedule by capability, and synchronize presence and live events. |
| DV-GH-01 | M | Link each PR and its remote base to a ticket. Synchronize assignments, reviews, commits, checks, statuses, and delivery state through GitHub. |
| DV-GH-02 | M | Record the revisions a human approved. Invalidate affected approvals after changes. Enforce GitHub branch protections. |
| DV-GH-03 | M | In External Git mode, link the knowledge and code PRs by ID. Report partial merges and support recovery without redeployment or data loss. |
| DV-GH-04 | M | Publish durable ticket updates at stage boundaries. Keep token streams out of Git. Show the last sync time and conflicts. |
| DV-GH-05 | E | Offer a mobile or hosted viewer of published GitHub state. An optional relay can carry live updates and authorized remote actions. |
| DV-UI-01 | M | Offer a local browser-based Kanban board on Windows, macOS, and Linux. |
| DV-UI-02 | M | Edit workflows, repositories, paths, AGENTS.md definitions, and worker settings. Run Doctor and inspect specs, architecture, tests, and diffs. |
| DV-UI-03 | M | View local sessions, status, logs, and questions. Stop, restart, or take over work. |

## 3. Default workflow

A ticket enters the backlog. Its type determines the default workflow. A standard code change follows these steps before the ticket reaches Done.

| Stage | Expected result |
|---|---|
| Spec | Clarify requirements and acceptance criteria. Keep implementation changes outside the agent’s scope unless authorized. |
| Design, when needed | Document architecture decisions and technical impact. |
| Development | Implement the change and update relevant documentation. |
| Test | Run the tests and retain evidence tied to the tested revisions. An agent’s statement alone cannot establish a passing result. |
| Human review | Record an authorized person’s decision on the reviewed revisions. Agents cannot issue human approvals. |
| Merge | Verify PR status, branch protections, and authorization before merging. |
| Deploy | Run CI/CD or a controlled action, record deployment evidence, and make retries safe. |

A failed test can return to Development. Human review can return to Development or Spec. Teams can add, remove, or customize steps before publishing a workflow revision. Build and test actions can run without AI.

A [manual prototype](prototyping.md) starts from a question. A developer works in an isolated folder and can draft a spec, abandon the experiment, or prepare selected changes for integration. Code still passes the required checks. Abandoning an experiment keeps its history.

## 4. Nonfunctional requirements

| ID | Requirement |
|---|---|
| DV-NFR-01 | The local viewer and CLI work offline on local data and require no proprietary backend. Mark remote state stale when GitHub is unavailable. Confirm remote claims and merges before reporting success. |
| DV-NFR-02 | Isolate work in worktrees and enforce actual access restrictions. Exclude secrets from shared files, logged prompts, and published artifacts by default. |
| DV-NFR-03 | The daemon listens on loopback by default. Remote access requires explicit setup, authentication, authorization, and encryption. |
| DV-NFR-04 | Treat incoming workflow changes, scripts, and external instructions as untrusted until reviewed and authorized. Invoke runners and tools without interpolating user data into shell commands. |
| DV-NFR-05 | Audit transitions with actor, run, date, workflow version, revisions, and evidence. Support recovery and avoid forced Git overwrites by default. |
| DV-NFR-06 | Check file types, sizes, and hashes. Preview attachments safely and require explicit action before downloading active content. Never execute it automatically. |
| DV-NFR-07 | Support keyboard and mouse interaction, provide alternatives to drag and drop, and explain waits and errors. |

## 5. Open decisions

The first interactive integration opens the runner’s native terminal from the viewer. Embedded sessions, a relay, mobile access, automatic scheduling across machines, advanced multi-repository support, migrations, dictation, and semantic coverage analysis remain extensions. External Git and recovery after partial merges need focused trials. See [architecture decisions](../arch/decisions.md).

## 6. Related specifications

Start with a planned release, follow its tickets and dependencies to the requirements and contracts, then inspect the integrated revisions and test evidence. The index also supports the reverse path from a commit or test.

| Specification | Scope |
|---|---|
| [Planning](planning.md) | Spec actions, types, epics, prerequisites, and worktrees |
| [Backlog](backlog.md) | Manual order, Unscheduled work, Immediate priority, and My tickets |
| [Manual prototyping](prototyping.md) | Experiments, proposed specs, abandonment, and integration |
| [Versions](versions.md) | Targets, scope, candidates, and shipped contents |
| [Events](events.md) | Dates, recurrence, manual triggers, and recovery |
| [Documentation](documentation.md) | Spec hierarchy, reading, and links to product aspects |
| [Traceability](traceability.md) | Multiple specs and tickets per commit, test results by revision |
| [Architecture viewer](architecture-view.md) | Nested components, contracts, checks, and descriptions |
| [Artifacts](artifacts.md) | Evidence for failed tests and reviews, storage outside Git, expiration, and cleanup |
| [Viewer](viewer.md) | Screens and user journeys |
| [Localization](localization.md) | US English source content and translation support |
| [Developing dotvibe with dotvibe](self-hosting.md) | Use of the project’s own tools across releases |
| [Agent profiles](agent-profiles.md) | Optional assignment and reuse across workflow stages |
| [Agent context](context.md) | Session continuity, independent review and recovery |
| [Release scope](roadmap.md) | Three planned releases and a fourth exploratory group |

See [worktree context identity](worktree-context.md) and [expert consultations](experts.md). A shared component signals expertise. Only a verified session binding permits resumption.
