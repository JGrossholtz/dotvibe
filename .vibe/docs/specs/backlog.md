---
id: SPEC-BLG-001
parent: SPEC-PLAN-001
title: Backlog and immediate work
revision: 3
status: draft
locale: en-US
---

# Backlog and immediate work

The **Backlog** helps the team choose what to work on next. The Kanban board tracks progress through workflow stages. Both views use the same tickets. Reordering a card never starts an agent or triggers a workflow transition.

## REQ-BLG-001 — Rank versions and tickets

The team orders open version groups and keeps tickets without a target in **Unscheduled**. Version numbers, names, and dates do not dictate group order. Each group maintains its own manual ranking. A lower-priority task can come first if the team needs to prepare it sooner.

Drag a ticket before or after a neighbor or use the keyboard equivalent. Changes become visible to teammates at the next sync. If two people move the same card from different revisions, show the conflict and offer to reconcile their changes. Never silently overwrite a newer ranking.

## REQ-BLG-002 — Change the target version without losing work

Moving a ticket between groups updates its target version and preserves its ID. Place the ticket at the selected position or append it by default. Keep the Git target branch unchanged. If the PR needs a different base, propose that change separately and explain its impact on tests. Flag incompatible dependencies. Moving a ticket into or out of a frozen version requires a scope review.

## REQ-BLG-003 — Mark work as Immediate

**Make immediate** moves a ticket into a shared queue above every version. **Immediate** outranks P0. The team can reorder this queue. Each ticket keeps its regular priority, version, original position, assignees, and dependencies. Show the ticket once, with its source group visible.

When a worker becomes available, it considers the first eligible immediate ticket before all other work. Active runs continue. If an immediate ticket is blocked, explain why and consider the next one. Urgency cannot authorize a merge, bypass tests, skip a scheduled wait, or start a manual prototype.

**Restore priority** returns the ticket to its saved position. If the version changed during the override, use its position in the new group. The override ends when the ticket closes or someone removes it. Record both actions in the ticket history.

## REQ-BLG-004 — Filter by assignee

In the backlog and Kanban board, **My tickets** shows tickets whose assignee list includes the current user. Combine this filter with version, type, priority, status, and search. Include prototypes before their first PR. Creating, watching, or reviewing a ticket or running it on a machine does not assign it to the user. Also offer **All** and **Unassigned**.

Use a stable identity within the project. When GitHub manages assignments on a linked issue or PR, use the connected account ID. Otherwise, use the configured local identity. Prompt users to select an identity if missing and flag stale data. Filtering leaves access and scheduling unchanged.

## REQ-BLG-005 — Preserve predictable ordering

The example shows the shared order and the visible rows after applying the immediate overrides. Julien has DV-051, DV-053, DV-055, DV-056, and DV-057. Camille has DV-052, Alex has DV-054, and DV-058 is unassigned.

| Group | Saved order | All | My tickets · Julien |
|---|---|---|---|
| Immediate | DV-057, DV-054 | DV-057 blocked, DV-054 ready | DV-057 blocked |
| Version 2.1 | DV-051, DV-052, DV-053 | DV-051, DV-052, DV-053 | DV-051, DV-053 |
| Version 2.2 | DV-054, DV-055 | DV-055 | DV-055 |
| Unscheduled | DV-056, DV-057, DV-058 | DV-056, DV-058 | DV-056 |

DV-057 is waiting for DV-051. The next eligible worker gets DV-054. **My tickets** preserves the shared order. Disable reordering while filters hide part of a group and offer to clear the filters.

## REQ-BLG-006 — Keep planning separate from execution

Before starting work, check the current stage, prerequisites, assigned worker, available resources, and transition conditions. Exclude active runs, tracking epics, and manual stages from automatic starts. Priority and rank guide selection among eligible tickets. Keep the Immediate badge during execution and any correction loop until the override ends.

### Identity by release

R1 filters by local or linked identity. R2 adds accounts, project membership, role grants, delegation and permission checks. Machine and repository restrictions and human approval requirements remain in effect.
