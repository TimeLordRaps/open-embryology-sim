// Preloaded (NODE_OPTIONS=--require) into every node process that
// .github/ci/fixtures.py starts while building scenario fixtures. It records each
// file the generator reads, requires or tests for, so the fixture manifest can
// name the exact inputs of every fixture and a restored cache can be checked
// against them. It never changes what the generator does.
"use strict";
const dir = process.env.FIXTURE_TRACE_DIR;
if (dir) {
  const fs = require("fs"), path = require("path"), Module = require("module");
  let threadId = 0;
  try { threadId = require("worker_threads").threadId; } catch (e) {}
  const out = path.join(dir, `${process.pid}-${threadId}.jsonl`);
  const seen = new Set();
  const write = fs.appendFileSync.bind(fs);
  write(out, JSON.stringify({ argv: process.argv.slice(1), cwd: process.cwd() }) + "\n");
  const note = (kind, file) => {
    if (typeof file !== "string" && !(file instanceof URL)) return;
    const abs = path.resolve(String(file instanceof URL ? file.pathname : file));
    const key = kind + "\0" + abs;
    if (seen.has(key)) return;
    seen.add(key);
    try { write(out, JSON.stringify({ [kind]: abs }) + "\n"); } catch (e) {}
  };
  for (const name of ["readFileSync", "readFile", "createReadStream"]) {
    const orig = fs[name];
    fs[name] = function (file, ...rest) { note("read", file); return orig.call(this, file, ...rest); };
  }
  // open/openSync count as reads only when opened for reading, so a generator
  // writing its own output is never recorded as depending on it.
  for (const name of ["openSync", "open"]) {
    const orig = fs[name];
    fs[name] = function (file, flags, ...rest) {
      if (flags === undefined || typeof flags === "function" || flags === "r" || flags === "rs" || flags === 0) note("read", file);
      return orig.call(this, file, flags, ...rest);
    };
  }
  // Writes are recorded too, so a file a generator writes besides its planned
  // output (a side output) is attributed to the generator that wrote it.
  for (const name of ["writeFileSync", "writeFile", "createWriteStream", "appendFileSync"]) {
    const orig = fs[name];
    fs[name] = function (file, ...rest) { if (file !== out) note("write", file); return orig.call(this, file, ...rest); };
  }
  for (const name of ["renameSync", "copyFileSync"]) {
    const orig = fs[name];
    fs[name] = function (from, to, ...rest) { note("write", to); return orig.call(this, from, to, ...rest); };
  }
  const origExists = fs.existsSync;
  fs.existsSync = function (file) { note("exists", file); return origExists.call(this, file); };
  if (fs.promises) {
    const origP = fs.promises.readFile, origW = fs.promises.writeFile;
    fs.promises.readFile = function (file, ...rest) { note("read", file); return origP.call(this, file, ...rest); };
    fs.promises.writeFile = function (file, ...rest) { note("write", file); return origW.call(this, file, ...rest); };
  }
  for (const ext of [".js", ".json"]) {
    const orig = Module._extensions[ext];
    Module._extensions[ext] = function (module, filename) { note("read", filename); return orig.call(this, module, filename); };
  }
}
