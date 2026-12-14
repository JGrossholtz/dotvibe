# ADR-32 · Run the reviewed deployment plan for one local project

December 14, 2026 · Proposed for [DV-294](../../tickets/DV-294/ticket.md)

## Context

The [local delivery gate](adr-28-print-workflow.md) can prove that a bare repository received the reviewed commit. The owner needs to define and inspect the actions that prepare that handoff. Editing those actions should not invalidate the integrated code or place unreviewed scripts in a provider context.

## Decision

Seed a `deployment` directory beside `project`, `worker` and `delivery.git` for new projects. Its YAML and modules are ordinary files copied from versioned templates. The directory is local to this project and independent of the candidate checkout. Project owners can review it in the board and use their editor to change it.

- IF-01 and IF-04 · Show the exact script source, action order, worker requirements, destination and digest in the authorized local UI. Reading or opening a plan has no side effects. Include the plan and all script digests in the reviewed revision at Deploy. Keep the integrated candidate and workflow pin separate.
- IF-03 and IF-05 · Record the reservation before execution. Use the existing restricted Node runner for captured bytes and the integrated module. Pass only a small release description with the revision, approved example, output digest and fixed destination. An ordered set of checks precedes one deployment script. Validate its request to push against the reviewed inputs. Discard console output. A failed or interrupted script requires another human decision.
- IF-02 and IF-06 · Only the worker can write the fixed local ref. Keep the checked file transport and independent post-write verification. Persist the plan evidence with the ticket. An uncertain push must be reconciled before another delivery. Reopening can verify an already applied effect. A missing write always needs explicit confirmation and matching plan bytes.

## Consequences

The default script demonstrates a real print result and a local Git push. Edited scripts require the same isolation as other untrusted worker actions. Machines lacking it can still inspect the plan. Supporting an external target, credentials or application deployment needs separate project policy and authorization.
