# ADR-33 · Separate reusable instructions from stage prompts

Proposed for [DV-297](../../tickets/DV-297/ticket.md), extending [ADR-26](adr-26-editor.md), [ADR-29](adr-29-workflow-agents.md) and [ADR-30](adr-30-discussion-access.md).

## Context

The owner needs to change an agent and its task without redesigning the route. Two stages can share an author and still need distinct prompts. A changed file in place could invalidate the context of every active ticket.

## Proposed decision

- **IF-01 and IF-03** · Use the same stage and profile editor in the sidebar and the Kanban heading. Keep explicit save, affected stages, checked revisions and an authenticated owner operation. Support a separate profile by copying a compatible one. Add optional reasoning effort to the profile and a prompt to agent stages. Preserve the normalized shape of existing pins when these fields are absent.
- **IF-02** · Ordinary projects retain the workflow draft, review, publication and migration path. Keep edited Markdown at a versioned path under the agents directory. Leave the previously referenced file intact. In Print Studio, keep the exact checked base template and every transition. Store the editable settings beside the project, outside the tested and delivered tree. Tie each active discussion to its saved configuration. A portable workflow snapshot alone cannot authorize a provider.
- **IF-06** · Apply approved profile instructions to the session. Pass the stage task with the work of the current visit. Bind continuation to the same ticket, role, profile, revision and compatible worker. Keep the fixed output contract, isolated workspace, independent reviewer and exact developer binding for Human validation. Do not carry a previous role's instructions into review.
- Keep the disabled, local, Codex and Claude cases distinguishable. Account setup and executable paths remain worker settings. An unavailable model or unsupported effort pauses work without substitution.

## Consequences

The fixed sample can change agent behavior without letting an edited prompt bypass its Git and approval checks. The scripted sample can show configuration but its parser still recognizes only supported page settings. Old instruction revisions consume a little extra space. The agent editor and general workflow editor need to detect conflicting drafts. Test both views, restart, stale input, model selection, independent review and continuation on return.

## Organize stages into conversations (DV-300)

The Sessions page groups compatible stages under their agent. Named group IDs stored on the profile preserve empty sessions. A stage stores its group and an optional effort override. Moving a stage updates the workflow for new discussions. Existing tickets retain the reviewed snapshot. A standalone profile starts with the roles of the selected template.

Print Studio also offers a shared author for analysis, design and implementation. When two of these stages use the same profile and group, the worker continues the confirmed native conversation and supplies the next stage's approved inputs and separate output contract. Another group uses a distinct context. Test definition and independent review remain separate. Human validation follows the developer who produced the evidence. The normal project worker still applies compatibility checks to each role and visit.

## List provider models before assigning them (DV-303)

Agents reads the visible model list and reasoning efforts through each installed CLI's isolated initialization transport. The model picker keeps a saved choice visible if discovery becomes unavailable. The owner can explicitly add a listed model to the worker allowlist. That write requires the current settings revision and a model still reported by the configured executable. Reading the catalog and editing profiles send no prompt and grant no project access. The worker verifies catalog membership and model identity again when a ticket runs.

## Share authors by explicit assignment (DV-301)

On the fixed Print Studio workflow, dropping an author stage into another author's session adds that role to the destination profile. This includes test definition. The owner chooses whether to keep its default independent context. Keep the stage's own task, approved inputs, effort and output contract. Bind shared conversations to the ticket, confirmed profile, configuration and session group. Independent review and Human validation retain their required contexts. Ordinary projects continue to apply their published role permissions.

## Save defaults for new sessions (DV-329)

The owner requested a change to the publication rule for [REQ-AGP-004](../specs/agent-profiles.md#req-agp-004--version-changes-and-migrate-explicitly). The route, transitions, required evidence and approvals remain pinned to the ticket. An explicit Save in Agents activates the selected settings for the next new session on a compatible stage, including when a ticket already exists. The worker journals the revision with the existing publication protocol. It reapplies the same narrow agent edit to any pending route draft and retains the draft separately. No provider starts on save.

A new conversation records the selected revision alongside the ticket's workflow pin. Continuations and proposal review use that historical selection after a restart. Legacy conversations keep the ticket revision. Unverified edits, changed worker permissions and incompatible contexts still block reuse. A manual workflow migration remains a separate decision.

## Assign a profile independently of stage authority (DV-330)

The owner wants the Spec analyst to help during Validation and the same choice of profiles on every project stage. The following proposed revision to REQ-AGP-001 through REQ-AGP-003 and REQ-CTX-001 through REQ-CTX-002 applies to regular projects. It supersedes the earlier restriction on profile selection. Existing test definitions for the fixed Print Studio exercise keep their separate contracts.

- The project workflow may store an optional `assigned_agent` ID. The worker resolves this selection in Agents, ticket details and new agent turns. It validates the ID against the registry. The original `agent_id`, mode, gate, execution role, actions, transitions and scope remain the workflow contract. Assignment grants no permissions and starts no provider. A blank assignment on an optional step removes the advisor and its stage settings.
- A manual, action or gate step can have a read-only advisor. In a prepared workspace the owner can inspect a question and the committed candidate, then authorize a single response. The run log stores the outcome. It has no authority to make decisions, edit files, claim a check passed, merge or deploy. A backlog card without a workspace and an abandoned ticket can display an assignment without starting a turn.
- The worker may resume the same ticket's verified Spec conversation in the selected session group. It verifies the original provider binding, checkpoint, worker, account, model, instruction identity, worktree and commit ancestry. The worker separately checks the current input and candidate before launch and completion. Changed evidence invalidates the request. The tool handler exposes only committed project reads. Another group starts separately. Missing or uncertain previously bound sessions block reuse.
- Independent Review always uses a fresh read-only consultation with its restricted inputs, even when the owner selects a profile also used by an author. A consultation cannot supply a workflow verdict. Existing Development and Fix verification still applies.
- The regular ticket runner supports Codex for advice. Other profiles are assignable without automatic provider substitution. Executing a new provider requires its own adapter and verification.

See [DV-330](../../tickets/DV-330/ticket.md) and [AG-330](../../tests/agentic/AG-330.yaml).

## [DV-333](../../tickets/DV-333/ticket.md) · Project instructions and stage files

For REQ-AGP-001, REQ-AGP-002 and REQ-AGP-004, supply four unconfigured ticket profiles, including an integration and deployment manager. Use the existing registry and workflow. An optional registry `guide` points to the common Markdown document. Each standard stage can use `prompt_file` instead of an inline `prompt`. A stage owns its task even when the profile is unassigned. Assignments on manual stages provide advice and cannot trigger execution. The guided route can still be selected after saving settings on the standard stage sequence.

Setup copies the templates and respects existing files. An explicit additive update offers missing defaults to existing projects. Keep inline prompts readable and version edited Markdown through the existing publication journal. Bind shared guidance and resolved prompts to the snapshot. Continue to verify historical role and guide digests before resuming a session. Print Studio retains its separate exercise contract. The project discovery analyst has a separate input scope.
