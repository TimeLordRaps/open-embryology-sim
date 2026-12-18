#!/usr/bin/env python3
"""Readable CI evidence, and the final PR gate.

  summary REPORT.json...   append a Markdown summary of each report to the job
                           summary ($GITHUB_STEP_SUMMARY, or stdout locally):
                           passed / failed / skipped, every skip with its
                           reason, every failure or timeout with its reason,
                           and the slowest tests.
  gate --dir DIR --needs JSON
                           the one required check. It fails unless every job it
                           depends on succeeded (a skipped or cancelled job is
                           a failure), every expected report is present, and
                           every report shows the work it claims: all quick
                           tests ran and passed, and the browser smoke opened at
                           least one standalone offline page with no problems.
"""
import argparse, json, os, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def out(text):
    target = os.environ.get("GITHUB_STEP_SUMMARY")
    if target:
        with open(target, "a", encoding="utf-8") as fh:
            fh.write(text + "\n")
    else:
        print(text)


def tests_md(r):
    c = r["counts"]
    lines = [f"### Tier `{r['tier']}` at `{r['sha'][:12]}`",
             f"Network during the run: **{r.get('network', 'allowed')}**. Wall time {r.get('wall_seconds', '?')} s.", "",
             "| selected | passed | failed | skipped |", "|---:|---:|---:|---:|",
             f"| {r['selected']} | {c['PASS']} | {c['FAIL']} | {c['SKIP']} |", ""]
    fails = [x for x in r["results"] if x["status"] == "FAIL"]
    if fails:
        lines += ["**Failures** (full output in the job's `*-logs` artifact):", ""]
        lines += [f"- `{x['test']}`{' (TIMEOUT)' if x.get('timed_out') else ''}: {x.get('reason', '')}" for x in fails] + [""]
    skips = [x for x in r["results"] if x["status"] == "SKIP"]
    if skips:
        lines += ["**Expected skips** (listed in `.github/ci/tiers.json`):", ""]
        lines += [f"- `{x['test']}`: {x.get('reason', '')}" for x in skips] + [""]
    if r.get("expected_skips_that_passed"):
        lines += ["Listed as expected skips but passed (tiers.json can drop them): "
                  + ", ".join(f"`{t}`" for t in r["expected_skips_that_passed"]), ""]
    slow = sorted(r["results"], key=lambda x: -x.get("seconds", 0))[:8]
    lines += ["Slowest: " + ", ".join(f"`{x['test']}` {x.get('seconds', 0)}s" for x in slow), ""]
    return "\n".join(lines)


def smoke_md(r):
    c = r["counts"]
    lines = [f"### Browser smoke at `{r['sha'][:12]}` ({r['browser']})",
             f"Mode: {r['mode']}" + (f" vs `{(r.get('base') or '')[:12]}`, {len(r['changed_files'] or [])} changed files" if r["mode"] == "changed" else "")
             + f". Offline bundles rebuilt: {len(r['bundles_built'])}.", "",
             "| page | opened as | why | result |", "|---|---|---|---|"]
    for x in r["results"]:
        lines.append(f"| `{x['target']}` | {x.get('mode', '?')} | {x['why']} | {'pass' if x['ok'] else 'FAIL: ' + '; '.join(x['problems'])[:300]} |")
    lines += ["", f"{c['PASS']} passed, {c['FAIL']} failed.", ""]
    return "\n".join(lines)


def fixtures_md(r):
    v, b = r.get("validate", {}), r.get("build", {})
    lines = [f"### Scenario fixtures: **{v.get('state', '?')}** cache",
             f"Restored {v.get('restored', 0)}, valid {v.get('valid', 0)}, rejected {len(v.get('invalid', {}))}; "
             f"built {b.get('built', '?')} in {b.get('seconds', '?')} s. Key `{r.get('key', '?')}`"
             + (f", restored from `{r['restored_key']}`" if r.get("restored_key") else ", nothing restored") + "."]
    for name, why in sorted(v.get("invalid", {}).items())[:20]:
        lines.append(f"- rejected `{name}`: {why}")
    return "\n".join(lines) + "\n"


def summary(paths):
    for p in paths:
        p = Path(p)
        if not p.exists():
            out(f"### Missing report `{p.name}`\nThe step that writes it did not finish.\n")
            continue
        r = json.loads(p.read_text(encoding="utf-8"))
        out(smoke_md(r) if r.get("tier") == "browser-smoke" else fixtures_md(r) if r.get("tier") == "fixtures" else tests_md(r))
    return 0


