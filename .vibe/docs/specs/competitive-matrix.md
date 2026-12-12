# dotvibe competitive comparison

Historical appendix · December 11, 2026 · Documentation review only

This translation preserves the original review. The team did not install or benchmark the products or recheck their current features for this edition.

## How to read the tables

**C** denotes a design target for dotvibe. **F** denotes future scope. **✓** indicates support described in the material reviewed. **P** indicates partial support or a different approach. **?** means the review could not confirm support. These selected capabilities carry different weights, so a checkmark count would be misleading. Kangentic is the project referred to as “kagentic” in early discussions. References S1 through S14 appear below.

## 1. Agent orchestration tools

| Capability | dotvibe | Kangentic S1 | Kandev S2 | Routa S3 | Agetor S4 | Spaces S5 | FSPEC S6 | Vibe Kanban S7 | Kaiban S8 |
|---|---|---|---|---|---|---|---|---|---|
| Kanban and progress | C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ TUI | ✓ | ✓ |
| Existing local CLI agents | C | ✓ | ✓ | P adapters | ✓ | P Pi SDK | P harness/external | ✓ | P LLM API |
| Claude Code and Codex | C | ✓ | ✓ | ✓ | ✓ | P models through Pi | P external agents | ✓ | ? |
| Different agent per stage | C | ✓ | ✓ | ✓ | ✓ | ✓ | P roles | ? | P prompt per role |
| Model and provider per stage | C | ✓ | ✓ | ? | P profile | ✓ | P configuration | ? | ? |
| Automatic transitions and gates | C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ? | ✓ |
| Visual workflow editor | C | ✓ columns | ✓ stages | P columns | ✓ graph | ? | P TUI | ? | P columns |
| Conditional return for corrections | C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ? | ✓ |
| Human intervention and prompts | C | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Agent control of the board | C CLI | ✓ MCP | ✓ MCP/actions | ✓ | P CLI | ✓ assistant | ✓ CLI | P tools | ? |
| Persistent ticket discussion | C Markdown | ✓ transcripts | ✓ sessions/docs | ✓ sessions | ✓ transcript | ✓ history | P sessions | ✓ sessions | ✓ reports/logs |
| Ticket attachments | C | ✓ files/images | ? | P artifacts | ? | ✓ artifacts | ✓ attachments | ? | P links/reports |
| Worktrees and PRs | C | ✓ | ✓ | ✓ worktrees | ✓ | ✓ | P worktrees | ✓ | P branches/PRs |
| Shared workflow in Git | C native | ✓ kangentic.json | ✓ YAML sync | P YAML prompts | ? | P YAML templates | P configuration | ? | ? |
| Durable spec and test records | C | P imports/history | P task docs | P workspace specs | ? | ✓ specs/governance | ✓ requirements/Gherkin | ? | P reports |
| Requirements, tests, and code traceability | C links, F audit | ? | ? | P evidence | ? | P plans/QA | ✓ mapping | ? | ? |
| Separate knowledge repository | C | ? | P external workflows | ? | ? | ✓ governing workspace | ? | ? | ? |
| Embedded, External Git, and External Local storage | C | ? | ? | ? | ? | P external governance | ? | ? | ? |
| Git or GitHub collaboration without a dedicated backend | C | P configuration/imports | P GitHub/server | ? | ? | P Git and Postgres | P Git and daemon | P shared server | P integrations |
| Multiple workers and capabilities | C manual, F automatic | ? | ✓ remote executors | ? | ? | P server workers | P remote daemon | P shared server | ? |
| Real-time remote or mobile access | F | ✓ phone | ✓ remote access | P web/desktop | ? | P hosted web | P Telegram | P server | ? |
| Built-in viewer dictation | F | ? | ? | ? | ? | ? | ? | ? | ? |

## 2. Spec-driven development and complementary tools

| Capability | dotvibe | OpenSpec S9 | Spec Kit S10 | Kiro S11 | Backlog.md S12 | SpecD S13 | Stagecraft S14 |
|---|---|---|---|---|---|---|---|
| Durable file-based specs | C | ✓ | ✓ | ✓ | P docs | ✓ | ✓ |
| Specs, design, and tasks | C | ✓ | ✓ | ✓ | P tasks/docs | ✓ | ✓ |
| Requirements verification and drift detection | C links, F audit | P specs/deltas | ✓ convergence/analysis | ✓ correctness | P criteria | ✓ graph/verification | ✓ drift/gates |
| Versioned external knowledge | C | ✓ Stores beta | ? | ? | P local folder | ✓ multiple workspaces | ? |
| External agents | C | ✓ | ✓ | P Kiro | ✓ | ✓ plugins | ✓ CLI hosts |
| CLI for agents | C | ✓ | ✓ | ✓ Kiro CLI | ✓ | ✓ | ✓ |
| Dedicated Kanban | C | P dashboard | ? | ? | ✓ | ? | P dashboard |
| Multiple roles or runners | C | P process | P automatable processes | P parallel tasks | P CLI/MCP | P hooks/skills | ✓ 18 stages |
| Human and technical gates | C | P iterative | P checklists/convergence | ✓ review | P definition of done | ✓ | ✓ |
| Configurable workflow | C | ✓ schemas | ✓ workflows | P variants | P statuses | ✓ schemas/hooks | ✓ pipeline/roles |
| Git Markdown as the authoritative ticket record | C | P change files | P task files | P task files | ✓ Markdown | P artifacts | P artifacts/gates |
| Local multi-worker execution without a central server | C manual, F automatic | ? | ? | ? | P local task management | ? | ? |

