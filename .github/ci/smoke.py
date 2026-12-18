#!/usr/bin/env python3
"""Browser smoke test of the built app, for the quick PR gate.

1. Builds the offline clinic bundles from the current pages with the project's
   own offline_bundle.py (the same build the README documents), so the smoke
   runs against what would ship, not the copies committed in offline/.
2. Serves the repository root on 127.0.0.1 and opens, in Playwright's Chromium:
   - every page in pages/ that the change touches (the page itself, its
     template, or any script or stylesheet it loads), and every offline bundle
     built from a touched page;
   - the baseline set in tiers.json, which always includes at least one
     standalone offline bundle opened from file:// with no server.
3. Fails a page on an uncaught page error, a console error, a failed or
   non-2xx local request, a body with almost no text, or any request that
   leaves the machine (anything but the local server, file:// inside offline/,
   data: and blob:), unless tiers.json allows that exact URL prefix for that
   page.

Usage:
  python -B .github/ci/smoke.py --root . --base <sha> --json smoke.json
  python -B .github/ci/smoke.py --root . --all --json smoke.json
"""
import argparse, functools, http.server, json, re, subprocess, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REF = re.compile(r'<script src="([^"]+)"|<link rel="stylesheet" href="([^"]+)"')


def changed_files(root, base):
    out = subprocess.run(["git", "diff", "--name-only", base, "HEAD"], cwd=root, capture_output=True, text=True)
    if out.returncode != 0:
        raise SystemExit(f"cannot diff against {base}: {out.stderr.strip()}")
    return {line.strip() for line in out.stdout.splitlines() if line.strip()}


def page_inputs(root, page):
    """Repository-relative files a page loads, plus its template if it has one."""
    html = page.read_text(encoding="utf-8", errors="replace")
    files = {page.relative_to(root).as_posix()}
    for script, css in REF.findall(html):
        ref = script or css
        if ref.startswith(("http:", "https:", "//", "data:")):
            continue
        files.add((page.parent / ref).resolve().relative_to(root).as_posix())
    template = page.with_name(page.stem + ".template.html")
    if template.exists():
        files.add(template.relative_to(root).as_posix())
    return files


def offline_sources(root):
    """Map pages/<stem>.html -> offline/<stem>-offline.html for the bundles the pack ships."""
    return {f"pages/{p.name[:-len('-offline.html')]}.html": p.name for p in sorted((root / "offline").glob("*-offline.html"))}


def plan(root, config, base, everything):
    # Hidden files (e.g. a stray editor recovery copy) are not app pages: nothing links to them.
    pages = sorted(p for p in (root / "pages").glob("*.html")
                   if not p.name.endswith(".template.html") and not p.name.startswith("."))
    bundles = offline_sources(root)
    targets = {}
    for name in config["baseline"]:
        targets[name] = "baseline"
    changed = None if everything else changed_files(root, base)
    for page in pages:
        rel = page.relative_to(root).as_posix()
        touched = everything or bool(page_inputs(root, page) & changed)
        if everything or (changed and {"offline_bundle.py"} & changed and rel in bundles):
            touched = True
        if touched:
            targets.setdefault(rel, "all pages requested" if everything else "changed")
            if rel in bundles:
                targets.setdefault("offline/" + bundles[rel], "all pages requested" if everything else "changed")
    return targets, sorted(changed) if changed is not None else None


