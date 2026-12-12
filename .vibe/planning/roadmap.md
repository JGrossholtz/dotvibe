# dotvibe / Release plan

Design 0.8 · December 12, 2026 · Proposed scope

[All tasks in implementation order](index.md) · [Specification coverage](spec-index.md) · [Record conventions](record-format.md)

R1 covers daily work for one developer. R2 makes shared ownership safe. R3 adds release controls. R4 is a place to investigate uncertain features. No delivery dates have been set. Ticket counts describe scope, not effort.

## R1 · Foundations

**A developer can start from an uncertain request or a working experiment. Both paths lead to a reviewed, tested change.**

| Work | What the first version must do |
|---|---|
| Set up | Initialize a local daemon and viewer on Windows, macOS or Linux. Run Doctor, configure paths, agents, models and providers. Use embedded, external Git or external local storage. Start with one code repository. |
| Plan | Create typed tickets with branch, release, priority, assignee, discussion and attachments. Rank versions and tasks, promote Immediate, filter My tickets and open pending decisions. Split an epic into dependent tasks with human confirmation. |
| Clarify · P0 | Launch the spec agent from the ticket. Ask, reply, follow up and correct in the same visit. Show draft criteria and open questions. Save locally before Git. Release the worker while waiting. Recover the conversation after restart and require explicit sign-off. |
| Prototype · P0 | Create a ticket, branch and worktree from a chosen base. Return the folder immediately for manual work. Reopen, abandon without losing dirty files, capture findings as a spec, or integrate selected changes through tests and review. A disposable experiment needs no PR. |
| Execute | Edit a workflow by ticket type. Add, remove and connect steps with named exits for corrections or abandonment. Use manual steps, local Codex or Claude Code, compatible session reuse, bounded loops, handoff and independent review. |
| Verify | Read hierarchical specs, architecture blocks, interfaces and design notes. Link commits to tickets and specs. Inspect unit, agentic and manual results. Keep images, files and videos outside Git with expiration metadata. Review the exact candidate before integrating locally or through a linked GitHub PR. |

**Build order.** Begin with persistent records and two thin working paths, a manual worktree and a real question followed by a resumed reply. Connect both to the same decision inbox, test evidence and review. Complete board, workflow editing and platform checks before acceptance. Treat US English as the source locale throughout.

**Performance check.** Measure local display separately from provider response time. Target p95 below 250 ms across 100 messages to a second local viewer. See [discussion tests](../tests/manual/dialogue.md). A comment creates no run. A repeated submission schedules only one continuation.

## R2 · Team collaboration

Two developers can work on one project from different machines without a hosted dotvibe service. A project administrator manages membership and grants. A contributor can take an assigned ticket and reply. A reviewer can approve an eligible revision. Permissions apply to the daemon and CLI as well as the viewer. Revocation affects the next authorized operation. Agents retain separate identities.

Use Git and GitHub to share durable messages, assignment, reviews and checks. Show the last sync time and conflicts. The assignee is a person. The selected worker is a machine. Before handoff, stop the old run, publish its checkpoint and confirm the current revision. Block an ambiguous transfer. A second worker starts with an authorized summary when native session state is unavailable. Do not copy credentials. Live local updates remain available on each machine.

Add intake, custom forms, saved filters, bulk changes, WIP limits, reviewer suggestions, GitHub Issues, notifications, local expert advice and proposed configuration changes.

## R3 · Release management

Freeze committed scope. Plan resources including hardware benches, track bottlenecks and coordinate cross-project milestones. Compare tests across configurations and create defects from failed runs. Schedule manual, one-time and recurring event steps. Recheck evidence before deployment, preserve the manifest and export a release report. Review cost, risks and results against feedback.

## R4 · Future

| Experiment | Decision before implementation |
|---|---|
| Live relay and mobile viewer | Does freshness justify hosting, permissions and offline recovery beyond Git? |
| Worker scheduling and remote experts | Can the system prevent two writers and preserve context boundaries during failures? |
| Reusable expert knowledge | Can reviewers keep advice accurate and prevent private context from leaking? |
| Voice and native integrations | Which adapters let people review transcripts and authorize actions reliably? |
| Documentation assistance | How many real omissions are found and how many incorrect suggestions require review? |

