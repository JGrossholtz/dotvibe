---
id: SPEC-EVT-001
parent: SPEC-PLAN-001
title: Event columns
revision: 2
status: draft
locale: en-US
---

# Event columns

In the workflow editor, an **Event** column puts a ticket on hold until a trigger fires. One example is Tests → Release window → Human approval → Publication. Once the tests finish, the agent can exit while the ticket waits for the next window.

## REQ-EVT-001 — Configure a trigger

Choose the rule, scope, time zone, owner, and requested transition. Start with one primary trigger. Optionally allow an authorized manual override before the scheduled time and require a reason.

| Mode | Example | Settings |
|---|---|---|
| One-time | December 18, 2026, at 2:00 PM | Fixed date or offset from a version's target date. Flag a missing target date as incomplete. |
| Recurring | Every Friday at 2:00 PM Paris time | Start, interval, weekdays, local time, optional occurrence count or end date |
| Manual | Open acceptance testing | Existing authorization policy, one ticket or a selection, confirmation, and reason |
| Counted signal, future extension | After three distinct successful CI runs | Trusted source, filter, threshold, and reset rule. Redelivery of a signal counts once. |

An occurrence is a scheduled instant. Counted signals would also support repeated business events. Scheduled ticket creation could be a separate future action. Waiting in an event column never duplicates cards.

## REQ-EVT-002 — Evaluate waiting tickets

Consider tickets already in the column at the scheduled instant. Check the selection, target version, dependencies, evidence, applicable restrictions, and workflow revision. Request one transition per eligible visit. Leave excluded tickets in place and show the reason. The next stage can be a review, action, or agent. It enforces its own checks. Opening a window never grants human approval.

By default, late arrivals after a one-time event require an explicit retry. For recurring events, late or blocked tickets wait until the next occurrence. Each return to the column creates a new visit ID. The history distinguishes a new visit from a replay.

## REQ-EVT-003 — Preview, simulate, and trigger

Show up to three upcoming occurrences, the time zone, last run, and worker availability. A simulation shows each card's outcome, next stage, and blockers without changing project state. Manual confirmation lists the ticket count, versions, and destination. If the selection changes, require fresh confirmation. Record the initiator, reason, and per-ticket outcomes, including denials.

## REQ-EVT-004 — Recover from downtime

Store the rule in local time with an IANA time zone and each resolved instant in UTC. The proposed recurring policy skips nonexistent spring times and uses only the first occurrence of a repeated fall time. Show the policy in the editor. For an ambiguous one-time date, ask the author to select the exact instant.

An offline worker runs nothing. Offer three recovery policies. The default reports missed occurrences and asks for confirmation. Alternatives skip them or run only the most recent occurrence within a configured grace period. Never replay a burst of missed windows. Recheck current state and eligibility before running. Preview how a target date change affects future windows and preserve past events.

## REQ-EVT-005 — Prevent duplicate transitions

Assign one scheduling worker to each published workflow. Every occurrence has a deterministic ID or a manual request key reused on retries. Reserve the transition for the ticket and visit against the expected revision, then record the occurrence. A double-click, competing rules, or restart must never release the same visit twice. Reconcile uncertain network responses before retrying. Keep concurrent publication by multiple workers disabled until a shared authority can resolve competing writes atomically.
