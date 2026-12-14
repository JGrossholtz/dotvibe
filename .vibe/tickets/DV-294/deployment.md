# Define what Deploy does in Print Studio

December 14, 2026 · [DV-294](ticket.md) · Proposed addition for new print projects. All linked specification revisions keep their IDs. Earlier projects stay on their original routes.

## Owner experience

Open **Route & agents** to find the deployment folder and see the sequence before starting work. Edit `deployment/plan.yaml` and its modules locally. An example change is to add an extra check for the largest allowed margin. A dry inspection reads the plan without executing the code.

After the functional decision and local Merge, open **Review deployment**. Show the real target, previous revision, new commit, ordered steps and read-only script sources. Only an explicit local decision starts these steps. Show the result of each. Explain what stopped and what to do next. Verify the destination before Done. A new review is required for a changed plan or failed script.

## Proposed deltas

- DV-FLOW-01 through DV-FLOW-03, DV-FLOW-05, DV-FLOW-06 and DV-UI-03 · A deployment is a manual gate with ordered actions configured for the project. Expose both the initial plan and the results. Version 7 adds the plan. Versions 5 and 6 keep the earlier single local delivery action.
- DV-WRK-02, DV-NFR-02 and DV-NFR-04 · Pin the exact contents at approval. Treat the entire deployment folder as untrusted. Validate the structure and required files and show any blocker. Execute approved JavaScript in isolation. Keep private settings, provider sessions, ticket text and host commands outside the script interface. Reject unsupported destinations, aliases, links and unrecognized fields.
- DV-NFR-05, REQ-TRC-003 and REQ-TRC-004 · Bind the receipt to the candidate, owner, worker, reviewed plan, steps, script digests, timestamps and observed outcomes. Keep unsuccessful attempts. Invalidate stale decisions even if the script name stays the same. Never infer delivery from an exit code alone. Check the real destination ref and distinguish recovery of an existing effect from an explicit retry.

The sample uses a local Git handoff. No external push, service rollout or release acceptance follows from this proposal. See [ADR-32](../../docs/arch/adr-32-deployment-plan.md).
