# Local task creation and planning

**Owner request on December 14, 2026.** Proposed amendment for the preview. Keep the published identifiers and pinned revisions. This candidate implements the request while the baseline specifications and general release acceptance remain open.

## Create a task

Use the [type registry](../../ticket-types.yaml) for DV-TKT-01 and REQ-PLAN-005. Offer Feature, Bug and Documentation for the fixed print route. A regular project also offers Prototype. Keep the dedicated New prototype form pinned to its manual route. A type describes the request. The print example still supports only its own domain and registered stages.

For REQ-REL-001, REQ-REL-002 and REQ-BLG-001, show Unscheduled and the existing versions with their names and IDs. Keep frozen or missing targets unavailable. Put **New version** last even on the first ticket. Open the existing version editor, preserving the task. Select the version after it has a durable record. Keep the previous selection on cancellation or conflict. Creating a version and creating a ticket are separate actions. Closing the task does not remove a saved version. A version suggestion never changes a Git branch. A print deployment must leave local planning records out of the verified change.

## Defer team controls

For the single-user preview, remove assignment and personal filters from [project viewer](../../docs/specs/viewer.md) sections 2 and 3. Omit the decision deadline in task creation, ticket detail and My decisions. Keep actual file expiration information. Preserve ticket authors, agent roles, local access checks, stored assignments, linked assignment sources, deadlines, decision links, API and CLI compatibility.

This temporarily defers the My tickets portions of DV-TKT-05, REQ-BLG-004 and REQ-ROAD-002, and the deadline display in REQ-ROAD-003. The historic checks for [DV-232](../DV-232/ticket.md) and [DV-003](../DV-003/ticket.md) refer to their earlier candidates. AG-296 checks this amendment only. MT-BLG-005, MT-BLG-006, the personal-filter parts of MT-ROAD-002 and the deadline display in MT-ROAD-003 remain unresolved for baseline acceptance. Reconcile them with the owner before R1.
