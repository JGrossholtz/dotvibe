# Project management, architecture and traceability

DD-DV-002 · Contract proposal, revision 2 · Design 0.4 · December 12, 2026

The examples use dotvibe's own data model. Service names, routes and timeouts are design proposals. Example files grant no machine access.

## Knowledge records

| Path under the knowledge root | Authoritative content |
|---|---|
| `docs/specs/*.md` | Spec ID, parent, revision, status, source locale and body. Each requirement keeps a permanent key. |
| `docs/arch/model/architecture.yaml` | Blocks, interfaces, contracts and references. A record can link to a longer Markdown description. |
| `docs/arch/catalog.md` | Generated text view of the model, readable outside dotvibe |
| `docs/detailed_design/*.md` | Local decisions, data formats and algorithms |
| `tests/{unit,agentic,manual}` | Test definitions and references to native suites. Each execution has its own result. |
| `tickets/<id>/ticket.md` | Type, parent epic, prerequisites, target version, stage, references and conversation |
| `planning/backlog.yaml` | Shared ordering of versions, tickets and immediate requests |
| `releases/<id>.yaml` | Editable delivery objective, deliverables and suggested branch |
| `releases/<id>/manifest.yaml` | Immutable published scope, written after the commits it records |
| `trace/commits/<repo>/<oid>.yaml` | Verified links and corrections that preserve Git history |

External modes use the same paths relative to an independent knowledge root. For a local document outside version control, preserve both its hash and a copy of the content so a historical view can reconstruct it.

## Indexing and consistency

1. Read the selected revision. Keep source text and each ID's location. Reject duplicate IDs, unknown parents and cycles before replacing the previous index.
2. Store each link as `(project, revision, origin, relation, target, provenance)`. Reverse queries use the same row. Cross-links between children remain distinct from direct parent links.
3. Parse Git trailers with `git interpret-trailers --parse`. Accept repeated keys and deduplicate equivalent values within each type. Retain the full object ID and stable repository ID. Treat messages, tickets and documents as data. Reading records never executes repository scripts.
4. Supplement links with verified merges and document annotations. Label uncertain inferences. External mode requires explicit authorization before adding trailers to another repository.
5. For a published release, display only the selected revisions, relevant links and evidence available at publication. Keep unapproved candidate changes separate. Flag stale or missing remote data.
6. Recompute affected views whenever inputs change. The document index and diagram cache are rebuildable. Active runs need separate recovery.

