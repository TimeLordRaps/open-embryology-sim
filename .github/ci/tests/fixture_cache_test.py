#!/usr/bin/env python3
"""The fixture cache must refuse fixtures whose inputs changed.

Builds a two-fixture toy repository with the code's real tests/generate_fixtures.py
and the CI wrapper (.github/ci/fixtures.py), then changes one input at a time and
checks that the cache key and the restored-fixture validation both notice.
allocation_alpha reads src/table_data.js with readFileSync(require.resolve(...)),
the same pattern src/allocation_replication.js uses for src/reference_data.js,
which the old cache key (generate_fixtures.py --cache-key) did not cover.

Usage: python -B .github/ci/tests/fixture_cache_test.py [--root CODE_CHECKOUT]
"""
import argparse, contextlib, io, json, shutil, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import fixtures  # noqa: E402

ALPHA = """const fs = require("node:fs"), path = require("node:path");
const helper = require("./helper");
const table = fs.readFileSync(require.resolve("./table_data.js"), "utf8");
const out = { total: helper.total(JSON.parse(table.replace("module.exports=", ""))) };
fs.writeFileSync(path.join(__dirname, "allocation_alpha.json"), JSON.stringify(out) + "\\n"); // write
fs.writeFileSync(path.join(__dirname, "allocation_alpha_side.json"), JSON.stringify({ side: out.total }) + "\\n"); // side output
"""
BETA = """const fs = require("node:fs"), path = require("node:path");
const alpha = require("./allocation_alpha.json");
fs.writeFileSync(path.join(__dirname, "allocation_beta.json"), JSON.stringify({ doubled: alpha.total * 2 }) + "\\n"); // write
"""


def make_repo(code_root, where):
    (where / "src").mkdir(parents=True)
    (where / "tests").mkdir()
    shutil.copyfile(code_root / "tests" / "generate_fixtures.py", where / "tests" / "generate_fixtures.py")
    (where / "src" / "allocation_alpha.js").write_text(ALPHA)
    (where / "src" / "allocation_beta.js").write_text(BETA)
    (where / "src" / "helper.js").write_text("exports.total = xs => xs.reduce((a, b) => a + b, 0);\n")
    (where / "src" / "table_data.js").write_text("module.exports=[1,2,3]\n")
    # generate_fixtures.py always plans observation_blend.json (it names it itself).
    (where / "src" / "observation_switch.js").write_text('process.stdout.write(JSON.stringify({blend: true}));\n')
    for cmd in (["git", "init", "-q"], ["git", "add", "-A"], ["git", "-c", "user.name=ci", "-c", "user.email=ci@example.invalid", "commit", "-qm", "toy"]):
        subprocess.run(cmd, cwd=where, check=True)


def quiet(fn, *args, **kw):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        code = fn(*args, **kw)
    return code, buf.getvalue()


def old_key(repo):
    return subprocess.run([sys.executable, "-B", "tests/generate_fixtures.py", "--cache-key"], cwd=repo,
                          capture_output=True, text=True, check=True).stdout.strip()


def snapshot(repo):
    return {p.name: p.read_bytes() for p in (repo / "src").iterdir() if p.is_file()}


