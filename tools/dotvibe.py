"""Local dotvibe bootstrap reader. Run only on a trusted project copy."""
import argparse
from dataclasses import asdict
import session_policy
import coverage_map
import datetime as dt
import json
from pathlib import Path
import re
import subprocess
import sys
import uuid
import yaml

BASE = Path(__file__).resolve().parents[1]


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def read(path):
    return path.read_text(encoding="utf-8")


class ProjectLoader(yaml.SafeLoader):
    """Keep YAML timestamps as written by the product, including zone and precision."""


ProjectLoader.add_constructor("tag:yaml.org,2002:timestamp", ProjectLoader.construct_scalar)


def record(path):
    source = read(path)
    require(source.startswith("---\n"), f"Missing front matter in {path}")
    _, header, body = re.split(r"^---$", source, maxsplit=2, flags=re.M)
    return yaml.load(header, Loader=ProjectLoader), body.strip()


def load(path):
    return yaml.load(read(path), Loader=ProjectLoader)


def validate_graph(graph):
    visited = set()

    def visit(key, path):
        require(key in graph, f"Unknown reference {key}")
        require(key not in path, "Cycle in " + " / ".join([*path, key]))
        if key in visited:
            return
        for child in graph[key]:
            visit(child, [*path, key])
        visited.add(key)

    for node in graph:
        visit(node, [])


def check_ids(ids, source, owner):
    missing = set(ids) - set(source)
    require(not missing, f"{owner} has unresolved links {sorted(missing)}")


def table_by_id(rows):
    indexed = {}
    for entry in rows:
        key = entry["id"]
        require(key not in indexed, f"Duplicate ID {key}")
        indexed[key] = entry
    return indexed


def render(markdown):
    # The reader is for this project's reviewed source files.
    markdown = re.sub(r"```mermaid[\s\S]*?```", "The API contract (DV-043) unlocks the server (DV-044) and client (DV-045). Integration tests (DV-046) depend on both.", markdown) if 'DV-043 · API contract' in markdown else markdown
    markdown = re.sub(r'\[([^\]]+)\]\([^)]+\.(?:md|yaml|json)\)', r'\1', markdown)
    return subprocess.run(
        ["pandoc", "-f", "gfm-raw_html", "-t", "html", "--wrap=none"],
        text=True, encoding="utf-8", input=markdown, capture_output=True, check=True
    ).stdout


def validate_stage(stage, profiles):
    key, mode = stage["id"], stage.get("mode")
    agent, policy = stage.get("agent_id"), stage.get("session_policy", "none")
    if mode not in ("assisted", "autonomous"):
        require(agent is None and policy == "none", f"{key} cannot launch an agent")
        return
    require(agent in profiles, f"Unknown or missing profile at {key}")
    require(stage.get("role") in profiles[agent]["allowed_roles"], f"Incompatible role at {key}")
    if stage["role"] == "reviewer":
        require(policy == "fresh_independent" and stage.get("read_only") and profiles[agent].get("read_only"),
                "Independent review must have a fresh, read-only context")
    else:
        require(policy in ("fresh", "resume_if_compatible"), f"Invalid session policy at {key}")
    if policy == "resume_if_compatible":
        require(stage.get("session_group"), f"Missing session group at {key}")


