# ADR-29 · Run a bounded Codex workflow on a sample module

Proposed for [DV-288](../../tickets/DV-288/ticket.md) after feedback on the [offline route](adr-28-print-workflow.md).

## Context

The owner needs to ask for a change that the scripted example cannot anticipate and see which agent actually worked on it. The offline exercise has a narrow vocabulary and trusts only a fixed set of generated source files. Reusing its implementation and displaying provider names would misrepresent who wrote the change. Launching a coding assistant with access to the owner's checkout would expose unrelated data.

## Decision to evaluate

Keep one Kanban route. Offer a separate, explicit Codex launch on a fresh synthetic Git project. Pin the role instructions, registry and route. The existing offline launch, previously opened projects and general viewer grants have no authority to use this path. Worker credentials, execution configuration, native sessions and access grants stay private.

- **IF-01 and IF-03** · Only the local owner link can grant work. Show the ticket, models, sent inputs and the scope of [ticket access](adr-30-discussion-access.md). Opening a ticket, preparing its branch, reading a change or adding an internal note never authorizes inference. Each message and decision is revision-bound and idempotent. Persist a reservation before launch. A failed, cancelled or uncertain turn requires an explicit retry. Show public phases and results. Exclude native identifiers, transcripts, hidden reasoning and internal notes from provider inputs and shared evidence.
- **IF-06** · Run the existing CLI transport in a private, read-only workspace. Check the advertised and actual model, sandbox and account before sending inputs. Bind each author's private session to the ticket, worker, workspace, profile, instructions and authorized program. Supply only new input to a compatible returning author. Start each independent review with a fresh restricted context. Never use a scripted fallback.
- **IF-02 and IF-07** · Treat replies as data. Each role can propose a change only to its own sample file. Review Spec and Design separately. Hash the exact files and use the existing worktree, durable intent and Git operations to commit. Keep the two approved inputs and scope the subsequent tests and implementation to one module. Never interpret a model response as a path, command, transition grant, HTML or delivery instruction.
- **IF-04 and IF-05** · Define tests before development. Run the sample in a separate offline process with bounded resources, an empty environment and only the selected inputs. Keep failing results and commit development only on a passing focused tree. Give a fresh reviewer only approved criteria, design, permitted code, test evidence and the candidate diff. A finding returns to the appropriate author. Repeat all checks after corrections. Global success opens a human gate for the exact local target. A second decision is required for delivery to the sibling file-only Git destination.

## Consequences

The fixed exercise is useful for exploring changes to one small JavaScript module. The analyst can clarify intent and the designer can change the technical contract. Separate, traceable roles generate actual tests, source and feedback. The runner is currently limited to Linux with working user namespaces, Bubblewrap and the locally installed Codex CLI. Model availability and an approved account are prerequisites. The exercise cannot establish production readiness on arbitrary repositories, replace a human decision, or pass release acceptance. Keep the workflow editor and all active dotvibe project pins unchanged.
