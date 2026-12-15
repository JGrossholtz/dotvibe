---
id: msg-c654ccd9455842acb067d1c0cdc83afe
ticket: DV-323
kind: handoff
author: agent:codex
stage: dev
at: '2026-12-15T08:34:07+00:00'
---

The optional post-merge route records human test evidence before Deploy. Keep failed tests at the checkpoint for investigation. The standard routes can still run Global tests before validation.

The product build, structural validation and all seven guided route tests passed. The focused case covers workflow publication in a disposable repository, manual merge, missing and stale evidence, failure and deployment confirmation. AG-323 independent acceptance and live project tests were not run. The project owner still reviews and publishes the local draft.
