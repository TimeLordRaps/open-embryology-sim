# What CI runs, and when

| Trigger | Jobs | Typical wall time | Network |
|---|---|---|---|
| Every pull request, every push to `main` | **Quick** (receipt, versions, saved packs and v0.2.0 migration, numerical regressions) and **browser smoke**, then **PR gate** | minutes | quick: blocked; smoke: only `127.0.0.1` and `file://` allowed |
| Nightly (03:17 UTC) on `main` | Quick + smoke + gate, and the **full suite**: fixtures, offline tier, browser and network tier, then **Full suite result** | about 50 min warm (measured); about 25 min more cold, for the fixture build | offline tier: blocked |
| Manual dispatch | Choose `quick`, `full` or `both`; give `sha` (40 hex characters) to test an exact commit such as a release candidate | as above | as above |

**PR gate** is the one check to make required. It fails unless every quick job
succeeded, the quick report ran every listed test with no skips, the smoke
report passed every page including at least one standalone offline bundle
opened from `file://`, and every report names the same commit.

## Testing a release candidate's exact commit

Actions → CI → Run workflow, on the branch whose workflow you want (normally
`main`), with `tier` = `both` and `sha` = the candidate's full commit id. The
code under test is checked out at that commit; the scripts in this folder come
from the branch you ran the workflow on, so an older candidate is still tested
with the current harness. The run summary and every report start with the
commit they tested.

## Tiers

`tiers.json` holds every list:

- `quick`: named tests. A missing test or any skip fails the tier.
- `network_tests`: tests that fetch data from the network (the CHN fetal brain
  atlas, kidney and sequence references on GitHub) even though they need no
  browser. They were measured by running the offline set inside a network
  namespace with network tracing. They run in the browser and network tier,
  never in a tier labelled offline.
- `expected_skips`: the only skips the full suite accepts, each tied to one
  test and a reason pattern (for example, data that is not in the repository).
  Anything else that skips fails the tier and is listed in the summary.
- `smoke.baseline`: pages always smoked; `smoke.allow_requests`: per-page URL
  prefixes a page may load from outside the machine (empty: none).

Each tier writes a JSON report (counts by status, reasons for every skip,
wall time, the commit) that is uploaded as an artifact, and a table in the job
summary. Failing and timed-out tests keep their whole output in the `*-logs`
artifact. There are no retries: a failure stays a failure.

## Fixture cache

The scenario fixtures (`src/allocation_*.json`, `observation_*`, `middle_*`)
take 26 to 37 minutes to generate from cold. `fixtures.py` keys the cache on the
generator script, Node and Python versions, the runner OS, and every module and
data file the generators load (found by following `require`s and file names in
their code). After a restore it validates `src/.fixtures-manifest.json`: each
fixture's bytes, the tools that built it, and the hash of every file the
generator actually read while building it (recorded by `fixture_trace.js`).
Anything that does not match is deleted and rebuilt; the full-suite test jobs
use `--strict`, which fails instead. `tests/fixture_cache_test.py` proves that
changing a generator input invalidates the cache.

## Evidence receipt

`issuer.py` prints the pinned verifier-standard commit, the installed commit,
the Python version and whether `cryptography` is installed, and fails if the
pin is not a full commit id or anything differs from the issuer environment.
`evidence.py --check` then requires the committed receipt to be fresh and to
reproduce. CI never edits the pin or re-issues the receipt.

## Permissions

The workflow has `contents: read` only, persists no credentials in its
checkouts, and uses no secrets, so pull requests from forks run the same jobs.
