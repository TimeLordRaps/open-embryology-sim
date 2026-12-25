"""Analytic checks for the rational reference."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from decimal import Decimal, localcontext
from fractions import Fraction
import numpy as np
from diffusion_enclosure import enclose, difference, threshold

floor=Fraction(1,10**10)
assert threshold((-floor,floor))=="WITHIN"
assert threshold((-floor*2,-floor))=="UNKNOWN"
assert threshold((floor,floor*2))=="UNKNOWN"
assert threshold((-floor*3,-floor*2))=="ABOVE"
assert difference((1,2),(3,5))==(-4,-1)
for axis in range(3):
    shape=[1,1,1]
    shape[axis]=2
    mask=np.ones(shape,bool)
    field=np.array([1,3]).reshape(shape)
    spacing=[20,30,40]
    for t in [0,.25,1,4]:
        lo,hi=enclose(mask,field,(0,0,0),spacing,t)
        with localcontext() as ctx:
            ctx.prec=70
            exact=Fraction(2-(-20*Decimal(t)/spacing[2-axis]**2).exp())
        assert lo<=exact<=hi and hi-lo<=Fraction(2,10**22)
    mask.flat[1]=False
    field.flat[1]=0
    lo,hi=enclose(mask,field,(0,0,0),spacing,1)
    assert lo<=1<=hi
for spacing in ([0,1,1],[1,1,1]):
    try:
        enclose(mask,field,(0,0,0),spacing,1)
    except ValueError:
        continue
    raise AssertionError("invalid or unsupported spacing accepted")
print("PASS analytic pairs, isolated probe, interval subtraction, threshold ties and domain limits")


# Uniform first-order loss commutes with diffusion on this two-cell grid.
mask=np.ones((1,1,2),bool)
field=np.array([[[1,3]]])
probe,amount=enclose(mask,field,(0,0,0),[20,30,40],2,loss=np.full(mask.shape,.25),inventory=True)
with localcontext() as ctx:
    ctx.prec=70
    survival=Decimal("-.5").exp()
    concentration=Fraction((2-Decimal("-.1").exp())*survival)
    inventory=Fraction(96*survival)
assert probe[0]<=concentration<=probe[1] and amount[0]<=inventory<=amount[1]
for bad in (np.full(mask.shape,-1.),np.full(mask.shape,np.nan),np.ones(2)):
    try:
        enclose(mask,field,(0,0,0),[20,30,40],2,loss=bad)
    except ValueError:
        continue
    raise AssertionError("invalid loss accepted")
print("PASS analytic uniform loss, total inventory and invalid reaction grids")

# Isolated active cell, uptake and exchange both 0.125 per second.
single=np.ones((1,1,1),bool)
for source in (0,1,3):
    probe,amount=enclose(single,single.astype(int),(0,0,0),[20,30,40],2,
        loss=np.full(single.shape,.125),exchange=np.full(single.shape,.125),
        reservoir=source,inventory=True)
    with localcontext() as ctx:
        ctx.prec=70
        steady=Decimal(source)/2
        value=Fraction(steady+(1-steady)*Decimal("-.5").exp())
    assert probe[0]<=value<=probe[1] and amount[0]<=24*value<=amount[1]
for bad in (np.full(single.shape,-1.),np.full(single.shape,np.inf),np.ones(2)):
    try:
        enclose(single,single.astype(int),(0,0,0),[20,30,40],2,exchange=bad)
    except ValueError:
        continue
    raise AssertionError("invalid exchange accepted")
print("PASS analytic reservoir gain, return and malformed grids")
