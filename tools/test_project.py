"""Check the real records. All editing tests run against temporary copies."""
import tempfile
import unittest
from pathlib import Path
import shutil
import json
import yaml
import dotvibe as dv


class ProjectTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        for key in (".vibe", "locales", "tools"):
            shutil.copytree(dv.BASE / key, self.base / key, ignore=shutil.ignore_patterns(".local", "__pycache__"))
        self.plan = self.base / ".vibe/planning/backlog.yaml"

    def test_plan_and_demo_are_disjoint(self):
        data = dv.project(self.base)
        self.assertEqual(data["tickets"]["DV-005"]["target_version"], "VER-002")
        self.assertFalse(any(r["manifest"] for r in data["releases"].values()))
        self.assertFalse(set(data["tickets"]) & {x["id"] for x in data["example"]["tickets"]})

    def test_four_groups_with_mandatory_paths_and_no_late_dependencies(self):
        plan = dv.project(self.base)
        releases, tickets = plan["releases"], plan["tickets"]
        self.assertEqual(len(releases), 4)
        self.assertEqual(releases["VER-004"]["state"], "exploratory")
        for key, focus in (("VER-001", {"DV-026", "DV-039"}), ("VER-002", {"DV-005", "DV-100"})):
            self.assertEqual(set(releases[key]["focus"]), focus)
            for tid in focus:
                self.assertEqual(tickets[tid]["priority"], "P0")
        def position(tid):
            return plan["plan"]["version_order"].index(tickets[tid]["target_version"]), plan["plan"]["ranks"][tid]
        for key, rel in releases.items():
            for tid in rel["focus"]:
                self.assertEqual(tickets[tid]["target_version"], key)
        for tid, t in tickets.items():
            self.assertIn(t["target_version"], releases)
            for dep in t["depends_on"]:
                self.assertLess(position(dep), position(tid), (tid, dep))

    def test_reject_dangling_rank(self):
        data = dv.load(self.plan)
        data["ranks"]["DV-999"] = 100
        self.plan.write_text(yaml.safe_dump(data), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "ranks"):
            dv.project(self.base)

    def test_profile_is_optional_for_manual_work_and_required_for_agent_stages(self):
        dv.validate_stage(dict(id="design", mode="manual"), {})
        for mode, agent in [("manual", "developer"), ("gate", "developer"), ("assisted", None),
                            ("autonomous", "unknown"), ("action", "developer")]:
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                dv.validate_stage(dict(id="draft", mode=mode, agent_id=agent), {})

    def test_same_profile_can_share_or_restart_the_session(self):
        data = dv.project(self.base)
        stages = dv.table_by_id(data["workflow"]["stages"])
        self.assertEqual(stages["dev"]["agent_id"], stages["fix"]["agent_id"])
        self.assertEqual(stages["dev"]["session_group"], stages["fix"]["session_group"])
        dv.validate_stage(dict(stages["fix"], session_policy="fresh"), data["profiles"])
        with self.assertRaises(ValueError):
            dv.validate_stage(dict(stages["review"], session_policy="resume_if_compatible"), data["profiles"])

    def test_expert_is_read_only_and_linked_to_real_blocks(self):
        path = self.base / ".vibe/agents/index.yaml"
        source = dv.load(path)
        expert = next(p for p in source["profiles"] if p["id"] == "git-worktrees")
        expert["read_only"] = False
        path.write_text(yaml.safe_dump(source), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Unsafe expert defaults"):
            dv.project(self.base)
        expert["read_only"] = True
        expert["expertise"]["components"].append("BLK-UNKNOWN")
        path.write_text(yaml.safe_dump(source), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "BLK-UNKNOWN"):
            dv.project(self.base)

    def test_reject_cycle(self):
        with self.assertRaisesRegex(ValueError, "Cycle"):
            dv.validate_graph({"a": ["b"], "b": ["a"]})

    def test_source_catalog_missing_entry(self):
        path = self.base / "locales/en-US.json"
        labels = json.loads(dv.read(path))
        del labels["nav.context"]
        path.write_text(json.dumps(labels), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "nav.context"):
            dv.project(self.base)

    def test_record_preserves_dashes_in_a_prototype_title(self):
        path = self.base / "ticket.md"
        path.write_text("---\nid: DV-200\ntitle: Try --- twice\n---\n\n# Notes\n---\n", encoding="utf-8")
        header, body = dv.record(path)
        self.assertEqual(header, {"id": "DV-200", "title": "Try --- twice"})
        self.assertEqual(body, "# Notes\n---")

    def test_unquoted_history_timestamps_survive_the_reader_build(self):
        ticket = self.base / ".vibe/tickets/DV-025/ticket.md"
        stamp = "2026-12-13T09:30:01.040Z"
        event = f"target_history:\n- from: VER-002\n  to: VER-001\n  at: {stamp}\n"
        ticket.write_text(dv.read(ticket).replace("priority:", event + "priority:", 1), encoding="utf-8")
        trace = self.base / ".vibe/trace/commits/dotvibe/reader-time.yaml"
        trace.write_text(f"commit: old\ntickets: [DV-025]\nspecs: []\nrequirements: []\nrecorded_at: {stamp}\n",
                         encoding="utf-8")
        data = dv.project(self.base)
        self.assertEqual(json.loads(json.dumps(data["tickets"]["DV-025"]))["target_history"][-1]["at"], stamp)
        data = json.loads(json.dumps(data))
        self.assertEqual(next(r["recorded_at"] for r in data["observations"] if r["commit"] == "old"), stamp)
        self.assertIsInstance(data["tickets"]["DV-025"]["schema_version"], int)

    def test_note_round_trip(self):
        item = dv.project(self.base)["tickets"]["DV-025"]
        body = "Résumé · 日本語 · Δ · 👋"
        path = dv.add_note(self.base, item, "local:tester", body)
        updated = dv.project(self.base)["tickets"][item["id"]]
        self.assertEqual(len(item["notes"]) + 1, len(updated["notes"]))
        self.assertEqual(next(n["body"] for n in updated["notes"] if n["id"] == path.stem), body)

    def test_reject_unlinked_test(self):
        path = self.base / ".vibe/tickets/DV-034/ticket.md"
        path.write_text(dv.read(path).replace("MT-CTX-002", "MT-CTX-999"), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "MT-CTX-999"):
            dv.project(self.base)


if __name__ == "__main__":
    unittest.main()
