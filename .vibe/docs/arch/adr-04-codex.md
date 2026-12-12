# ADR-04 · A supervised Codex CLI process

**Proposed on December 13, 2026 for DV-222 and DV-227.** The adapter must pass real provider trials before acceptance. Keep the runner boundary in [IF-03](catalog.md#if-03--work-session).

## Decision to evaluate

Launch the installed Codex CLI in [App Server mode](https://learn.chatgpt.com/docs/app-server#protocol) over private standard streams for one turn at a time. Close the process between turns. Keep a reusable conversation's native thread ID in the worker database. Use an ephemeral thread for a standalone read-only question.

The [non-interactive CLI](https://learn.chatgpt.com/docs/non-interactive-mode#make-output-machine-readable) is simpler for scripts. App Server lets the client check the resolved model, provider, policy, working directory and instruction sources before submitting input. It also exposes a [turn interrupt](https://learn.chatgpt.com/docs/app-server#interrupt-a-turn). This choice adds a request state machine and compatibility tests for each CLI version.

## Boundary

- Require an assigned worktree, pinned analysis profile, local model allowlist and explicit owner grant. Preview the intended provider, model, input digest, instructions and access. Keep secrets in the provider's own dedicated local home. Never infer authorization from a detected executable, registry name or model listing.
- Use [ADR-18](adr-18-local-actions.md) isolation for a text-only process. Mount an empty read-only workspace. Supply only the reviewed text and approved instructions. Provide a private Codex home outside Git. A separately enabled online provider needs network access for inference. Its generated commands get no network access. Disable shell execution, extensions, hooks and additional agents. Refuse tool use, unexpected instruction sources, unsafe policies, model mismatches and rerouting.
- Compare the approved model with the server's catalog and resolved thread settings. A successful response proves only the reported settings. Any server-side reroute invalidates the run. Never complete a workflow stage from a process exit.
- Publish ordered, ticket-scoped lifecycle events and the checked final response. Omit raw protocol frames, environment, handles, reasoning, tokens and provider diagnostics from the public stream. Ask the server to interrupt, terminate an unresponsive process and release its slot only after exit. Preserve an uncertain reservation after a daemon crash.

## Compatibility observations

The installed 0.145.0 schema exposes `readOnly` and `networkAccess`. Its generated schema omits the optional restricted read roots described by the current [turn documentation](https://learn.chatgpt.com/docs/app-server#sandbox-read-access-readonlyaccess). Keep filesystem restrictions outside the runner.

An isolated local probe used an empty account and disabled the network. Initialization succeeded. The server returned a model catalog even without a signed-in account. Starting an empty ephemeral thread reported a read-only sandbox, no network for commands, no instruction sources and the selected provider. No turn was sent. Repeat AG-222 and AG-227 with an authorized account to verify inference, interruption and native resumption. macOS, Windows, other providers and interactive takeover need their own checks.
