"""Independent checks of the depth floor, certificate and source binding."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from dataclasses import replace
from fractions import Fraction as F
from kidney_certificate import lower, margin, verify, ceiling_squared
from kidney_reference import load

row=load()[0][21]
verify(row)
for altered in (replace(row,organs=9),replace(row,branching_spreads=(15.3,1.2,.4))):
    try:
        verify(altered)
    except ValueError:
        continue
    raise AssertionError("Changed source accepted")

# A full binary tree is a pair of smaller full trees. Each tip gains one level.
minimum=[None,0]
for n in range(2,124):
    minimum.append(n+min(minimum[i]+minimum[n-i] for i in range(1,n)))
    if n<25:
        continue
    assert F(minimum[n],n)==lower(n)
    for total in range(minimum[n],9*n+1):
        assert margin(n,F(total,n))>=0

# Independently enumerate possible sums of cap deviations and squared deviations.
states={(0,0,())}
for _ in range(10):
    states={(s+i,q+i*i,tuple(sorted((*caps,i)))) for s,q,caps in states
            for i in (-1,0,1) if q+i*i<=2}
assert {caps for s,q,caps in states if s==-2}=={(-1,-1)+(0,)*8}
for d in (9,10):
    crossing=next(m for m in range(635,676) if ceiling_squared(F(m,100),d)>=F("1.15")**2)
    print("First inconclusive mean ceiling",d,crossing/100)
print("PASS all 99 counts, integral tip depth sums and source mutations")
