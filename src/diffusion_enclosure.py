"""Rational bounds for synthetic diffusion on a finite rectangular mask.

Array order is depth, row, column. Spacing input uses column, row, depth
in micrometres. Concentrations are integer micromoles per litre at time zero.
"""
from fractions import Fraction
from math import lcm
import numpy as np


def enclose(mask, initial, probe, spacing, seconds, tolerance=Fraction(1,10**22), *, loss=None, inventory=False, exchange=None, reservoir=0):
    """Enclose one concentration with exact rational arithmetic and a Taylor tail."""
    active=np.asarray(mask)
    field=np.asarray(initial)
    if (active.ndim!=3 or active.dtype!=bool or field.shape!=active.shape or
        not np.issubdtype(field.dtype,np.integer) or np.any(field<0) or
        np.any(field[~active]) or not active[probe]):
        raise ValueError("Invalid initial field or probe")
    if len(spacing)!=3 or any(h<=0 for h in spacing) or seconds<0 or tolerance<=0:
        raise ValueError("Invalid scale or tolerance")
    rates=[10*Fraction(seconds)/Fraction(h)**2 for h in spacing[::-1]]
    # First-order sink coefficients in inverse seconds, zero outside the domain.
    sinks=np.zeros(active.shape) if loss is None else np.asarray(loss)
    if sinks.shape!=active.shape or np.any(sinks<0) or not np.isfinite(sinks).all() or np.any(sinks[~active]):
        raise ValueError("Invalid consumption grid")
    scaled=[Fraction(float(k))*Fraction(seconds) for k in sinks.flat]
    transfer=np.zeros(active.shape) if exchange is None else np.asarray(exchange)
    if (transfer.shape!=active.shape or np.any(transfer<0) or not np.isfinite(transfer).all()
            or np.any(transfer[~active]) or reservoir not in (0,1,3)):
        raise ValueError("Invalid reservoir")
    coupling=[Fraction(float(k))*Fraction(seconds) for k in transfer.flat]
    norm=4*sum(rates)+max(k+2*e for k,e in zip(scaled,coupling))
    if norm>2:
        raise ValueError("Reference limited to small scaled diffusion operators")
    den=lcm(*(q.denominator for q in rates+scaled+coupling))
    diagonal=[int((q+e)*den) for q,e in zip(scaled,coupling)]
    edges=[]
    ids=np.arange(field.size).reshape(field.shape)
    for axis,q in enumerate(rates):
        m=np.moveaxis(active,axis,0)
        pos=np.moveaxis(ids,axis,0)
        keep=m[:-1]&m[1:]
        weight=int(q*den)
        edges.extend((u,v,weight) for u,v in zip(pos[:-1][keep].tolist(),pos[1:][keep].tolist()))
    index=int(ids[probe])
    vec=[int(x) for x in field.flat]
    value=Fraction(vec[index])
    total=Fraction(sum(vec))
    factor=Fraction(spacing[0])*Fraction(spacing[1])*Fraction(spacing[2])/1000
    divisor=1
    omitted=max(max(vec),int(reservoir))*norm
    for n in range(1,100):
        # After degree n-1 the ratio of consecutive norm bounds is at most norm/(n+1).
        if norm<n+1:
            tail=omitted/(1-norm/(n+1))
            if tail<=tolerance:
                if inventory:
                    spread=tail*int(active.sum())
                    return (value-tail,value+tail),((total-spread)*factor,(total+spread)*factor)
                return value-tail,value+tail
        nxt=[-k*v for k,v in zip(diagonal,vec)]
        # The augmented constant reservoir coordinate vanishes after the first product.
        if n==1 and reservoir:
            for i,e in enumerate(coupling):
                nxt[i]+=int(e*den)*int(reservoir)
        for u,v,weight in edges:
            flux=(vec[v]-vec[u])*weight
            nxt[u]+=flux
            nxt[v]-=flux
        vec=nxt
        divisor*=den*n
        value+=Fraction(vec[index],divisor)
        if inventory:total+=Fraction(sum(vec),divisor)
        omitted*=norm/(n+1)
    raise ArithmeticError("Tail target unmet")


def difference(shifted,base):
    return shifted[0]-base[1],shifted[1]-base[0]


def threshold(interval):
    lo,hi=interval
    floor=Fraction(1,10**10)
    if lo>hi:
        raise ValueError("Inverted interval")
    if lo>floor or hi < -floor:
        return "ABOVE"
    if lo>=-floor and hi<=floor:
        return "WITHIN"
    return "UNKNOWN"