def project(base=BASE, html=False):
    root = base / ".vibe"
    config = load(root / "project.yaml")
    loc = config["locale"]
    require(loc["source"] == loc["fallback"] == "en-US", "Missing source locale")
    labels = json.loads(read(root / loc["catalog"] / "en-US.json"))
    template = read(base / "tools" / "reader.html")
    keys = set(re.findall(r"tr\('([^']+)'\)", template)) | {"count.tickets"}
    check_ids(keys, labels, "Source catalog")
    specs, reqs, tests = {}, {}, {}
    for path in sorted((root / "docs/specs").glob("*.md")):
        if not read(path).startswith("---\n"):
            continue
        spec, body = record(path)
        key = spec["id"]
        require(key not in specs and spec["locale"] == loc["source"], f"Check spec {key}")
        spec["file"] = path.name
        headings = re.findall(r"^(?:## (?:\[(REQ-[A-Z0-9]+-\d+)\]|(REQ-[A-Z0-9]+-\d+)) — |[|] (DV-[A-Z]+-\d+) [|])", body, re.M)
        spec["reqs"] = [marked or legacy or row for marked, legacy, row in headings]
        for req in spec["reqs"]:
            require(req not in reqs, f"Duplicate requirement {req}")
            reqs[req] = key
        if html:
            spec["html"] = render(body)
        specs[key] = spec
    validate_graph({k: [v["parent"]] if v.get("parent") else [] for k, v in specs.items()})
    for path in sorted((root / "tests/manual").glob("*.md")):
        for line in read(path).splitlines():
            if not re.match(r"^\| [A-Z]+-", line):
                continue
            key, refs, text = [part.strip() for part in line.split("|")[1:4]]
            require(key not in tests, f"Duplicate procedure {key}")
            tests[key] = dict(id=key, reqs=refs.split(", "), text=text)
            check_ids(tests[key]["reqs"], reqs, key)
    covered = {ref for test in tests.values() for ref in test["reqs"]}
    check_ids([r for r in reqs if r.startswith("REQ-")], covered, "Test inventory")
    arch = load(root / "docs/arch/model/architecture.yaml")
    blocks = table_by_id(arch["blocks"])
    validate_graph({k: [v["parent"]] if v.get("parent") else [] for k, v in blocks.items()})
    for obj in [*blocks.values(), *table_by_id(arch["interfaces"]).values()]:
        check_ids(obj["specs"], specs, obj["id"])
        check_ids(obj["requirements"], reqs, obj["id"])
        require(obj["description"], obj["id"])
        if "source" in obj:
            check_ids([obj["source"], obj["target"]], blocks, obj["id"])
            check_ids(obj["tests"], tests, obj["id"])
    example = load(root / "examples/release.yaml")
    demo = table_by_id(example["tickets"])
    for field, universe in [("specs", specs), ("requirements", reqs), ("tickets", demo)]:
        check_ids(example["commit"][field], universe, "Sample commit")
    releases = table_by_id(load(p) for p in sorted((root / config["releases"]).glob("*.yaml")))
    scope = read(root / "planning/roadmap.md")
    for rel in releases.values():
        if html:
            heading = "## " + rel["name"] + "\n"
            require(heading in scope, f"Missing plan for {rel['id']}")
            rel["scope_html"] = render(scope.split(heading, 1)[1].split("\n## ", 1)[0])
        check_ids([rel["acceptance_test"]], tests, rel["id"])
    plan = load(root / config["backlog"])
    order = plan["version_order"]
    require(len(order) == len(releases) + 1 and set(order) == set(releases) | {None}, "Release order")
    types = load(root / config["ticket_types"])
    flows = {k: load(root / f) for k, f in types["workflows"].items()}
    registry = load(root / config["agent_registry"])
    profiles = table_by_id(registry["profiles"])
    for profile in profiles.values():
        require((root / profile["instructions"]).is_file(), profile["id"])
        if "expertise" in profile:
            check_ids(profile["expertise"]["components"], blocks, profile["id"])
            check_ids(profile["expertise"]["interfaces"], table_by_id(arch["interfaces"]), profile["id"])
            require(profile.get("read_only") and not profile["consultation"]["allow_nested"], "Unsafe expert defaults")
    for flow in flows.values():
        if "agent_registry_revision" in flow:
            require(flow["agent_registry_revision"] == registry["revision"], "Stale profile registry")
        stages = table_by_id(flow["stages"])
        check_ids([flow["start"]], stages, flow["id"])
        for stage in stages.values():
            check_ids(stage.get("transitions", {}).values(), stages, stage["id"])
            validate_stage(stage, profiles)
    tickets = {}
    for path in sorted((root / "tickets").glob("*/ticket.md")):
        t, body = record(path)
        key = t["id"]
        require(key == path.parent.name and key not in tickets and key not in demo, key)
        require(t["target_version"] in order, f"Unknown release on {key}")
        require(t["specs"] and t["requirements"] and t["tests"] and t["deliverable"], key)
        check_ids(t["specs"], specs, key)
        check_ids(t["tests"], tests, key)
        check_ids(t["requirements"], reqs, key)
        check_ids([reqs[r] for r in t["requirements"]], t["specs"], key)
        check_ids(t["requirements"], {req for test in t["tests"] for req in tests[test]["reqs"]}, key)
        flow = flows[t["workflow"]]
        require(t["workflow_revision"] == f"{flow['id']}@{flow['version']}", key)
        require(t["stage"] in table_by_id(flow["stages"]), key)
        t["body"] = body
        t["notes"] = []
        for file in sorted((path.parent / "messages").glob("*.md")):
            msg, text = record(file)
            require(msg["ticket"] == key and msg["id"] == file.stem, file)
            t["notes"].append({**msg, "body": text})
        t["notes"].sort(key=lambda m: (m["at"], m["id"]))
        tickets[key] = t
    validate_graph({k: t["depends_on"] for k, t in tickets.items()})
    require(set(plan["ranks"]) == set(tickets), "Planning ranks and ticket set disagree")
    require(len(plan["immediate"]) == len(set(plan["immediate"])), "Duplicate Immediate entry")
    check_ids(plan["immediate"], tickets, "Immediate")
    for group in order:
        ranks = [plan["ranks"][k] for k, t in tickets.items() if t["target_version"] == group]
        require(len(ranks) == len(set(ranks)), f"Duplicate rank in {group}")
    evidence = [load(p) for p in sorted((root / "trace/commits/dotvibe").glob("*.yaml"))]
    for entry in evidence:
        check_ids(entry["tickets"], tickets, entry["commit"])
        check_ids(entry["specs"], specs, entry["commit"])
        check_ids(entry["requirements"], reqs, entry["commit"])
    data = dict(agentic=coverage_map.cases(root), profiles=profiles, workflow=flows["standard-sdd"], observations=evidence, decisions={k: asdict(v) for k, v in session_policy.examples().items()},
                blocks=arch["blocks"], interfaces=arch["interfaces"], example=example, specs=specs,
                tests=tests, tickets=tickets, releases=releases, labels=labels, plan=plan, requirements=reqs)
    coverage_map.validate(data)
    return data