See the [Git trailer reference](https://git-scm.com/docs/git-interpret-trailers).

### Specification history

[DV-233](../../tickets/DV-233/ticket.md) reads regular Markdown files with YAML front matter recursively under `docs/specs`. A document declares `id`, `title`, a positive integer `revision`, `status`, optional `parent` and optional `locale` (default `en-US`). A string `approval` can reference a decision. A status or reference cannot authorize a change. The reader indexes requirement sections and the existing product table, skipping fenced examples. Invalid IDs, duplicates, unknown parents and cycles fail the read. The cycle error includes the traversed IDs. `spec check-parent SPEC PARENT|root` validates an in-memory change only.

The local viewer and CLI use the same operations. The authenticated read routes run outside the daemon event loop.

| GET under `/v1/specs` | Read result |
|---|---|
| Collection | Current hierarchy, display numbers, paths, metadata and searchable requirements |
| `/{id}` | Current document, raw Markdown, body, selected requirement, breadcrumb, children and a path-to-ID map for that tree |
| `/{id}?revision=R` | Working copy, positive revision or full reachable Git commit. Distinct content at one number requires an exact commit. |
| `/{id}?version=V` | [Published manifest](#example-published-manifest) lookup with matching knowledge repository, reachable commit and spec revision |
| `/{id}/history` | Local revisions with names, UTC author dates, approval references, shallow status and any uncommitted changes |
| `/{id}/compare?from=R1&to=R2` | Both revision summaries, requirement additions, removals and changes, and a unified Markdown diff |
| `/{id}/related` | Current [typed relationships](#documentation-proposals), including tickets and tests. Use `?scope=subtree` to include descendants once. |

An ID can identify a specification or a requirement. The fragment `#spec=SPEC-DOC-001&revision=working&requirement=REQ-DOC-002` follows a requirement to its current owner. Use `version` in place of `revision` to open a published version. Copying an exact historical link retains the full knowledge commit. After restart `view --link` accepts this fragment or a local viewer URL, discards the old address, and issues a new grant. The browser removes the grant on exchange.

Embedded uses source Git. External Git uses the knowledge repository. External Local has no prior commits. History follows local HEAD and collapses consecutive matches of document digest, file and ancestor IDs. Git listings, blob batches, path history and patch output each have a 32 MiB command buffer. The viewer displays unavailable revisions and shallow history explicitly. See [ADR-23](../arch/adr-23-specifications.md).

[DV-286](../../tickets/DV-286/ticket.md) adds an optional `print_decisions` object to the history response for a scoped Print Studio viewer. A key is the full Git ID of a Spec commit in that history. Each value carries the ticket ID, the local actor and the UTC time of the Spec decision. Verify the matched document digest, worker state, ticket, workflow pin, completed local integration and approval of that exact commit. Omit the decision while a write is pending or evidence disagrees. A number, trailer or matching file contents alone cannot prove a decision. Reading the link grants no authority. The document status, approval header and release process stay independent.

### Documentation proposals

[IF-07](../arch/catalog.md#if-07--documentation-review) uses the local authenticated session. [DV-235](../../tickets/DV-235/ticket.md) reads links in either direction at `GET /v1/specs/{id}/related`. The ID can identify a spec, requirement, block, interface, ticket, test or unresolved reference. Each edge has a project, origin, relation, target, source file and SHA-256 digest of the declaring record. A block implements, an interface expresses, a ticket changes and a test verifies. The result groups matches by record ID and retains the matched references, direct flag and missing status. A spec includes its own rules. Subtree scope follows child IDs without adding execution dependencies. Commit and result queries have separate routes below.

Use `/v1/tickets/{id}/changes` on a task. Each POST requires a quoted digest in `If-Match` and an `Idempotency-Key`. Reuse the same key and payload after a lost response. Changing the actor or payload under a used key fails. The worker limits incoming JSON to 128 KiB. Impact and reason each require nonblank text up to 4,000 characters.

| Operation | Input | Result |
|---|---|---|
| POST `/changes/preview` | Current document SHA-256, `action=submit`, `spec`, `text` (Markdown body) and `impact` | Original and draft Markdown, changed requirement IDs, affected links, patch and preview `revision` |
| POST `/changes` | Preview revision and the same body | One attributed proposal. The worker rebuilds the preview before saving. |
| GET `/changes` | Ticket ID | Newest proposals first with `state`, `review_revision`, conflicts and any locally verified decision |
| POST `/changes` | Review revision, `action=approve` or `reject`, proposal ID in `proposal` and `reason` | Viewer decision for the exact base and draft. A CLI token cannot decide. |

Normalize line endings to LF. Preserve the document ID, increment the number, set draft status and remove the approval reference. Validate global ID uniqueness before saving. Each ticket keeps `changes/doc-{uuid}.yaml` and at most one matching `.decision.yaml` under schema version 1. The original worker verifies both checksums. Unverified imports have no review authority. An observed mismatch in the baseline or affected inputs permanently retires that proposal on this worker. A missing or modified local export blocks review. Inspect history before recovering it.

Overlapping active proposals from a common baseline carry the competing ticket, proposal and shared requirement IDs. Reject a competing draft explicitly before approval. A stale request returns 409. Recheck the text and links and submit a new proposal if necessary. Neither approval nor rejection changes the working specification, ticket stage or Git refs. See [ADR-24](../arch/adr-24-documentation.md).

#### Proposals from a prototype

The [trial](contracts.md#trial-findings) can supply an optional `prototype` object on the preview and submission commands. Include one or more distinct IDs in `observations` and an array of selected IDs in `artifacts`. Every reference must correspond to a selected observation. A new child adds `child: {id, title}`. Use the parent's ID in `spec` and its current digest on the preview. For an amendment omit `child` and preview against the document being edited.

Reject invalid selections, colliding IDs, existing child paths and drafts with no requirement changes. Preserve previous `prototype_sources` and append the source ticket and IDs to the proposed front matter. Keep actual observations and evidence metadata separate in the preview and receipt. A new child has an empty base at revision 0, a revision 1 draft and a parent reference with ID, file, revision and digest. Its planned file is `docs/specs/{lowercase-id}.md`. Block concurrent proposals for the same child path or the same new requirement ID.

Recheck selected inputs before submission and review. A verified correction to a chosen observation, a changed parent or unavailable reference can make the draft stale. A later trial commit or closure alone leaves the original observation and review valid. Follow [ADR-14](../arch/adr-14-prototype.md) for the separation between proposals and software delivery.

### Current commit links

[DV-237](../../tickets/DV-237/ticket.md) exposes three authenticated local reads. `GET /v1/trace` returns the repository heads, read times, stale and shallow flags, unresolved warnings and record and link counts. `GET /v1/links/{id}` returns direct matches. Append `?scope=subtree` for descendant matches. Each row has a repository, full object ID, matched IDs and provenance for each match. `GET /v1/commits/{repo}/{oid}` checks reachability in the selected history, then reads the change. A missing record without any reference returns 404. An invalid or unselected commit returns 400. A reference to a missing record keeps its ID and reports `missing`.

Use `source.id` and, for External Git, `knowledge.id` or the stable default `<source.id>-knowledge`. The two IDs must differ. Embedded and External Local projects use the source history alone. A registered External Git checkout must match its configured branch. Selection is local HEAD, with current working knowledge. Git writes, fetches and publication are outside this read contract.

A reviewed annotation can live in `trace/commits/<repo>/<oid>.yaml` under the knowledge root. Supply the actual repository ID and full object ID in both the path and the record.

```yaml
repository: print-app
commit: "0123456789abcdef0123456789abcdef01234567"
provenance: manual_confirmation
author: local:reviewer
reason: Reviewed the original paper size change against the printing rule.
pull_request: 17
tickets: [DV-042]
specs: [SPEC-PRT-001]
requirements: [REQ-PRT-001]
```

Use `pr_suggestion` for a proposed association that awaits review. Only an explicit manual confirmation contributes extra links and a PR number. The author and reason are required. A `git_trailers` evidence record cannot inject links missing from Git. The reader never treats a link as approval, integration, or a passing test. See [ADR-19](../arch/adr-19-trace.md).

### Current test evidence

[DV-239](../../tickets/DV-239/ticket.md) reads `tests/{unit,manual,agentic}/<id>.yaml` under the knowledge root. Each file supplies a positive revision, kind matching its directory and explicit requirement IDs. Provide a repository-relative native source or CI script, or provide steps and an expected result. The following example assumes the referenced files and requirement exist.

```yaml
id: UT-SIZE-001
kind: unit
revision: 1
title: Metric paper
requirements: [REQ-PAP-001]
setup: Use the metric fixture.
source: test/size.test.mjs
contracts: [docs/detailed_design/dimensions.md]
mandatory: true
```

Task checks are mandatory by default. Optional `spec_revisions` pin the governing specs. A case may specify a `release`. A separate `scope` of `release` or `experiment` keeps a procedure out of the task matrix. Markdown manual tables use one ID per row. In the native README, use a level-two heading beginning with the unit or integration ID and a middle dot. List every requirement ID explicitly on the first nonempty line. The first linked source under `test/`, `tools/` or `ci/` identifies the entry point.

Run `dotvibe test prepare UT-SIZE-001 --run size-001 --target-version VER-A` on the intended candidate. Use a unique run ID. Perform the procedure independently. Edit the new private `runs/size-001/result.yaml` in the worker home. Preserve generated inputs. Set the actual finish time in UTC and use `PASS`, `FAIL` or `BLOCKED`. Record observations and matching evidence. This fragment assumes the file contains the single UTF-8 line shown in `actual` with a final LF. Use the real bytes, dates and retention policy.

```yaml
observations:
  - expected: The metric fixture matches.
    actual: Observed the expected size.
    evidence_ids: [size-proof]
evidence:
  - id: size-proof
    file: proof.txt
    size: 28
    sha256: ccc9636e0db9c175fe7271f5b3d7bb52a2e6dac7bc1b598f5e05381a3e8c8e87
    expires_at: "2026-12-20T08:00:00Z"
```

Keep evidence files beside the report. Run `dotvibe test record UT-SIZE-001 --run size-001` before changing the candidate. A successful import creates `trace/results/size-001.yaml` with the original definition and verified metadata. Read it with `dotvibe test show UT-SIZE-001 --run size-001 --json`. A different report needs a new run ID. No command in this sequence executes a test script or grants approval.

Authenticated reads use `GET /v1/tests/{id}`, `GET /v1/tests/{id}?run={run}` and `GET /v1/coverage` with optional `requirement` and `release` filters. The unfiltered view shows the latest result per case across versions. Select a release to restrict both registrations and results. The matrix includes active requirements with no tests, their distinct blockers, the available history and a review digest. Count a Git summary and a native receipt once when the run, case, repository, code revision, knowledge revision and result agree. A release named in the summary must also match. Prefer the receipt's evidence metadata. Keep distinct attempts, disagreements and unmatched summaries visible. A summary alone cannot validate a requirement. Project and spec counts include each active requirement once. Search narrows the visible rows only. [ADR-20](../arch/adr-20-evidence.md) describes the limitations.

## Backlog and prototype records

`version_order` determines the order of release groups, including the unscheduled group. `ranks` maps ticket IDs to numeric ranks. The current `target_version` on the ticket determines its group. `immediate` is an ordered list of unique open ticket IDs. Render those tickets only once, above all groups, while retaining their stored ranks and usual priorities. Closing a ticket removes it from the immediate list.

A move supplies the expected backlog revision and an anchor ticket. Reject a stale revision with a conflict and return the refreshed order. Commit the new rank and any changed target version together. Resolve ties by stable ID. Require the complete group before reordering. Personal filters affect presentation only.

On a manual prototype, record the original workflow revision and stage for later restoration. Persist the base object ID, work branch and selected worker. Keep the absolute path local. A spec proposal references its source ticket and observations. Abandonment saves the decision without removing files. Integration rechecks the target and proposed head, then records which experimental changes reached the reviewed candidate. Changes to either revision invalidate affected checks.

## Example published manifest

```yaml
id: VER-210
name: "2.1"
state: published
published_at: "2026-12-21T09:00:00Z"
candidate: CAND-210-03
revisions:
  source: {repository: app, oid: "<full-source-oid>"}
  knowledge: {repository: app-docs, oid: "<full-knowledge-oid>"}
delivered_tickets: [DV-042, DV-043]
specs:
  - {id: SPEC-EVT-001, revision: 1}
  - {id: SPEC-REL-001, revision: 1}
integration_records: [LINK-042, LINK-043]
test_runs: [RUN-210-13, RUN-210-14]
approvals: [REVIEW-210-03]
```

This example illustrates a future outcome after blockers are resolved. It is separate from the simulation. Replace angle-bracket placeholders with verified IDs and record the disposition of all required checks before publication. In Embedded mode one commit can contain code and knowledge. Later evidence references the candidate and stays outside the hash of the inputs it validates.

## Event transitions

The [release fixture](../../examples/release.yaml) illustrates a Friday rule. The workflow already defines `validation`. When editing the example, select one alternative trigger to replace the primary rule.

- **Occurrence.** Key a scheduled occurrence by project, workflow revision, column and nominal UTC time. Give a manual command its own stable ID. Reusing an ID with different content produces a conflict.
- **Visit.** Key a visit by project, ticket, stage and entry ID. Allow one exit per visit even when two occurrences arrive together.
- **Decision.** Verify the visit and expected revision. Record the reason for a denial and leave that visit open. On acceptance, write the exit, durable event and any new work in one local transaction. Retry with the same work key.
- **Remote effects.** A lost response can hide a successful publication, PR or deployment. Find and verify the external resource before retrying. Pause for reconciliation when evidence is missing. A local SQLite transaction cannot guarantee exactly-once execution across machines.
- **Coordination.** One clock publishes decisions. Only the assigned worker may consume work. Without a shared arbiter, designate a single issuer, stop it before transfer and block recovery during a partition. Uncoordinated Git clients cannot guarantee exclusive execution.

## Proposed read contracts

| Request | Response |
|---|---|
| `GET /v1/specs/{id}?version=VER-210` | Text, breadcrumb, children, revision and status |
| `GET /v1/links/{id}?scope=subtree` | Deduplicated links, direction and provenance |
| `GET /v1/architecture?root=BLK-CORE` | Direct children, projected interfaces and detail links |
| `GET /v1/interfaces/IF-04` | Contract, history, blocks, requirements and tests |
| `GET /v1/versions/{id}/readiness` | Plan, candidate, checks and blockers by ticket |
| `GET /v1/commits/{repo}/{oid}` | Commit details, multiple references and integration records |
| `GET /v1/backlog?assignee=me` | Visible tickets in shared order, assignment source and backlog revision |

Check access to every target before returning results, including aggregates. [IF-01 and IF-04](../arch/catalog.md) cover event preview and activation. Breaking changes require a new major contract version and a migration list for affected consumers. Optional additions are safe when existing clients tolerate unknown fields.

US English is the canonical source. The UI can request a translation by locale, source ID and source revision. Missing or stale translations show the current English text and a status notice. Local formatting never changes stable keys, stored UTC timestamps or enum values. Translated views share the same underlying records.

## Division of work

| Deterministic core | Agent proposal subject to review | Project tools and sources |
|---|---|---|
| Identities, links, hierarchies, index and views | Suggest blocks and relationships from verifiable references | Source code, OpenAPI, Protobuf, bus schemas and headers |
| Eligibility, events and release rules | Propose decomposition, wording and impact analysis | Git, hosting provider, CI and hardware |
| Missing fields, expired evidence and contract changes | Draft tests and explain failures | Test frameworks and execution reports |

Assess documentation completeness by expected fields, source references, revisions and validation. The record owner reviews the meaning. Structural checks alone cannot reveal an omitted component.

## Artifact storage · DD-ART-001

[Requirements](../specs/artifacts.md) · [Retention example](../../examples/retention.yaml)

The local runner owns artifact storage. The daemon accepts opaque IDs and resolves paths internally. Never use a ticket ID or original filename as a path. Store payloads at `<worker-root>/<run-id>/<artifact-id>/payload.ext`. Each artifact has a distinct lifecycle. The retained copy must survive worktree removal. For temporary clones, prefer an independent user directory so deleting the clone leaves evidence intact.

1. Resolve each selection beneath the allowed run output directory. Reject traversal and links outside it. Check actual media type, size and quota, then stream into a private temporary file.
2. Compute SHA-256, close the copy, rename it atomically and record metadata. After a crash reconcile temporary files, orphaned payloads and references without content. Preserve the originals.
3. Persist only the shareable reference in the result or message. Keep bytes and machine paths separate. Worktree cleanup waits for collection or a recorded failure.
4. For overlapping uses, select the latest permitted deadline across purposes and approved extensions. Derivatives inherit the source deadline. Configuration changes require an explicit decision before extending existing retention.
5. Check access, expiration and integrity before serving content. Support byte ranges for video. Store verdicts and IDs of reviewed files separately from payloads. Give replacement evidence a new ID linked to the prior item.
6. Deny reads when the deadline arrives. Delete payloads and controlled shared copies, retrying at startup. Rebuilding the index must preserve the expired state.

### Reading and extending retention

| Proposed local operation | Expected effect |
|---|---|
| `GET /v1/runs/{id}/artifacts` | Filtered references, availability, purpose and expiration |
| `GET /v1/artifacts/{id}/content` | Authorized stream or video range. Return 403 for denied access, 410 for expiration or 503 for an unavailable worker. |
| `POST /v1/artifacts/{id}/extend` | New deadline, reason, expected revision, authorization and idempotency key |
| `dotvibe artifact list --ticket DV-043` | Same selection for an authorized agent |
| `dotvibe artifact read ART-043-01` | Read the authorized item within scope. External publication requires a separate action. |

In Embedded mode, `.vibe/.gitignore` contains `/.local/`. Doctor verifies that Git ignores the directory and tracks no files in it. On failure, switch to a private location outside the repository and warn. Ignore rules cannot block forced adds or untrack existing files. Publish from an explicit path list that excludes caches. CI can reject accidentally committed artifact binaries.

```mermaid
flowchart TD
  R["Failure or review request"] --> C["Collect before cleanup"]
  C --> L["Private local file"]
  C --> M["Ticket reference"]
  M --> V{"Authorized and current?"}
  L --> V
  V -->|Yes| P["Review or agent read"]
  V -->|No| F["Explain and offer recapture"]
  L --> D["Retention expires"]
  D --> S["Close access and purge"]
  S --> H["Keep history"]
```
