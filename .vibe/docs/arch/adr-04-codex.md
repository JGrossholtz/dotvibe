# ADR-04 · A supervised Codex CLI process

**Proposed on December 13, 2026 for DV-222 and DV-227.** The adapter must pass real provider trials before acceptance. Keep the runner boundary in [IF-03](catalog.md#if-03--work-session).

## Decision to evaluate

Launch the installed Codex CLI in [App Server mode](https://learn.chatgpt.com/docs/app-server#protocol) over private standard streams for one turn at a time. Close the process between turns. Keep a reusable conversation's native thread ID in the worker database. Use an ephemeral thread for a standalone read-only question.

The [non-interactive CLI](https://learn.chatgpt.com/docs/non-interactive-mode#make-output-machine-readable) is simpler for scripts. App Server lets the client check the resolved model, provider, policy, working directory and instruction sources before submitting input. It also exposes a [turn interrupt](https://learn.chatgpt.com/docs/app-server#interrupt-a-turn). This choice adds a request state machine and compatibility tests for each CLI version.

## Boundary

- Require an assigned worktree, pinned analysis profile, local model allowlist and explicit owner grant. Preview the intended provider, model, input digest, instructions and access. Keep secrets in the provider's own dedicated local home. Never infer authorization from a detected executable, registry name or model listing.
- Use [ADR-18](adr-18-local-actions.md) isolation. Mount an empty read-only workspace. Supply the reviewed text, approved instructions and any explicitly granted [project tools](#scoped-project-tools). Provide a private Codex home outside Git. A separately enabled online provider needs network access for inference. Its generated commands get no network access. Disable shell execution, extensions, hooks and additional agents. Refuse unapproved tools, unexpected instruction sources, unsafe policies, model mismatches and rerouting.
- Compare the approved model with the server's catalog and resolved thread settings. A successful response proves only the reported settings. Any server-side reroute invalidates the run. Never complete a workflow stage from a process exit.
- Publish ordered, ticket-scoped lifecycle events and the checked final response. Omit raw protocol frames, environment, handles, reasoning, tokens and provider diagnostics from the public stream. Ask the server to interrupt, terminate an unresponsive process and release its slot only after exit. Preserve an uncertain reservation after a daemon crash.

## Compatibility observations

The installed 0.145.0 schema exposes `readOnly` and `networkAccess`. Its generated schema omits the optional restricted read roots described by the current [turn documentation](https://learn.chatgpt.com/docs/app-server#sandbox-read-access-readonlyaccess). Keep filesystem restrictions outside the runner.

An isolated local probe used an empty account and disabled the network. Initialization succeeded. The server returned a model catalog even without a signed-in account. Starting an empty ephemeral thread reported a read-only sandbox, no network for commands, no instruction sources and the selected provider. No turn was sent. Repeat AG-222 and AG-227 with an authorized account to verify inference, interruption and native resumption. macOS, Windows, other providers and interactive takeover need their own checks.

## Resolve the model on the selected installation

The same account in two isolated empty provider homes returned one visible model with CLI 0.145.0 and nine with CLI 0.177.4 on December 13, 2026. The latter exposed Sol and Astra. This observation applies to that account and date. The shell's default executable differed from the newer installed CLI.

[T3 Code's CLI settings](https://github.com/pingdotgg/t3code/blob/109a18efeff56d606b9a11306affc1679f074ee0/docs/user/providers-codex.md#setup) allow a specific binary and home. Its [provider](https://github.com/pingdotgg/t3code/blob/109a18efeff56d606b9a11306affc1679f074ee0/apps/server/src/provider/CodexProvider.ts#L519-L535) follows catalog cursors and [uses the model slug](https://github.com/pingdotgg/t3code/blob/109a18efeff56d606b9a11306affc1679f074ee0/apps/server/src/provider/CodexProvider.ts#L350-L355). Use the same discovery principles in dotvibe. Keep profile declarations separate from account access.

Read [model/list](https://learn.chatgpt.com/docs/app-server#list-models-modellist) until exhausted, reject cursor cycles and hidden entries, and compare the exact slug against the worker allowlist. Check the resolved thread again before sending input. Models can change with the login, client or server. Preserve the selected binary, version and account file identity in the local grant digest. Never scan for a different executable after a refusal. A read-only local login mount avoids copying credentials and excludes personal configuration. Renew a stale login outside the worker.

## Keep the discussion bound to a single thread

For [DV-227](../../tickets/DV-227/ticket.md), the first reviewed turn creates a persistent thread. Subsequent requests [resume that exact thread](https://learn.chatgpt.com/docs/app-server#start-or-resume-a-thread) by its worker-private identifier. Omit developer instructions and prior messages on a compatible resume. Request the same model, provider, read-only scope and empty working directory. Check the returned identifier against the local claim before sending any text. If the thread cannot be verified, keep the input pending for reconciliation.

A discussion must return one structured question with optional suggestions or one proposed revision with no suggestions. A standalone ask still accepts only a message. Neither output can approve a ticket. The provider may retain private thread data on the worker. A public ticket contains only checked contributions and references.

## Scoped project tools

[ADR-36](adr-36-ticket-source-access.md) extends the text-only boundary for authorized project ticket turns. The runner still receives an empty workspace. The worker now handles specific tool requests for source lookup and reviewed Spec drafts.