def add_note(base, t, author, text):
    require(re.fullmatch(r"(agent|local):[a-zA-Z0-9_.-]+", author), "Use agent:name or local:name")
    require(0 < len(text.strip()) <= 4000, "Enter a note of 1–4000 characters")
    key = "msg-" + uuid.uuid4().hex
    msg = dict(id=key, ticket=t["id"], kind="message", author=author, stage=t["stage"],
               at=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"))
    directory = base / ".vibe/tickets" / t["id"] / "messages"
    directory.mkdir(exist_ok=True)
    require(not directory.is_symlink() and directory.resolve().is_relative_to(base.resolve()), "Invalid path")
    path = directory / (key + ".md")
    with path.open("x", encoding="utf-8") as handle:
        handle.write("---\n" + yaml.safe_dump(msg, sort_keys=False) + "---\n\n" + text.strip() + "\n")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for name in ("check", "build", "list", "matrix", "indexes"):
        sub.add_parser(name)
    sub.add_parser("show").add_argument("ticket")
    sub.add_parser("brief").add_argument("ticket")
    sub.add_parser("case").add_argument("case_id")
    note = sub.add_parser("note")
    note.add_argument("ticket")
    note.add_argument("--author", required=True)
    note.add_argument("--text", required=True)
    args = parser.parse_args()
    data = project(html=args.action == "build")
    if args.action == "check":
        print(", ".join(f"{len(data[k])} {k}" for k in ("releases", "tickets", "specs", "requirements", "tests", "agentic", "blocks", "interfaces")))
        print("References checked. Product acceptance is pending.")
    elif args.action == "brief":
        coverage_map.brief(data,args.ticket)
    elif args.action == "case":
        require(args.case_id in data["agentic"], "Unknown case")
        print(yaml.safe_dump(data["agentic"][args.case_id],sort_keys=False,allow_unicode=True))
    elif args.action == "indexes":
        coverage_map.indexes(BASE,data)
        print("Updated the task index, spec index and coverage CSV.")
    elif args.action == "matrix":
        sys.stdout.write(coverage_map.matrix(data))
    elif args.action == "list":
        ranks = data["plan"]["ranks"]
        for key in data["plan"]["version_order"]:
            print(data["releases"][key]["name"] if key else "Unscheduled")
            for t in sorted(data["tickets"].values(), key=lambda t: ranks[t["id"]]):
                if t["target_version"] == key:
                    print(f"  {t['id']}  {t['stage']:12} {t['title']}")
    elif args.action in ("show", "note"):
        t = data["tickets"][args.ticket]
        if args.action == "show":
            print(json.dumps(t, ensure_ascii=False, indent=2))
        else:
            print(add_note(BASE, t, args.author, args.text).relative_to(BASE))
    else:
        text = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
        template = read(BASE / "tools/reader.html")
        require(template.count("/*DATA*/") == 1, "Missing reader data slot")
        dialogue = read(BASE / "demo/clarify.mjs").replace("export const clarify", "const clarify")
        template = template.replace("/*CLARIFY*/", dialogue)
        out = BASE / "dotvibe.html"
        out.write_text(template.replace("/*DATA*/", text), encoding="utf-8")
        print(f"Built {out.name}")


if __name__ == "__main__":
    try:
        main()
    except (TypeError, ValueError, KeyError, OSError, yaml.YAMLError, subprocess.CalledProcessError) as error:
        sys.exit(f"Project error — {error}")
