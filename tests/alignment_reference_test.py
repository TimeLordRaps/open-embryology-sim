"""Independent placement scores, including zero-padded shift penalties."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from itertools import permutations, product
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import numpy as np
import tifffile
from label_stack import pack

rng=np.random.default_rng(184)
cases=[]
expected=[]
for dims,spacing in [((5,5,5),(1,1,1)),((4,5,4),(1,2,1)),((4,5,6),(1,1,1)),((4,4,4),(1,2,3))]:
    first=rng.integers(0,8,dims)
    transforms=[(axes,bits) for axes in permutations(range(3))
                if all(dims[i]==dims[j] and spacing[i]==spacing[j] for i,j in enumerate(axes))
                for bits in product([False,True],repeat=3)]
    def orient(a,axes,bits):
        return np.flip(a.transpose(axes),axis=tuple(i for i,b in enumerate(bits) if b))
    alternatives=[orient(first,*t) for t in transforms]
    alternatives.extend([np.zeros(dims,int),rng.integers(0,8,dims)])
    for second in alternatives:
        scores=[np.count_nonzero(first!=orient(second,*t)) for t in transforms]
        for axis in range(3):
            for shift in [-1,1]:
                scores.append(np.count_nonzero(np.pad(first,1)!=np.roll(np.pad(second,1),-shift,axis)))
        expected.append((scores[0],min(scores),scores[1:].count(min(scores)),len(scores)-1))
        cases.append([first.flatten(order="F").tolist(),second.flatten(order="F").tolist(),dims,spacing])
script="""
const {alignmentScreen}=require('./src/voxel_transport');
const cases=JSON.parse(require('fs').readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(c=>alignmentScreen(...c))));
"""
reports=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(cases).encode()))
for case,r,reference in zip(cases,reports,expected,strict=True):
    assert (r["originalMismatches"],r["minimumMismatches"],r["alternativeMinima"],r["tested"])==reference
    example=r["example"]
    if example and "axes" in example:
        a,b,dims,_=case
        result=orient(np.reshape(b,dims,order="F"),example["axes"],example["flips"])
        assert np.count_nonzero(np.reshape(a,dims,order="F")!=result)==reference[1]
print(len(cases),"placement screens matched")

with TemporaryDirectory() as folder:
    for code in range(1,9):
        source=Path(folder)/f"{code}.tif"
        output=source.with_suffix(".oes")
        tifffile.imwrite(source,np.zeros((3,5,7),np.uint8),photometric="minisblack",
                         extratags=[(274,"H",1,code,False)])
        try:
            pack(source,output)
        except ValueError as error:
            assert code!=1 and "orientation" in str(error) and not output.exists()
        else:
            assert code==1
print("All eight page orientation codes checked")


with TemporaryDirectory() as folder:
    source=Path(folder)/"mixed.tif"
    output=source.with_suffix(".oes")
    with tifffile.TiffWriter(source) as writer:
        for code in [1,1,4]:
            writer.write(np.zeros((5,7),np.uint8),metadata=None,extratags=[(274,"H",1,code,False)])
    try:
        pack(source,output)
    except ValueError as error:
        assert "orientation" in str(error) and not output.exists()
    else:
        raise AssertionError("Mixed orientations accepted")
print("Late reversed page rejected")
