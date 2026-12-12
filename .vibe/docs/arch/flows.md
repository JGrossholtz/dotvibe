# dotvibe architecture and workflows

Design 0.5 · December 12, 2026 · Editable Mermaid diagrams

## 1. Distributed architecture

```mermaid
flowchart TB
  Remote["Future web or mobile viewer"]
  Relay["Optional live relay"]
  subgraph GH["GitHub shared state"]
    K["Knowledge repository"]
    S["Source repository and CI"]
    K <-->|"IDs, PRs and revisions"| S
  end
  Remote -->|"GitHub API"| GH
  Remote -.-> Relay
  subgraph A["Developer worker"]
    V1["Local viewer and CLI"] <--> D1["Daemon A"]
    D1 --> C1["Claude Code or Codex"]
    D1 --> W1["Code and knowledge roots"]
  end
  subgraph B["Build and test worker"]
    V2["Local viewer"] <--> D2["Daemon B"]
    D2 --> C2["Agents, scripts and hardware"]
    D2 --> W2["Code and knowledge roots"]
  end
  D1 <-->|"Git and API"| GH
  D2 <-->|"Git and API"| GH
  D1 -.->|Outbound| Relay
  D2 -.->|Outbound| Relay
```

Code and knowledge may share a repository. External Local keeps knowledge on one machine, outside the remote viewer's scope. Local work needs no relay.

## 2. Daemon internals

```mermaid
flowchart TB
  UI["Local viewer"] <--> API["Local API and event bus"]
  CLI["dotvibe CLI"] <--> API
  API --> WF["Workflow engine"]
  API --> PM["Project manager"]
  WF <--> KM["Knowledge and ticket store"]
  WF --> SCH["Scheduler and worker manager"]
  PM --> WS["Workspace manager"]
  SCH --> WS
  SCH --> CTX["Context builder"]
  CTX --> KM
  CTX --> RUN["Agent runner"]
  SCH --> RUN
  WS --> G["Git CLI"]
  WF <--> GH["GitHub adapter"]
  RUN --> C["Claude CLI or SDK"]
  RUN --> X["Codex CLI or App Server"]
  RUN --> ACT["Scripts and actions"]
  RUN --> EV["Runtime event store"]
  EV --> API
  KM --> ART["Artifact manager"]
  EV -.-> REL["Future relay"]
```

## 3. Setup and configuration

```mermaid
flowchart TD
  A["dotvibe init"] --> B["Detect OS, repository and tools"]
  B --> C{"Missing dependencies?"}
  C -->|Yes| D["Offer installation and sign-in"]
  D --> E["Choose storage"]
  C -->|No| E
  E --> F["Embedded"]
  E --> G["External Git"]
  E --> H["External Local"]
  F --> I["Create or reuse knowledge root"]
  G --> I
  H --> I
  I --> J["Choose workflow and agents"]
  J --> K["Set paths and worker capabilities"]
  K --> L["Run Doctor and review the plan"]
  L --> M{"Valid?"}
  M -->|No| K
  M -->|Yes| N["Confirm and apply setup"]
  N --> O["dotvibe start"]
```

## 4. Extended ticket workflow

This example includes optional design and deployment stages. The [bootstrap workflow](../../workflow.yaml) uses manual integration and ends after merge.

```mermaid
flowchart TD
  B["Backlog"] --> S["Spec and questions"]
  S --> A["Architecture and design"]
  A --> D["Development"]
  D --> T["Testing"]
  T -->|Fail| D
  T -->|Pass| I["Independent review"]
  I -->|Changes| D
  I -->|Ready| V["Human validation"]
  V -->|"Code changes"| D
  V -->|"Spec changes"| S
  V -->|Approved| M["Merge"]
  M -->|"Partial merge"| P["Merge pending"]
  P -->|Reconcile| M
  M -->|"All PRs merged"| R["Deploy"]
  R -->|"Success evidence"| X["Done"]
  R -->|Failure| Z["Blocked pending recovery"]
```