## 3. What to evaluate first

| Project | Reason to evaluate | Open question |
|---|---|---|
| **Kangentic** | Column management, native sessions, per-stage models and permissions, automations, priority, files, MCP, and shareable JSON configuration. | Can the team reconstruct the full board from Git with specs, tests, docs, and conversations as authoritative records? |
| **Kandev** | Configurable workflows, local, Docker, SSH, and Kubernetes execution, multi-repository tasks, and YAML sync from Git. | Can Git hold all SDD records and coordinate independent daemons without a shared server? |
| **FSPEC** | Kanban, Gherkin criteria, gates, coverage links, agents, a daemon, and remote interaction. | Does the graphical interface support all three knowledge storage modes and coordination primarily through GitHub? |
| **Spaces** | End-to-end workflow from specs through delivery, approvals, artifacts, a governing repository, multiple repositories, and workers. | Can teams use installed CLIs without shared services, Postgres, or the Pi runtime? Verify the personal, noncommercial license described at the time before reuse. |
| **Agetor** | Editable pipeline graph, CLI and daemon, interactive prompts and resumption, and one worktree per card. | Can it maintain durable SDD records in Git, use external storage, and coordinate through GitHub? |
| **Routa** | Role contracts per column, evidence, and a multi-agent workspace. | Which storage model is authoritative? Can teams share state without a server? |
| **OpenSpec / SpecD** | Independent spec repositories, schemas, context, and validation. The review found OpenSpec Stores in beta and multiple workspaces and impact analysis in SpecD. | Could either supply or replace the SDD engine while the team retains a separate orchestration viewer? |
| **Backlog.md** | Markdown, CLI, MCP, UI, acceptance criteria, and support for human and agent workflows. | Can runners execute a configured workflow across the entire development cycle? |
| **Stagecraft** | Specialized pipeline and gate contracts on disk. | How configurable are the board, tickets, and discussions? |
| **Vibe Kanban / Kaiban / Kiro / Spec Kit** | Study worktree review, agents per column, spec editing, and SDD methods respectively. | Which specific capabilities can a hands-on test confirm? |

## 4. Hypothesis to test

The potential advantage lies in combining durable, portable SDD records, three storage modes, local execution of installed agents, versioned ticket conversations, graphical and prompt-based configuration, and GitHub collaboration without a required dotvibe server. Several tools already cover substantial portions of that combination. OpenSpec, SpecD, and Spaces also illustrate external knowledge storage.

Run the same scenario in each product before claiming an advantage. Start with an existing repository and leave its layout unchanged. Create a priority ticket targeting `release/2.1`, attach a screenshot, approve the spec, ask Codex to implement it, and ask Claude to test it. Introduce a blocking question, take over manually, transfer to a second worker, and request human review. Exercise two PRs for external Git knowledge. Add a stage through the UI and again by prompt. After uninstalling, inspect the records that remain in Git.

## Primary sources from the original review


- S1 — [Kangentic](https://github.com/Kangentic/kangentic), [Columns](https://kangentic.com/features/columns/), [Orchestration and MCP](https://kangentic.com/features/agent-orchestration/), [Overview](https://kangentic.com/overview/).
- S2 — [Kandev](https://github.com/kdlbs/kandev), [Features](https://github.com/kdlbs/kandev/blob/main/docs/features.md), [Workflow Sync](https://kandev.ai/docs/workflow-sync), [Workflow Tips](https://github.com/kdlbs/kandev/blob/main/docs/public/workflow-tips.md).
- S3 — [Routa](https://github.com/phodal/routa).
- S4 — [Agetor](https://github.com/alamops/agetor).
- S5 — [Spaces](https://github.com/rayedbajwa/spaces).
- S6 — [FSPEC](https://github.com/sengac/fspec).
- S7 — [Vibe Kanban](https://github.com/BloopAI/vibe-kanban), [Introduction](https://github.com/BloopAI/vibe-kanban/blob/main/docs/index.mdx).
- S8 — [Kaiban](https://github.com/gonnafaraway/kaiban).
- S9 — [OpenSpec](https://github.com/Fission-AI/OpenSpec).
- S10 — [GitHub Spec Kit](https://github.github.com/spec-kit/).
- S11 — [Kiro Specs](https://kiro.dev/docs/specs/).
- S12 — [Backlog.md](https://github.com/MrLesk/Backlog.md).
- S13 — [SpecD](https://github.com/specd-sdd/SpecD), [README](https://github.com/specd-sdd/SpecD/blob/main/README.md).
- S14 — [Stagecraft](https://github.com/telus-labs/stagecraft).
