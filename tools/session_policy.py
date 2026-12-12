"""Pure session selection for SPEC-CTX-001. No agent, Git, or network calls."""

from __future__ import annotations

import argparse
import json
from dataclasses import asdict, dataclass, fields, replace

REVIEW_INPUTS = (
    "approved_criteria", "approved_decisions", "related_contracts",
    "candidate_diff", "permitted_source", "test_evidence",
)


@dataclass(frozen=True)
class Workspace:
    base_revision: str
    candidate_revision: str
    knowledge_revision: str
    tracked_digest: str  # Include staged and unstaged changes.
    untracked_digest: str


@dataclass(frozen=True)
class Binding:
    project: str
    ticket: str
    worker: str
    repository: str
    worktree: str
    runner: str
    role: str
    provider: str
    model: str
    workflow_revision: str
    instruction_digest: str
    allowed_context: str  # Fingerprint of the effective context policy.
    allowed_tools: str    # Fingerprint of the effective tool permissions.
    workspace_state: Workspace
    agent_id: str
    profile_revision: str
    session_group: str
    context_id: str


@dataclass(frozen=True)
class Checks:
    # Each assertion comes from the daemon. Unknown conditions fail closed.
    exclusive: bool = False
    process_reconciled: bool = False
    workspace_verified: bool = False
    checkpoint_ready: bool = False
    first_visit: bool = False
    resume_available: bool = False
    handoff_verified: bool = False
    review_scope_enforced: bool = False


@dataclass(frozen=True)
class Decision:
    mode: str
    reason: str
    inputs: tuple[str, ...] = ()


def complete(binding: Binding) -> bool:
    values = asdict(binding)
    workspace = values.pop("workspace_state")
    return (isinstance(binding.workspace_state, Workspace)
            and all(isinstance(v, str) and v.strip()
                    for v in (*values.values(), *workspace.values())))


def decide(policy: str, current: Binding | None, checks: Checks,
           previous: Binding | None = None) -> Decision:
    """Return a launch recommendation. A decision never authorizes a transition."""
    if policy == "none":
        return Decision("none", "no_agent_stage")
    if policy not in ("fresh", "resume_if_compatible", "fresh_independent"):
        return Decision("pause", "unknown_policy")
    if not checks.process_reconciled:
        return Decision("pause", "process_uncertain")
    if not checks.exclusive:
        return Decision("pause", "access_not_exclusive")
    if not checks.checkpoint_ready:
        return Decision("pause", "checkpoint_pending")
    if not checks.workspace_verified or not current or not complete(current):
        return Decision("pause", "unverified_state")
    if policy == "fresh_independent":
        if current.role != "reviewer" or not checks.review_scope_enforced:
            return Decision("pause", "review_scope_unavailable")
        return Decision("fresh_independent", "isolated_review", REVIEW_INPUTS)
    if current.role == "reviewer":
        return Decision("pause", "independent_review_required")
    if policy == "fresh" or checks.first_visit:
        reason = "explicit_fresh" if policy == "fresh" else "first_visit"
        return Decision("fresh", reason, ("current_role_context",))

    # Never infer the prior binding from a runner's most recent session.
    if not previous:
        reason = "no_bound_session"
    else:
        mismatch = next((f.name for f in fields(Binding)
                         if getattr(current, f.name) != getattr(previous, f.name)), None)
        if mismatch:
            reason = "changed_" + mismatch
        elif not checks.resume_available:
            reason = "resume_unavailable"
        else:
            return Decision("resume", "compatible", ("verified_updates",))

    if not checks.handoff_verified:
        return Decision("pause", "handoff_unverified")
    return Decision("fresh", reason, ("current_role_context", "verified_handoff"))


def examples() -> dict[str, Decision]:
    """Synthetic inputs for the failed test in .vibe/examples/context.yaml."""
    workspace = Workspace("a" * 40, "b" * 40, "c" * 40, "clean", "empty")
    dev = Binding("dotvibe-demo", "DV-043", "worker-a", "dotvibe-demo", "tree-43",
                  "example-runner", "implementation", "example-provider", "example-model",
                  "workflow-v1", "instructions-v1", "dev-context", "dev-tools", workspace, "developer", "1", "implementation", "ctx-example")
    ready = Checks(exclusive=True, process_reconciled=True, workspace_verified=True,
                   checkpoint_ready=True, resume_available=True)
    review = replace(dev, agent_id="reviewer", session_group="review", context_id="ctx-review", role="reviewer", allowed_context="review-only",
                     allowed_tools="read-only", instruction_digest="review-v1")
    return {
        "first_implementation": decide("resume_if_compatible", dev, replace(ready, first_visit=True)),
        "test_action": decide("none", None, Checks()),
        "fix_failed_test": decide("resume_if_compatible", dev, ready, dev),
        "new_worker": decide("resume_if_compatible", replace(dev, worker="worker-b"),
                             replace(ready, handoff_verified=True), dev),
        "review": decide("fresh_independent", review, replace(ready, review_scope_enforced=True), dev),
        "approval": decide("none", None, Checks()),
        "unknown_launch": decide("resume_if_compatible", dev, replace(ready, process_reconciled=False), dev),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="Print structured decisions.")
    args = parser.parse_args()
    cases = examples()
    if args.json:
        print(json.dumps({name: asdict(d) for name, d in cases.items()}, indent=2))
    else:
        print(f"{'Example':24} {'Mode':20} Reason")
        for name, d in cases.items():
            print(f"{name:24} {d.mode:20} {d.reason}")