A run may pause for input at any stage. Run status is independent of the current column. Valid statuses include `queued`, `running`, `waiting_input`, `paused`, `failed`, `blocked` and `completed`. The engine validates transition requests before updating `stage`.

## 5. Creating and running a standard ticket

```mermaid
sequenceDiagram
  actor U as Developer
  participant V as Viewer
  participant D as Daemon
  participant G as Git and GitHub
  participant A as Agent CLI
  U->>V: Add task with prompt, priority, target and files
  V->>D: createTicket with idempotency key
  D->>G: Check base and prepare knowledge branch when applicable
  D->>D: Prepare worktrees through workspace manager
  D->>G: Publish ticket and draft PR when a diff exists
  D-->>V: Card and provisioning state
  D->>D: Verify worker, lock, workflow revision and gates
  D->>A: Start with spec context and ticket
  loop During the run
    A-->>D: Normalized events
    D-->>V: Local stream
  end
  alt Blocking question
    A->>D: Ask a ticket question
    D-->>V: waiting_input
    U->>V: Answer
    V->>D: Durable message
    D->>A: Resume or start another turn
  else Result
    A->>D: completeStage with evidence
    D->>D: Verify exit criteria
    D->>G: Commit, push and publish state if applicable
    D-->>V: Confirm transition or explain the error
  end
```

## 6. Manual takeover with a native agent

```mermaid
sequenceDiagram
  actor U as Developer
  participant V as Viewer
  participant D as Daemon
  participant A as Autonomous agent
  participant I as Interactive agent
  U->>V: Take over with Claude Code or Codex
  V->>D: takeover(ticket)
  D->>A: Request checkpoint and stop
  A-->>D: Confirm stopped process and saved state
  D->>D: Verify exclusive access and keep workspace
  D->>I: Open native session with context and CLI
  U->>I: Prompts, corrections and questions
  I->>D: Send messages and results through CLI
  D-->>V: Update conversation
  U->>V: Return to workflow
  V->>D: release(ticket)
  D->>D: End session and inspect diff and gates
  D-->>V: Resume automation or wait for approval
```

If a runner cannot pause reliably, stop the run and preserve a checkpoint.

## 7. Editing the workflow

```mermaid
flowchart TD
  U["Visual editor"] --> B["YAML draft"]
  P["Claude Code or Codex prompt"] --> B
  F["File edit"] --> B
  B --> V["Validate schema, graph and access"]
  V -->|Invalid| E["Explain errors"]
  E --> B
  V -->|Valid| D["Review diff and active ticket impact"]
  D --> A{"Approved?"}
  A -->|No| B
  A -->|Yes| C["Commit immutable snapshot"]
  C --> N["New tickets use new revision"]
  C --> O["Active tickets keep pinned revision"]
  O --> M["Migrate explicitly if needed"]
```

## 8. Transferring work between machines

```mermaid
sequenceDiagram
  participant A as Worker A
  participant G as Git and GitHub
  participant B as Worker B
  A->>A: Finish work and verify evidence
  A->>G: Publish checkpoint, heads and stage
  G-->>A: Confirm publication
  A->>A: Stop agent and release local mutex
  Note over A,B: The owner explicitly transfers the assignment
  B->>G: Fetch assignment and published state
  B->>B: Verify worker, capabilities, refs and access
  B->>B: Rebuild worktree and context from checkpoint
  B->>B: Start the next stage
```

Require confirmation that the old run stopped before starting on another worker. Automatic distributed claims remain out of scope for the first collaborative release.

## 9. Waiting for an event

```mermaid
flowchart TD
  Date["Fixed date"] --> O["Identified occurrence"]
  Rec["Recurrence"] --> O
  Manual["Manual command"] --> O
  O --> P{"Eligible ticket?"}
  P -->|No| A["Wait and show reason"]
  P -->|Yes| B{"Open stage visit?"}
  B -->|No| R["Return previous decision"]
  B -->|Yes| C["Reserve and log"]
  C --> D["Next workflow stage"]
```

