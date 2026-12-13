---
id: msg-1fabc490-6e0a-4c0b-8c22-be2411eeb6be
ticket: DV-204
author: agent:cli
stage: spec
at: "2026-12-13T05:15:14.704Z"
run_id: null
kind: message
---

The stacked candidate follows DV-202 at 0b7a3a115f05, DV-250 at bc48a2aa4af2 and DV-249 at e08e958bea01. Their native suites passed (20, 248 and 295 checks). AG-202 and AG-250 passed. AG-249 verified denials but still needs a human in the isolated exercise. Main integration, a review decision and any release remain pending under REQ-PLAN-006.

First, save a reproducible selection from two committed changes and reopen it without touching the trial. Then prepare the chosen changes on a separate clean branch, move the target, verify a conflict, resolve it and compare the candidate with the selection. Finally rerun the project check on that exact candidate, show stale evidence and the remaining review gates, and require an explicit choice to return to the standard workflow. Use temporary Git repositories and offline browser sessions. No real candidate will be approved or integrated.
