"""Audit matched half-resolution offsets in memory using the pinned atlas pair."""
import json
from pathlib import Path
import subprocess
from atlas_stream import fetch

a,b=(fetch(key,"am") for key in ("CS13-836","CS23-9226"))
rows=json.loads(subprocess.check_output(["node","phase_alignment.js",str(len(a))],
                                        cwd=Path(__file__).parent.parent,input=a+b))
assert len(rows)==28
for row in rows:
    values=row["effects"]
    assert len(values)==8
    if None in values or min(values)<0<max(values):
        print(row)
print("decrease, tie, increase, unknown")
for phase in zip(*(r["effects"] for r in rows)):
    print(sum(x is not None and x<0 for x in phase),phase.count(0),
          sum(x is not None and x>0 for x in phase),phase.count(None))
