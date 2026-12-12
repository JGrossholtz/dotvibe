"""Synthetic policy checks. No runner or session store is needed."""

import json
import unittest
from dataclasses import asdict, fields, replace

if __package__:
    from .session_policy import Binding, Checks, REVIEW_INPUTS, Workspace, decide, examples
else:
    from session_policy import Binding, Checks, REVIEW_INPUTS, Workspace, decide, examples

RESUME = "resume_if_compatible"


class PolicyTests(unittest.TestCase):
    def setUp(self):
        tree = Workspace("base", "candidate", "docs", "staged+unstaged", "untracked")
        self.dev = Binding("project", "DV-043", "worker-a", "repo", "tree-a", "runner",
                           "implementation", "provider", "model", "workflow", "prompt",
                           "dev-context", "tools", tree, "developer", "1", "implementation", "ctx-example")
        self.ready = Checks(exclusive=True, process_reconciled=True, workspace_verified=True,
                            checkpoint_ready=True, resume_available=True)
        self.recovery = replace(self.ready, handoff_verified=True)
        self.reviewer = replace(self.dev, agent_id="reviewer", session_group="review", context_id="ctx-review", role="reviewer", allowed_context="review",
                                allowed_tools="read-only")
        self.isolated = replace(self.ready, review_scope_enforced=True)

    def test_same_context_recreated_checkout(self):
        new = replace(self.dev, worktree="same-path-new-registration")
        self.assertEqual(decide(RESUME, new, self.ready, self.dev).mode, "pause")
        result = decide(RESUME, new, self.recovery, self.dev)
        self.assertEqual((result.mode, result.reason), ("fresh", "changed_worktree"))

    def test_new_context_same_ticket_and_checkout(self):
        new = replace(self.dev, context_id="ctx-second")
        self.assertEqual(decide(RESUME, new, self.recovery, self.dev).reason, "changed_context_id")

    def test_examples(self):
        self.assertEqual({k: v.mode for k, v in examples().items()}, {
            "first_implementation": "fresh", "test_action": "none",
            "fix_failed_test": "resume", "new_worker": "fresh",
            "review": "fresh_independent", "approval": "none", "unknown_launch": "pause",
        })

    def test_new_ticket_ignores_existing_session(self):
        sibling = replace(self.dev, ticket="DV-044")
        result = decide(RESUME, sibling, replace(self.ready, first_visit=True), self.dev)
        self.assertEqual(result.mode, "fresh")
        self.assertEqual(result.inputs, ("current_role_context",))

    def test_explicit_fresh_never_resumes(self):
        self.assertEqual(decide("fresh", self.dev, self.ready, self.dev).mode, "fresh")

    def test_action_and_manual_stages_do_not_need_a_binding(self):
        self.assertEqual(decide("none", None, Checks()).mode, "none")

    def test_unchanged_implementation_gets_verified_updates(self):
        result = decide(RESUME, self.dev, self.ready, self.dev)
        self.assertEqual((result.mode, result.inputs), ("resume", ("verified_updates",)))

    def test_every_binding_field_matters(self):
        for f in fields(Binding):
            if f.name == "workspace_state":
                continue
            with self.subTest(field=f.name):
                old = replace(self.dev, **{f.name: "different"})
                result = decide(RESUME, self.dev, self.recovery, old)
                self.assertEqual(result.mode, "fresh")
                self.assertEqual(result.reason, "changed_" + f.name)
                self.assertIn("verified_handoff", result.inputs)

    def test_revision_and_uncommitted_state_are_part_of_the_binding(self):
        for f in fields(Workspace):
            with self.subTest(field=f.name):
                tree = replace(self.dev.workspace_state, **{f.name: "different"})
                current = replace(self.dev, workspace_state=tree)
                self.assertEqual(decide(RESUME, current, self.ready, self.dev).mode, "pause")
                result = decide(RESUME, current, self.recovery, self.dev)
                self.assertEqual((result.mode, result.reason), ("fresh", "changed_workspace_state"))

    def test_expired_or_missing_session_needs_verified_handoff(self):
        for previous in (None, self.dev):
            for verified in (False, True):
                with self.subTest(missing=previous is None, verified=verified):
                    checks = replace(self.ready, resume_available=False, handoff_verified=verified)
                    result = decide(RESUME, self.dev, checks, previous)
                    self.assertEqual(result.mode, "fresh" if verified else "pause")

    def test_unknown_state_blocks_launch_even_after_recovery(self):
        for flag in ("exclusive", "process_reconciled", "workspace_verified", "checkpoint_ready"):
            with self.subTest(flag=flag):
                checks = replace(self.recovery, **{flag: False})
                self.assertEqual(decide(RESUME, self.dev, checks, self.dev).mode, "pause")
                self.assertEqual(decide("fresh", self.dev, checks).mode, "pause")

    def test_missing_revision_is_not_a_valid_match(self):
        tree = replace(self.dev.workspace_state, candidate_revision="")
        unknown = replace(self.dev, workspace_state=tree)
        self.assertEqual(decide(RESUME, unknown, self.recovery, unknown).mode, "pause")
        self.assertEqual(decide(RESUME, None, self.recovery).mode, "pause")

    def test_review_scope_is_a_fixed_allowlist_on_every_visit(self):
        self.assertEqual(set(REVIEW_INPUTS), {"approved_criteria", "approved_decisions",
            "related_contracts", "candidate_diff", "permitted_source", "test_evidence"})
        for previous in (self.dev, self.reviewer, None):
            result = decide("fresh_independent", self.reviewer, self.isolated, previous)
            self.assertEqual((result.mode, result.inputs), ("fresh_independent", REVIEW_INPUTS))

    def test_review_cannot_fall_back_to_ordinary_context(self):
        self.assertEqual(decide("fresh_independent", self.reviewer, self.ready).mode, "pause")
        self.assertEqual(decide("fresh_independent", self.dev, self.isolated).mode, "pause")
        for policy in (RESUME, "fresh"):
            self.assertEqual(decide(policy, self.reviewer, self.isolated, self.reviewer).mode, "pause")

    def test_unknown_policy_is_denied(self):
        self.assertEqual(decide("always_resume", self.dev, self.ready, self.dev).mode, "pause")

    def test_output_does_not_echo_private_binding_values(self):
        private = replace(self.dev, worktree="PRIVATE-FIXTURE")
        for result in (decide(RESUME, private, self.ready, private),
                       decide(RESUME, private, self.recovery, self.dev),
                       decide("fresh_independent", self.reviewer, self.isolated, private)):
            self.assertEqual(set(asdict(result)), {"mode", "reason", "inputs"})
            self.assertNotIn("PRIVATE-FIXTURE", json.dumps(asdict(result)))


if __name__ == "__main__":
    unittest.main()
