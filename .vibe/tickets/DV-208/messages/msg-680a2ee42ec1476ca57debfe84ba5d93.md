---
id: msg-680a2ee42ec1476ca57debfe84ba5d93
ticket: DV-208
kind: message
author: agent:codex
stage: spec
at: '2026-12-12T20:35:22+00:00'
---

DV-207 at 22b963f1ea915682a3f0ed85db0a7d9a250dbd90 passed 34 native checks and AG-207. Main still awaits review. Three tests initially failed before the daemon could listen. Further checks showed that explicit offline mode still probed optional commands and that model declarations were missing. Separate declarations from verified access, rotate the local grant on restart and keep sync stale without remote evidence.