## Release checks

Use dotvibe on its own project. Keep actual results separate from sample data. The original groupings below link to their tracking epics or independent tasks. Each release YAML lists the complete task breakdown. The [manual checks](../tests/manual/lots.md) are pending. The [ranked plan](backlog.yaml) and ticket records are authoritative.

### R1 · Foundations

On a real ticket complete three exchanges with a local runner, including a correction and a restart. Confirm comments do not trigger work. Abandon one dirty prototype safely and integrate a selected change from a second after a linked test fails, is fixed and passes. Record a human decision on the tested SHA. A scripted demo cannot pass.

[DV-025](../tickets/DV-025/ticket.md) · [DV-026](../tickets/DV-026/ticket.md) · [DV-028](../tickets/DV-028/ticket.md) · [DV-107](../tickets/DV-107/ticket.md) · [DV-034](../tickets/DV-034/ticket.md) · [DV-029](../tickets/DV-029/ticket.md) · [DV-030](../tickets/DV-030/ticket.md) · [DV-039](../tickets/DV-039/ticket.md) · [DV-003](../tickets/DV-003/ticket.md) · [DV-035](../tickets/DV-035/ticket.md) · [DV-031](../tickets/DV-031/ticket.md) · [DV-101](../tickets/DV-101/ticket.md) · [DV-002](../tickets/DV-002/ticket.md) · [DV-033](../tickets/DV-033/ticket.md) · [DV-027](../tickets/DV-027/ticket.md)

### R2 · Team collaboration

Use two identities and two machines. Reject an unauthorized action, a revoked reviewer and a stale writer. Hand off once, preserve the thread and record an independent review of the current SHA.

[DV-005](../tickets/DV-005/ticket.md) · [DV-100](../tickets/DV-100/ticket.md) · [DV-004](../tickets/DV-004/ticket.md) · [DV-001](../tickets/DV-001/ticket.md) · [DV-006](../tickets/DV-006/ticket.md) · [DV-007](../tickets/DV-007/ticket.md) · [DV-008](../tickets/DV-008/ticket.md) · [DV-009](../tickets/DV-009/ticket.md) · [DV-016](../tickets/DV-016/ticket.md) · [DV-017](../tickets/DV-017/ticket.md) · [DV-036](../tickets/DV-036/ticket.md) · [DV-108](../tickets/DV-108/ticket.md)

### R3 · Release management

Freeze a baseline and invalidate evidence after a change. Verify a blocked deployment, a single authorized retry and the final signed-off report. Resolve a cross-project dependency and inspect a measured outcome.

[DV-010](../tickets/DV-010/ticket.md) · [DV-011](../tickets/DV-011/ticket.md) · [DV-012](../tickets/DV-012/ticket.md) · [DV-013](../tickets/DV-013/ticket.md) · [DV-014](../tickets/DV-014/ticket.md) · [DV-102](../tickets/DV-102/ticket.md) · [DV-032](../tickets/DV-032/ticket.md) · [DV-015](../tickets/DV-015/ticket.md) · [DV-018](../tickets/DV-018/ticket.md) · [DV-019](../tickets/DV-019/ticket.md) · [DV-020](../tickets/DV-020/ticket.md) · [DV-021](../tickets/DV-021/ticket.md) · [DV-022](../tickets/DV-022/ticket.md) · [DV-023](../tickets/DV-023/ticket.md) · [DV-024](../tickets/DV-024/ticket.md)

### R4 · Future

For each proposed experiment, record an owner, baseline, test case, observed limits and go, revise or stop decision before committing to a release. No production rollout is required.

[DV-037](../tickets/DV-037/ticket.md) · [DV-038](../tickets/DV-038/ticket.md) · [DV-103](../tickets/DV-103/ticket.md) · [DV-104](../tickets/DV-104/ticket.md) · [DV-105](../tickets/DV-105/ticket.md) · [DV-106](../tickets/DV-106/ticket.md)
