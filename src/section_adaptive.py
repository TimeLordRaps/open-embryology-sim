"""Nested equal-probability sampling, keeping a common cyclic offset as budgets double."""
import numpy as np

def completion(stopped_cells,full_cells,cost,k,total):
    """Analytically average over audit decisions shared by every label at one start."""
    n=len(cost)
    # Both estimates expressed in units of cells sampled at the ceiling.
    early=stopped_cells*(k//cost)
    scale=100*n/(k*total[:,None])
    initial=early*scale-100
    results={}
    for mode in ("25","50","75","safe"):
        # Integer probabilities handle exact zero-volume boundaries without a tolerance.
        if mode=="safe":
            numerator=np.where(cost==k,k,k-cost)
            denominator=k
        else:
            numerator=np.full(n,int(mode))
            denominator=100
        prob=numerator/denominator
        corrected=early*numerator+(full_cells-early)*denominator
        audited=corrected*scale/numerator-100
        expected=(1-prob)*initial+prob*audited
        if not np.allclose(expected,full_cells*scale-100,atol=1e-9,rtol=0):
            raise ArithmeticError("Incorrect continuation weighting")
        if mode=="safe" and np.any(corrected<0):
            raise ArithmeticError("Negative estimate in guarded mode")
        def avg(x):return round(float(np.mean(x)),6)
        results[mode]=dict(effort=avg(cost+prob*(k-cost)),
                           absolute=avg((1-prob)*np.abs(initial)+prob*np.abs(audited)),
                           negative=avg(100*prob*(corrected<0).any(axis=0)),
                           worse=avg(100*prob*(np.abs(audited)>np.abs(initial)+1e-9)),
                           maxBias=round(float(np.max(np.abs(expected.mean(axis=1)))),10))
    return results

def partial(full,delta,cost,k,total):
    """Retain the pilot. Delta is the difference between the two remaining blocks."""
    n=len(cost)
    weight=np.where(cost==k,0,cost/k)
    scale=100*n/(k*total[:,None])
    expected=np.zeros_like(scale*full)
    absolute=np.zeros_like(expected)
    for sampled,prob in ((full,1-2*weight),(full+delta,weight),(full-delta,weight)):
        if np.any(sampled<0) or np.any(prob<0):
            raise ArithmeticError("Invalid follow-up")
        error=scale*sampled-100
        expected+=prob*error
        absolute+=prob*np.abs(error)
    if not np.allclose(expected,scale*full-100,atol=1e-9,rtol=0):
        raise ArithmeticError("Biased partial follow-up")
    return dict(absolute=round(float(absolute.mean()),6),
                maxBias=round(float(np.max(np.abs(expected.mean(axis=1)))),10),
                effort=round(float(np.mean(k-weight*(k-cost))),6))

def adaptive(profile,budgets):
    m,n=profile.shape
    if (m<1 or not budgets or not 1<=budgets[0]<=budgets[-1]<=n or
            any(b!=2*a for a,b in zip(budgets,budgets[1:])) or
            np.any(profile<0) or np.any(profile.sum(axis=1)<=0)):
        raise ValueError("Invalid profile or nested budgets")
    total=profile.sum(axis=1)
    seen=np.zeros((m,n),dtype=np.int64)
    cells=np.zeros_like(seen)
    thresholds=(1,2,3,5)
    stopped={r:np.zeros(n,dtype=int) for r in thresholds}
    sampled={r:np.zeros_like(cells) for r in thresholds}
    estimates={r:np.zeros((m,n)) for r in thresholds}
    contrast=np.zeros_like(cells)
    pilot_contrast={r:np.zeros_like(cells) for r in thresholds}
    results=[]
    for j,k in enumerate(budgets):
        # Even-indexed positions duplicate the preceding budget.
        for index in range(1 if j else 0,k,2 if j else 1):
            plane=np.roll(profile,-(index*n//k),axis=1)
            seen+=plane>0
            cells+=plane
            if j:
                # Alternate the newly inserted planes at each doubling.
                contrast+=plane if index%4==1 else -plane
        if not np.array_equal(cells.sum(axis=1),k*total):
            raise ArithmeticError("Plan reuse failed")
        signed=100*(cells*n/(k*total[:,None])-1)
        if not np.allclose(signed.mean(axis=1),0,atol=1e-9):
            raise ArithmeticError("Unexpected fixed bias")
        rows={}
        for r in thresholds:
            current=stopped[r]
            active=current==0
            pilot_contrast[r][:,active]=contrast[:,active]
            sampled[r][:,active]=cells[:,active]
            estimates[r][:,active]=signed[:,active]
            current[active&(seen.min(axis=0)>=r)]=k
            error=estimates[r]
            cost=np.where(current,current,k)
            rows[r]=dict(partial=partial(cells,contrast-pilot_contrast[r],cost,k,total),
                         completion=completion(sampled[r],cells,np.where(current,current,k),k,total),
                         stops=[int(np.sum(current==b)) for b in budgets[:j+1]],
                         incomplete=int(np.sum(current==0)),
                         effort=round(float(np.where(current,current,k).mean()),6),
                         absolute=round(float(np.abs(error).mean()),6),
                         bias=[round(float(x),6) for x in error.mean(axis=1)])
        results.append(rows)
    return results
