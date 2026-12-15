"""Federated calculator: suppression, no record leakage, noise, manifest digest."""
import csv
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "research" / "outreach"))
from federated_aggregate_calculator import aggregate, canonical, sha256

rows = []
# north/20-24w: 100 records (emitted); south/20-24w: 10 records (suppressed).
for i in range(100):
    rows.append({"region": "north", "age_band": "20-24w", "velocity": 1.0 + (i % 5) * 0.01, "size": 300.0 + i})
for i in range(10):
    rows.append({"region": "south", "age_band": "20-24w", "velocity": 9.9, "size": 9999.0})

exact = aggregate(rows, epsilon=None, seed=0, velocity_bounds=(0.0, 5.0), size_bounds=(0.0, 5000.0))
assert exact["manifest"]["cells_emitted"] == 1
assert exact["manifest"]["cells_suppressed_below_min_count"] == 1
cell = exact["cells"][0]
assert cell["region"] == "north" and cell["n"] == 100
assert abs(cell["mean_velocity"] - 1.02) < 1e-9, cell["mean_velocity"]
assert abs(cell["mean_size"] - 349.5) < 1e-9, cell["mean_size"]

# No record-level leakage: suppressed region and sentinel values absent from output text.
blob = json.dumps(exact)
assert "south" not in blob and "9999" not in blob and "9.9" not in blob

# Manifest digest verifies.
manifest = exact["manifest"]
body = {k: v for k, v in manifest.items() if k != "manifest_sha256"}
assert sha256(canonical(body)) == manifest["manifest_sha256"]
assert manifest["record_level_data_emitted"] is False

# Noise perturbs means, is reproducible under the same seed, differs across seeds.
noisy_a = aggregate(rows, epsilon=1.0, seed=42, velocity_bounds=(0.0, 5.0), size_bounds=(0.0, 5000.0))
noisy_b = aggregate(rows, epsilon=1.0, seed=42, velocity_bounds=(0.0, 5.0), size_bounds=(0.0, 5000.0))
noisy_c = aggregate(rows, epsilon=1.0, seed=7, velocity_bounds=(0.0, 5.0), size_bounds=(0.0, 5000.0))
assert noisy_a["cells"][0]["mean_velocity"] == noisy_b["cells"][0]["mean_velocity"]
assert noisy_a["cells"][0]["mean_velocity"] != noisy_c["cells"][0]["mean_velocity"]
assert noisy_a["cells"][0]["mean_velocity"] != cell["mean_velocity"]

# CSV round-trip through the CLI entry point.
with tempfile.TemporaryDirectory() as tmp:
    src = Path(tmp) / "records.csv"
    with src.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=["region", "age_band", "velocity", "size"])
        writer.writeheader()
        writer.writerows(rows)
    out = Path(tmp) / "aggregates.json"
    from federated_aggregate_calculator import main
    assert main([str(src), "--out", str(out)]) == 0
    loaded = json.loads(out.read_text(encoding="utf-8"))
    assert loaded["manifest"]["cells_emitted"] == 1

print("PASS federated calculator: suppression, no leakage, noise reproducibility, manifest digest, CSV round-trip")
