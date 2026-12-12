---
id: SPEC-ART-001
parent: SPEC-DOC-001
title: Test and review artifacts
revision: 2
status: draft
locale: en-US
---

# Test and review artifacts

When a test fails, the next agent needs access to its screenshots, videos, and reports. A review request should open the exact evidence the reviewer needs. Git stores the evidence record. The worker keeps the files for a limited time.

## REQ-ART-001 — Collect relevant evidence

Each stage specifies what to collect, when, and within which limits. Cover failures and requests for human review at a minimum. Capturing routine successes is optional. Store explicit attachments under the same policy. Compact result records remain usable with or without media.

Collect files before closing or cleaning up a worktree, including when a test exits with an error. Support images, videos, text reports, logs, and binary files. Warn about missing or incomplete captures. Preserve the original test failure separately from any collection error. Sensitive reports and derivatives inherit the source's restrictions.

## REQ-ART-002 — Store files outside Git and ticket records

Keep each artifact under a persistent worker and project directory outside temporary worktrees. In Embedded mode, the optional `.vibe/.local/artifacts/` path belongs to the persistent primary clone and requires a Git exclusion rule. For temporary clones or external projects, prefer an independent user directory such as `~/.dotvibe/artifacts/<project-id>/`. Branches and PRs exclude all media by default, regardless of size.

The compact manifest records the ID, ticket, test, run, purpose, revision, type, size, digest, worker, creation time, and expiration. Exclude absolute paths, signed URLs, and encoded content. Redact sensitive labels. The digest verifies an available file's integrity but cannot recover its contents.

## REQ-ART-003 — Present evidence to reviewers and agents

On a failed ticket or review request, show the reason, a thumbnail or preview, required evidence, and time remaining. Support image zoom, video playback and seeking, read-only text, and explicit access to an authorized copy. Comments can refer to a video timestamp. Record the IDs and digests of reviewed items with the decision.

An authorized agent can list ticket artifacts, read one by ID, and request a derivative suitable for its model. Limit working copies to the current assignment and remove them after use. Never forward files to an external provider automatically. Check the project, ticket, purpose, and provider policy for each request. If an agent cannot interpret a file, it must report that limitation.

## REQ-ART-004 — Set and extend retention

Configure retention at the project level and override it per stage. Proposed sample values are **7 days** after a captured success, **30 days** after failure, and **30 days** after a human review request. A day is 24 hours from the trigger in UTC. A later review request extends retention through its own deadline if the file still exists. Reading a file leaves its expiration unchanged.

Show `expires_at` on the ticket. Warn before expiration, offer a bounded extension, and log the actor, reason, previous deadline, and new deadline. A pending review cannot retain files indefinitely. If required evidence expires before a decision, request a new capture or test run. Keep earlier decisions in the history and flag unavailable evidence. A release policy may require evidence to remain accessible.

## REQ-ART-005 — Purge expired files and report failures

At expiration, deny new access and stop streams managed by the daemon. Delete originals, derivatives, thumbnails, temporary exports, and incomplete files during the next cleanup pass or at startup after downtime. Keep a compact deletion record. If deletion fails, block access, report the failure, and retry. User downloads remain outside dotvibe's control.

When storage fills up, remove expired items first. If space is still insufficient, report the capture failure. Preserve files within their retention window. Never delete a user's original working file or traverse paths outside managed storage.

## REQ-ART-006 — Support evidence on another machine

Distinguish **Available here**, **On another worker**, **Offline**, **Access denied**, **Missing**, **Corrupt**, and **Expired**. Syncing a manifest does not copy the files. In local mode, a reviewer can open the record on the owning worker. A remote agent can request the evidence or a test rerun according to project policy.

Teams can opt into temporary sharing through an online worker or private object storage with a deletion policy. Check access and expiration on every read. A temporary link must expire no later than its object. Expiring a link alone leaves the remote file in place. Access while the source machine is offline requires independent storage. Sharing is off by default.
