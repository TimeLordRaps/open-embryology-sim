"""Measure one extra face layer against an independently stepped uniform grid."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import json,sys
import numpy as np
import adaptive_station_benchmark as bench

def measure(job):
    ref=np.array(bench.uniform_reference(job))
    source=bench.solve.replace("2,marked,32","2,require('./src/voxel_transport').expandStationFaces(mask,dims,marked),32")
    assert source!=bench.solve
    payload=json.dumps(dict(job,method="adaptive")).encode()
    rows=[]
    for code in [bench.solve,source]:
        result=bench.node(code,payload)
        err=np.abs(ref-result["mean"])
        active=np.array(job["labels"])!=0
        peak=int(err.argmax())
        rows.append((result["activeCells"],float(err.max()),float(np.sqrt(np.mean(err[active]**2))),job["labels"][peak]))
    print(job["label"],job["width"],rows,flush=True)
    return rows

if __name__=="__main__":
    if "--atlas" in sys.argv:
        import atlas_stream
        jobs=bench.node(bench.extract,atlas_stream.fetch("CS23-9226","am"))
    else:
        jobs=[dict(width=16,label="plane",spacing=[24,24,144],labels=[1+int(i%16<8) for i in range(4096)])]
    for job in jobs:
        baseline,extra=measure(job)
        assert extra[0]>baseline[0] and extra[1]<baseline[1] and extra[2]<baseline[2]
