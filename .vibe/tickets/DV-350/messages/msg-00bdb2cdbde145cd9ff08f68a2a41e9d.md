---
id: msg-00bdb2cdbde145cd9ff08f68a2a41e9d
ticket: DV-350
kind: handoff
author: agent:codex
stage: dev
at: '2026-12-16T15:18:51+00:00'
---

Candidate 0a8795ebee019ce97dc1137cf86452b91855f377. Sol exposed workspace_shell through Codex code mode. A local Responses fixture with CLI 0.178.0 reproduced the disabled host and the missing executable. No raw live reply was retained. The transport now checks the bundled host identity and binds it read-only for requests with project tools. Shell execution stays in the worker.

Before the fix, the offline resume fixture paused again. After the fix, four DV-346 and DV-350 tests PASS at this revision. On the combined build 41d7872454abad9fd91a1db4d8fb80bfba7cd343, the installed CLI in Bubblewrap called the fixture worker and received its synthetic result with and without a fake login descriptor. No account or real model was used. The packaged preview restarted on the same paused checkpoint with the same branch, SHA, model and scope. No reset or automatic retry.

Independent AG-350 and live inference NOT RUN. The owner can explicitly resume the first pass in Project init. Check tool activity and review the resulting source citations. No approval or merge.
