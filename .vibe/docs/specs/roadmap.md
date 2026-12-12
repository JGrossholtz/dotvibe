---
id: SPEC-ROAD-001
parent: SPEC-SELF-001
title: Release scope and acceptance
revision: 2
status: draft
locale: en-US
---

# Release scope and acceptance

The [four-part plan](../../planning/roadmap.md) defines three planned releases and an exploratory fourth group. DV-039 and DV-026 block R1 acceptance. DV-005 and DV-100 block R2 acceptance. A project member can change priority independently of release order. Immediate remains a temporary override.

The 24 original planning requirements retain their IDs. The ticket records own the current assignments. Each [self-use exercise](self-hosting.md) has a [test procedure](../../tests/manual/lots.md).

## REQ-ROAD-001 — Triage incoming requests

Preserve the original report when accepting, deferring, rejecting, requesting details, or linking a duplicate. Allow development only after intake.

**Expected deliverable**  
Intake queue with a decision log and duplicate links. See DV-001 and MT-ROAD-001.

## REQ-ROAD-002 — Rank work across releases

Order release groups and tickets manually, promote urgent work, and explain which eligible ticket is next. Keep personal filters independent of the shared order.

**Expected deliverable**  
Ranked backlog with Immediate and My tickets. See DV-002 and MT-ROAD-002.

## REQ-ROAD-003 — Collect pending decisions

Show questions, reviews and evidence nearing expiration together. Include the responsible person, priority, deadline and a link to the current revision.

**Expected deliverable**  
Decision inbox with links to the original ticket thread. See DV-003 and MT-ROAD-003.

## REQ-ROAD-004 — Define forms by ticket type

Configure required fields and allowed values by type and workflow step. Store severity separately from work priority.

**Expected deliverable**  
Versioned form definitions and step validation. See DV-004 and MT-ROAD-004.

## REQ-ROAD-005 — Manage users, roles and permissions

Define local and linked identities, project memberships, role grants and per-transition authorization. Support independent review, revocation and recorded delegation.

**Expected deliverable**  
Identity registry, role policies and auditable reviews. See DV-005 and MT-ROAD-005.

## REQ-ROAD-006 — Save views and preview bulk edits

Save personal or shared filters and preview a change against each ticket revision. Report conflicts without discarding successful changes.

**Expected deliverable**  
Saved views and a per-ticket bulk operation report. See DV-006 and MT-ROAD-006.

## REQ-ROAD-007 — Separate resolution from delivery

Record fixed, duplicate, abandoned and cannot reproduce independently of workflow stage, code integration and deployment. Keep reopen history.

**Expected deliverable**  
Resolution history and explicit reopen action. See DV-007 and MT-ROAD-007.

## REQ-ROAD-008 — Find the right component reviewers

Associate people with blocks and interfaces, including backup contacts. Suggest both sides of a changed contract for review.

**Expected deliverable**  
Component ownership map and review suggestions. See DV-008 and MT-ROAD-008.

## REQ-ROAD-009 — Limit work in progress

Set limits for each column. Pause new starts when downstream reviews accumulate and allow work that clears an existing blockage.

**Expected deliverable**  
Column limits and reasons for delayed starts. See DV-009 and MT-ROAD-009.

## REQ-ROAD-010 — Measure time in each stage

Measure lead time, cycle time, wait time and rework using dated ticket visits. Count each shipped task once.

**Expected deliverable**  
Flow report with per-visit history. See DV-010 and MT-ROAD-010.

## REQ-ROAD-011 — Compare committed and delivered scope

Capture the ticket set and requirement revisions at commitment. Compare this baseline with the current plan and the eventual release manifest.

**Expected deliverable**  
Immutable scope baseline and comparison view. See DV-011 and MT-ROAD-011.

## REQ-ROAD-012 — Plan capacity by resource

Estimate developer review time, worker capacity and exclusive hardware access separately. Expose assumptions about parallelism and remaining time.

**Expected deliverable**  
Capacity view with a bottleneck breakdown. See DV-012 and MT-ROAD-012.

## REQ-ROAD-013 — Plan test campaigns by configuration

Freeze a test set, its revisions and the required environments for a candidate. Track regression runs separately from first-time checks.

**Expected deliverable**  
Versioned test campaign and coverage grid. See DV-013 and MT-ROAD-013.

## REQ-ROAD-014 — Turn a failed test into a defect

Create or link a bug from a failed result. Keep the original run, evidence metadata and later proof of the fix.

**Expected deliverable**  
Defect links from test results with retained history. See DV-014 and MT-ROAD-014.

## REQ-ROAD-015 — Export a release evidence package

Export selected revisions, tests by environment, accepted defects, sign-offs and artifact availability. Identify expired and missing evidence separately.

**Expected deliverable**  
Readable release report and machine-readable manifest. See DV-015 and MT-ROAD-015.

## REQ-ROAD-016 — Notify people about actionable changes

Allow subscriptions to a ticket, version or block. Group related events and suppress duplicates after synchronization.

**Expected deliverable**  
Subscriptions and decision reminders. See DV-016 and MT-ROAD-016.

## REQ-ROAD-017 — Link GitHub Issues before implementation

Associate an existing issue before the first commit. Specify which system owns each shared field and flag conflicting edits.

**Expected deliverable**  
Issue linking with field-level synchronization. See DV-017 and MT-ROAD-017.

## REQ-ROAD-018 — Offer optional work cycles

Support a time-boxed cycle with a goal, start, end and outcome while preserving the independent release target of each ticket.

**Expected deliverable**  
Optional cycle board and retrospective. See DV-018 and MT-ROAD-018.

## REQ-ROAD-019 — Show roadmap dependencies

Display milestones and dependencies on a timeline, separating start dates, target dates and delivery events.

**Expected deliverable**  
Dependency timeline with milestone warnings. See DV-019 and MT-ROAD-019.

## REQ-ROAD-020 — Track time and cost

Track human effort, worker occupancy, hardware use and observed or estimated provider costs. Explain missing prices.

**Expected deliverable**  
Cost and utilization ledger. See DV-020 and MT-ROAD-020.

## REQ-ROAD-021 — Review product outcomes

Define an outcome, measurement method, baseline and review date. Link multiple releases and retain the subsequent assessment.

**Expected deliverable**  
Outcome reviews with linked releases. See DV-021 and MT-ROAD-021.

## REQ-ROAD-022 — Coordinate multiple projects

Combine independent repository releases into one product milestone. Keep each component’s candidate and evidence separate.

**Expected deliverable**  
Cross-project milestone and readiness summary. See DV-022 and MT-ROAD-022.

## REQ-ROAD-023 — Track risks and mitigation

Record impact, likelihood, owner, early warning and mitigation. Link an actual incident to the original risk.

**Expected deliverable**  
Risk register with mitigation actions. See DV-023 and MT-ROAD-023.

## REQ-ROAD-024 — Connect feedback to product decisions

Group reports by need, preserve permitted source links, and review outcomes after delivery. Keep private customer content in the authorized source.

**Expected deliverable**  
Feedback history linked to outcomes and tickets. See DV-024 and MT-ROAD-024.