def restore(repo, snap):
    for name, data in snap.items():
        (repo / "src" / name).write_bytes(data)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".")
    code_root = Path(ap.parse_args().root).resolve()
    with tempfile.TemporaryDirectory() as tmp:
        repo = Path(tmp) / "toy"
        make_repo(code_root, repo)
        code, out = quiet(fixtures.build, repo, 2)
        assert code == 0, out
        manifest = json.loads((repo / fixtures.MANIFEST).read_text())["fixtures"]
        assert {"allocation_alpha.json", "allocation_alpha_side.json", "allocation_beta.json"} <= set(manifest), manifest
        assert manifest["allocation_alpha_side.json"]["generator"] == manifest["allocation_alpha.json"]["generator"], manifest
        alpha_inputs = set(manifest["allocation_alpha.json"]["inputs"])
        assert {"src/allocation_alpha.js", "src/helper.js", "src/table_data.js"} <= alpha_inputs, alpha_inputs
        assert "src/allocation_alpha.json" in manifest["allocation_beta.json"]["inputs"], manifest["allocation_beta.json"]
        assert "src/allocation_alpha.json" not in alpha_inputs, "a fixture must not list itself as an input"
        built = snapshot(repo)
        k0, old0 = fixtures.key(repo)[0], old_key(repo)

        # 1. Nothing changed: the restored fixtures are valid and kept.
        code, out = quiet(fixtures.validate, repo)
        assert code == 0 and "4 valid, 0 invalid (warm)" in out, out

        # 2. A data file read only through readFileSync changes. The old key misses
        #    it; the new key and the manifest both catch it, and the dependent
        #    fixture goes too.
        (repo / "src" / "table_data.js").write_text("module.exports=[1,2,4]\n")
        assert old_key(repo) == old0, "expected the old key to miss a readFileSync input (the gap this fixes)"
        assert fixtures.key(repo)[0] != k0, "new key must change when a read data file changes"
        code, out = quiet(fixtures.validate, repo)
        assert "INVALID allocation_alpha.json: input src/table_data.js changed" in out, out
        assert "INVALID allocation_beta.json: input allocation_alpha.json is invalid" in out, out
        assert not (repo / "src" / "allocation_alpha.json").exists() and not (repo / "src" / "allocation_beta.json").exists()
        # ... and the rebuild picks up the new input.
        code, out = quiet(fixtures.build, repo, 2)
        assert code == 0 and "3 built" in out and "1 reused" in out, out
        assert json.loads((repo / "src" / "allocation_beta.json").read_text()) == {"doubled": 14}
        restore(repo, built)
        (repo / "src" / "table_data.js").write_text("module.exports=[1,2,3]\n")
        (repo / fixtures.MANIFEST).write_text(json.dumps({"schema": fixtures.SCHEMA, "tools": fixtures.tools(), "fixtures": manifest}))

        # 3. A required helper module changes: both keys change, validation rejects.
        (repo / "src" / "helper.js").write_text("exports.total = xs => xs.reduce((a, b) => a + b, 1);\n")
        assert fixtures.key(repo)[0] != k0 and old_key(repo) != old0
        code, out = quiet(fixtures.validate, repo, True)
        assert code == 1 and "input src/helper.js changed" in out, out
        assert (repo / "src" / "allocation_alpha.json").exists(), "--strict reports, it does not delete"
        restore(repo, built)

        # 4. Edited fixture bytes are rejected even when every input is unchanged.
        (repo / "src" / "allocation_beta.json").write_text('{"doubled": 999}\n')
        code, out = quiet(fixtures.validate, repo)
        assert "INVALID allocation_beta.json: fixture bytes differ" in out and "3 valid, 1 invalid (partial)" in out, out
        code, out = quiet(fixtures.build, repo, 2)
        assert code == 0 and "1 built" in out and "3 reused" in out, out
        assert json.loads((repo / "src" / "allocation_beta.json").read_text()) == {"doubled": 12}

        # 4b. An edited side output (a second file one generator writes) takes its
        #     planned sibling with it, so the generator really reruns.
        (repo / "src" / "allocation_alpha_side.json").write_text('{"side": 0}\n')
        code, out = quiet(fixtures.validate, repo)
        assert "INVALID allocation_alpha.json: built together with invalid allocation_alpha_side.json" in out, out
        code, out = quiet(fixtures.build, repo, 2)
        assert code == 0 and "3 built" in out, out
        assert json.loads((repo / "src" / "allocation_alpha_side.json").read_text()) == {"side": 6}

        # 5. A different Node or Python than the one that built them rejects all.
        data = json.loads((repo / fixtures.MANIFEST).read_text())
        data["tools"] = dict(data["tools"], node="v0.0.0")
        (repo / fixtures.MANIFEST).write_text(json.dumps(data))
        code, out = quiet(fixtures.validate, repo)
        assert "0 valid, 4 invalid (rejected)" in out, out

        # 6. Fixtures restored without a manifest are not trusted.
        restore(repo, built)
        (repo / fixtures.MANIFEST).unlink()
        code, out = quiet(fixtures.validate, repo)
        assert "no fixture manifest was restored" in out, out
    print("PASS fixture cache: unchanged inputs reuse; a changed data file, helper module, fixture byte, side output, "
          "tool version or missing manifest each invalidates (with dependents) and rebuilds")
    return 0


if __name__ == "__main__":
    sys.exit(main())