def build_offline(root):
    sources = list(offline_sources(root))
    proc = subprocess.run([sys.executable, "-B", "offline_bundle.py", *sources], cwd=root, capture_output=True, text=True)
    print(proc.stdout + proc.stderr, flush=True)
    if proc.returncode != 0:
        raise SystemExit("offline bundle build failed")
    return sources


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def visit(browser, url, allowed, offline_dir, port):
    problems, requests = [], []
    context = browser.new_context(service_workers="block")
    page = context.new_page()
    page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
    page.on("console", lambda m: problems.append(f"console error: {m.text}") if m.type == "error" and "favicon.ico" not in m.text else None)
    page.on("requestfailed", lambda r: problems.append(f"request failed: {r.url} ({r.failure})") if not r.url.endswith("/favicon.ico") else None)

    def on_response(resp):
        if resp.url.startswith(f"http://127.0.0.1:{port}/") and resp.status >= 400 and not resp.url.endswith("/favicon.ico"):
            problems.append(f"HTTP {resp.status} for {resp.url}")
    page.on("response", on_response)

    def on_request(req):
        u = req.url
        requests.append(u)
        local = (u.startswith(f"http://127.0.0.1:{port}/") or u.startswith(("data:", "blob:"))
                 or (u.startswith("file://") and u.startswith(offline_dir)))
        if not local and not any(u.startswith(a) for a in allowed):
            problems.append(f"unexpected network request: {u}")
    page.on("request", on_request)
    start = time.time()
    try:
        page.goto(url, wait_until="load", timeout=30000)
        try:
            page.wait_for_load_state("networkidle", timeout=10000)
        except Exception:
            problems.append("page did not go network-idle within 10 s")
        page.wait_for_timeout(1000)
        chars = len(page.inner_text("body"))
        if chars < 100:
            problems.append(f"body has only {chars} characters of text")
    except Exception as exc:
        problems.append(f"could not load: {exc}")
        chars = 0
    context.close()
    return {"url": url, "ok": not problems, "problems": problems, "requests": len(requests),
            "body_chars": chars, "seconds": round(time.time() - start, 1)}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=".")
    ap.add_argument("--base", help="commit to diff against to find changed pages")
    ap.add_argument("--all", action="store_true", help="smoke every page and bundle")
    ap.add_argument("--config", default=str(HERE / "tiers.json"))
    ap.add_argument("--json", required=True)
    args = ap.parse_args(argv)
    if not args.all and not args.base:
        ap.error("give --base or --all")
    root = Path(args.root).resolve()
    config = json.loads(Path(args.config).read_text(encoding="utf-8"))["smoke"]
    built = build_offline(root)
    targets, changed = plan(root, config, args.base, args.all)
    if not any(t.startswith("offline/") for t in targets):
        raise SystemExit("smoke plan has no standalone offline page; tiers.json baseline must name one")
    from playwright.sync_api import sync_playwright
    handler = functools.partial(Quiet, directory=str(root))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    offline_dir = (root / "offline").as_uri() + "/"
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for target, why in sorted(targets.items()):
            path = root / target
            if not path.exists():
                results.append({"target": target, "why": why, "ok": False, "problems": ["page is missing"]})
                continue
            url = path.as_uri() if target.startswith("offline/") else f"http://127.0.0.1:{port}/{target}"
            res = visit(browser, url, config.get("allow_requests", {}).get(target, []), offline_dir, port)
            res.update(target=target, why=why, mode="file (standalone)" if target.startswith("offline/") else "http")
            print(("PASS " if res["ok"] else "FAIL ") + target + f" [{res['mode']}, {why}]"
                  + "".join(f"\n    {p}" for p in res["problems"]), flush=True)
            results.append(res)
        version = browser.version
        browser.close()
    server.shutdown()
    failed = [r for r in results if not r["ok"]]
    report = {"tier": "browser-smoke", "sha": subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip(),
              "base": args.base, "mode": "all" if args.all else "changed", "changed_files": changed, "bundles_built": built,
              "browser": f"chromium {version}", "counts": {"PASS": len(results) - len(failed), "FAIL": len(failed), "SKIP": 0},
              "results": results}
    Path(args.json).parent.mkdir(parents=True, exist_ok=True)
    Path(args.json).write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
    print(f"\n[browser-smoke] {len(results) - len(failed)} passed, {len(failed)} failed of {len(results)} pages")
    return 1 if failed or not results else 0


if __name__ == "__main__":
    sys.exit(main())