def gate(directory, needs, config_path):
    config = json.loads(Path(config_path).read_text(encoding="utf-8"))
    problems = []
    for job, info in sorted(needs.items()):
        if info.get("result") != "success":
            problems.append(f"job `{job}` finished as `{info.get('result')}`, not success")
    reports = {}
    for p in Path(directory).rglob("*.json"):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if isinstance(r, dict) and "tier" in r:
            reports[r["tier"]] = r
    quick = reports.get("quick")
    if not quick:
        problems.append("no quick-tier report")
    else:
        want = len(config["quick"])
        if quick["selected"] != want or quick["counts"]["PASS"] != want:
            problems.append(f"quick tier: {quick['counts']['PASS']} of {want} listed tests passed "
                            f"({quick['counts']['FAIL']} failed, {quick['counts']['SKIP']} skipped)")
    smoke = reports.get("browser-smoke")
    if not smoke:
        problems.append("no browser-smoke report")
    else:
        if smoke["counts"]["FAIL"] or not smoke["results"]:
            problems.append(f"browser smoke: {smoke['counts']['FAIL']} of {len(smoke['results'])} pages failed")
        if not any(x.get("mode", "").startswith("file") and x["ok"] for x in smoke["results"]):
            problems.append("browser smoke opened no standalone offline page")
    shas = {r["sha"] for r in reports.values()}
    if len(shas) > 1:
        problems.append(f"reports come from different commits: {sorted(shas)}")
    lines = ["## PR gate", ""]
    lines += [f"- `{j}`: {i.get('result')}" for j, i in sorted(needs.items())]
    for tier, r in sorted(reports.items()):
        c = r["counts"]
        lines.append(f"- report `{tier}` at `{r['sha'][:12]}`: {c['PASS']} passed, {c['FAIL']} failed, {c['SKIP']} skipped")
    lines += [""] + ([f"**FAILED:** {p}" for p in problems] or ["**PASSED:** every expected job ran and every expected test ran and passed."])
    out("\n".join(lines) + "\n")
    print("\n".join(problems) or "gate passed")
    return 1 if problems else 0


def full(directory, needs, sha):
    """Fail unless every full-suite job succeeded and both test tiers reported
    on the commit under test with no failure and no unexpected skip."""
    problems = [f"job `{job}` finished as `{info.get('result')}`, not success"
                for job, info in sorted(needs.items()) if info.get("result") != "success"]
    reports = {}
    for p in Path(directory).rglob("*.json"):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if isinstance(r, dict) and "tier" in r:
            reports[r["tier"]] = r
    rows = []
    for tier in ("offline", "outside"):
        r = reports.get(tier)
        if not r:
            problems.append(f"no {tier}-tier report")
            continue
        c = r["counts"]
        rows.append(f"| {tier} | {r['selected']} | {c['PASS']} | {c['FAIL']} | {c['SKIP']} | {r.get('wall_seconds')} s |")
        if c["FAIL"] or r.get("unexpected_skips"):
            problems.append(f"{tier} tier: {c['FAIL']} failed, unexpected skips {r.get('unexpected_skips') or 'none'}")
        if r.get("sha") != sha:
            problems.append(f"{tier} report is for {r.get('sha')}, not {sha}")
    text = (f"## Full suite at `{sha}`\n\n| tier | selected | passed | failed | skipped | wall |\n|---|---:|---:|---:|---:|---:|\n"
            + "\n".join(rows) + "\n\n" + "".join(f"- `{j}`: {i.get('result')}\n" for j, i in sorted(needs.items()))
            + ("\n**Problems:**\n" + "".join(f"- {x}\n" for x in problems) if problems else "\nAll full-suite jobs passed.\n"))
    print(text)
    out = os.environ.get("GITHUB_STEP_SUMMARY")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(text + "\n")
    return 1 if problems else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="command", required=True)
    s = sub.add_parser("summary")
    s.add_argument("reports", nargs="+")
    g = sub.add_parser("gate")
    g.add_argument("--dir", required=True)
    g.add_argument("--needs", required=True, help="the workflow's toJSON(needs)")
    g.add_argument("--config", default=str(HERE / "tiers.json"))
    f = sub.add_parser("full")
    f.add_argument("--dir", required=True)
    f.add_argument("--needs", required=True)
    f.add_argument("--sha", required=True)
    args = ap.parse_args(argv)
    if args.command == "full":
        return full(args.dir, json.loads(args.needs), args.sha)
    if args.command == "summary":
        return summary(args.reports)
    return gate(args.dir, json.loads(args.needs), args.config)


if __name__ == "__main__":
    sys.exit(main())