## 10. From requirement to delivery

```mermaid
flowchart TD
  S["Parent spec"] --> F["Child spec"]
  F --> E["Requirement"]
  E --> A["Block and interface"]
  E --> T["Tickets"]
  E --> U["Required tests"]
  T --> G["Integrated commits"]
  G --> C["Identified candidate"]
  A --> C
  U --> P["Candidate evidence"]
  C --> P
  P --> V{"Checks passed?"}
  V -->|Yes| M["Published manifest"]
  V -->|No| N["Outstanding gaps"]
```

A commit can refer to multiple tickets and specs. The release manifest records the revisions actually delivered. See the [two-level component diagram](catalog.md).

## 11. Manual prototype

```mermaid
flowchart TD
  A["New prototype ticket"] --> W["Open isolated worktree"]
  B["Existing task"] --> H["Stop automation and save workflow"]
  H --> W
  W --> E["Edit, build and record observations"]
  E -->|"Optional"| S["Draft a spec proposal"]
  S --> R["Separate document review"]
  E --> D{"Keep code?"}
  D -->|Undecided| E
  D -->|No| X["Abandon and retain history"]
  X -->|Reopen| W
  D -->|Yes| C["Select changes and refresh target"]
  C --> G{"Candidate checks passed?"}
  G -->|No| F["Resolve or resume normal workflow"]
  F --> C
  G -->|Yes| M["Integrate reviewed candidate"]
```

A spec proposal can survive an abandoned trial. Closing a prototype and removing the worktree are independent decisions. Integration alone does not establish delivery.

## 12. Choosing the next task

```mermaid
flowchart TD
  A["Free worker slot"] --> B["Scan Immediate queue"]
  B --> C{"Eligible ticket?"}
  C -->|Yes| R["Reserve on selected worker"]
  C -->|No| D["Scan releases by order and rank"]
  D --> E{"Eligible ticket?"}
  E -->|Yes| R
  E -->|No| F["Wait and show blockers"]
  R --> V{"Revision still current?"}
  V -->|No| B
  V -->|Yes| X["Start allowed action"]
```

Scan each queue in order, recording why a ticket was skipped. Release stale reservations before rescanning. Do not interrupt a running task or start a manual prototype. **My tickets** filters the viewer only.

## 13. Implementation context after a failed test

```mermaid
flowchart TD
  D["Implement and checkpoint"] --> T["Run deterministic tests"]
  T -->|Fail| B{"Compatible session?"}
  B -->|Yes| R["Resume with failure evidence"]
  B -->|No| F["Verify handoff and start fresh"]
  R --> D
  F --> D
  T -->|Pass| I["Fresh independent review"]
  I -->|Changes| B
  I -->|Ready| H["Human decision on candidate"]
```

A missing or stale handoff that cannot be rebuilt pauses recovery. A reviewer receives the approved requirements, candidate diff and verifiable results. Keep the implementation conversation private. See the [context policy](../specs/context.md).

## 14. Standard workflow outcomes in the editor

```mermaid
flowchart TD
    B["Backlog"] -->|Start| S["Specification"]
    S -->|Approved| D["Design"]
    D -->|Completed| I["Implementation"]
    I -->|Completed| T["Tests"]
    T -->|Passed| R["Code review"]
    T -->|Failed| F["Fix"]
    F -->|Completed| T
    R -->|Changes requested| F
    R -->|Ready| V["Human approval"]
    V -->|Rejected| F
    V -->|Revise spec| S
    V -->|Approved| M["Merge"]
    M -->|Merged| Z["Done"]
    V -->|Abandon| X["Abandoned"]
    F -->|Abandon| X
```

The [editable graph](../../../dotvibe.html#workflow) uses the same outcome keys as the [workflow file](../../workflow.yaml). A loop is valid when a reachable exit exists and the retry limits are finite.
